"""Sinf xizmatlari: a'zolarni qo'shish/olib tashlash, tayinlangan testlar haqida bildirishnomalar.

Hamma bildirishnomalar `safe_notify_many` orqali (asosiy amalni yiqitmaydi) va BULK: so'rovlar soni
o'quvchilar soniga bog'liq emas.
"""
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.db.models.functions import Lower

from apps.notifications.models import Notification
from apps.notifications.services import safe_notify_many

from .models import ClassMembership, SchoolClass

User = get_user_model()

MAX_BATCH = 500
MAX_TESTS_ON_JOIN = 10  # sinfga qo'shilganda ko'pi bilan nechta faol test bildirishnomasi yuboriladi


def test_link(test_id):
    return f'/student/tests/{test_id}'


def teacher_label(user):
    return user.get_full_name() or user.username


# --------------------------------------------------------------------- bildirishnomalar

def notify_test_assigned(test, classes):
    """`test_assigned`: berilgan sinflarning (takrorlanmas) o'quvchilariga bitta bildirishnoma.

    Dublikat yo'q: shu test havolasi bilan `test_assigned` olgan o'quvchi qayta olmaydi (bitta so'rov bilan
    mavjudlari chiqarib tashlanadi). Qaytaradi: yaratilgan bildirishnomalar soni.
    """
    classes = list(classes)
    if not classes:
        return 0
    link = test_link(test.pk)
    levels = test.grade_level_list()  # darajali testni mos kelmagan o'quvchi ko'rmaydi: unga bildirishnoma yo'q
    already = Notification.objects.filter(kind=Notification.Kind.TEST_ASSIGNED, link=link).values('user_id')
    recipients = User.objects.filter(
        role=User.Role.STUDENT, class_memberships__school_class__in=[c.pk for c in classes]
    ).exclude(pk__in=already)
    if levels:
        recipients = recipients.filter(grade_level__in=levels)
    student_ids = list(recipients.values_list('pk', flat=True).distinct())
    if not student_ids:
        return 0
    names = ', '.join(sorted(c.name for c in classes))
    body = f'Sinf: {names}. Davomiyligi: {test.duration_minutes} daqiqa.'
    created = safe_notify_many(
        student_ids, kind=Notification.Kind.TEST_ASSIGNED, title=f'Yangi test: «{test.title}»', body=body,
        link=link,
    )
    return len(created)


def _notify_joined(school_class, new_student_ids, actor=None):
    """Sinfga yangi qo'shilganlarga `class_added` + sinfning faol testlari uchun `test_assigned` (<= 10 ta)."""
    from apps.tests_app.models import Test

    sender = actor or school_class.owner  # a'zolarni endi admin qo'shadi (actor); aks holda sinf egasi
    safe_notify_many(
        new_student_ids, kind=Notification.Kind.CLASS_ADDED, title=f'Siz «{school_class.name}» sinfiga qo\'shildingiz',
        body=f"Qo'shdi: {teacher_label(sender)}", link='/student',
    )
    tests = list(
        Test.objects.filter(
            status=Test.Status.ACTIVE, access=Test.Access.CLASSES, assigned_classes=school_class
        ).order_by('-updated_at', '-id').prefetch_related('grade_rows')[:MAX_TESTS_ON_JOIN]
    )
    if not tests:
        return
    links = {test_link(t.pk): t for t in tests}
    students = {
        pk: (grade, {})
        for pk, grade in User.objects.filter(pk__in=new_student_ids).values_list('pk', 'grade_level')
    }
    have = set(
        Notification.objects.filter(
            kind=Notification.Kind.TEST_ASSIGNED, link__in=list(links), user_id__in=new_student_ids
        ).values_list('user_id', 'link')
    )
    pairs = []
    for link, t in links.items():
        fields = {
            'title': f'Yangi test: «{t.title}»', 'link': link,
            'body': f'Sinf: {school_class.name}. Davomiyligi: {t.duration_minutes} daqiqa.',
        }
        levels = set(t.grade_level_list())  # darajali test faqat mos darajadagi o'quvchiga ko'rinadi
        pairs.extend(
            (sid, fields) for sid in new_student_ids
            if (sid, link) not in have
            and (not levels or students.get(sid, (None, {}))[0] in levels)
        )
    if pairs:
        safe_notify_many(pairs, kind=Notification.Kind.TEST_ASSIGNED)


# --------------------------------------------------------------------- a'zolar

def normalize_usernames(values):
    seen, out = set(), []
    for v in values or []:
        v = (v or '').strip().lower()
        if v and v not in seen:
            seen.add(v)
            out.append(v)
    return out


def add_students(school_class, usernames=(), student_ids=(), actor=None):
    """Sinfga o'quvchilarni qo'shadi (qisman muvaffaqiyat; atomik). Natija lug'ati:
    added, already_members, not_found (usernamelar), not_found_ids, not_students (usernamelar)."""
    usernames = normalize_usernames(usernames)
    student_ids = list(dict.fromkeys(student_ids or []))
    found = {}
    if usernames or student_ids:
        cond = Q()
        if usernames:
            cond |= Q(lower_username__in=usernames)
        if student_ids:
            cond |= Q(pk__in=student_ids)
        for u in User.objects.annotate(lower_username=Lower('username')).filter(cond):
            found[u.pk] = u
    by_name = {u.username.lower(): u for u in found.values()}
    not_found = [n for n in usernames if n not in by_name]
    not_found_ids = [i for i in student_ids if i not in found]
    not_students = sorted(
        u.username for u in found.values() if u.role != User.Role.STUDENT or u.is_superuser
    )
    candidates = [u.pk for u in found.values() if u.role == User.Role.STUDENT and not u.is_superuser]
    with transaction.atomic():
        existing = set(
            ClassMembership.objects.filter(school_class=school_class, student_id__in=candidates)
            .values_list('student_id', flat=True)
        )
        new_ids = [pk for pk in candidates if pk not in existing]
        if new_ids:
            ClassMembership.objects.bulk_create(
                [ClassMembership(school_class=school_class, student_id=pk) for pk in new_ids],
                ignore_conflicts=True,  # parallel qo'shish: unique(school_class, student) dublikat yaratmaydi
            )
    if new_ids:
        _notify_joined(school_class, new_ids, actor)
    return {
        'added': len(new_ids), 'already_members': len(existing), 'not_found': not_found,
        'not_found_ids': not_found_ids, 'not_students': not_students,
    }


def remove_students(school_class, student_ids):
    """Qaytaradi: olib tashlangan a'zoliklar soni."""
    deleted, _ = ClassMembership.objects.filter(school_class=school_class, student_id__in=student_ids).delete()
    return deleted


# --------------------------------------------------------------------- o'chirish himoyasi

def is_sole_class_of_open_test(school_class):
    """Sinf biror tugallanmagan (draft/active) testning access='classes' ro'yxatidagi YAGONA sinfi bo'lsa True."""
    from django.db.models import Count

    from apps.tests_app.models import Test

    test_ids = list(
        Test.objects.filter(access=Test.Access.CLASSES, assigned_classes=school_class)
        .exclude(status=Test.Status.COMPLETED).values_list('pk', flat=True)
    )
    if not test_ids:
        return False
    through = Test.assigned_classes.through
    return (
        through.objects.filter(test_id__in=test_ids).values('test_id')
        .annotate(n=Count('pk')).filter(n=1).exists()
    )


def classes_of(user):
    return SchoolClass.objects.filter(memberships__student=user)


# --------------------------------------------------------------------- avto sinf guruhlari (grade_level -> "{N}-sinf")

def auto_class_name(grade):
    return f'{grade}-sinf'


def _auto_owner():
    """Avto-guruh egasi: eng birinchi (eng kichik id) FAOL admin; yo'q bo'lsa birinchi faol o'qituvchi;
    ikkalasi ham yo'q bo'lsa None (guruh yaratilmaydi). Faqat guruh YARATILISHIDA ishlatiladi."""
    for role in (User.Role.ADMIN, User.Role.TEACHER):
        owner = User.objects.filter(role=role, is_active=True).order_by('pk').first()
        if owner is not None:
            return owner
    return None


def get_auto_class(grade):
    """`grade` darajasining avto-guruhini qaytaradi (kerak bo'lsa yaratadi; race-safe). Egasi topilmasa None."""
    existing = SchoolClass.objects.filter(auto_grade=grade).first()
    if existing is not None:
        return existing
    owner = _auto_owner()
    if owner is None:
        return None
    name = auto_class_name(grade)
    if SchoolClass.objects.annotate(ln=Lower('name')).filter(owner=owner, ln=name.lower()).exists():
        name = f'{name} (avto)'  # egasida qo'lda yaratilgan "{N}-sinf" bor: uni buzmaymiz
    try:
        with transaction.atomic():
            obj, _ = SchoolClass.objects.get_or_create(
                auto_grade=grade,
                defaults={'name': name, 'owner': owner, 'description': f"{grade}-sinf o'quvchilari (avtomatik)"},
            )
    except IntegrityError:  # parallel so'rov yaratib qo'ydi (yoki nom to'qnashuvi)
        obj = SchoolClass.objects.filter(auto_grade=grade).first()
    return obj


def sync_student_grade_class(student):
    """O'quvchini o'z daraja guruhiga o'tkazadi: avto-a'zoliklar (auto_grade != null) ichida faqat joriy darajaniki
    qoladi, qo'lda qo'shilgan sinflarga TEGILMAYDI. grade_level None / rol o'quvchi emas -> hech narsa qilmaydi.
    Idempotent. Bildirishnoma YUBORILMAYDI (ro'yxatdan o'tishda shovqin bo'lmasin). Qaytaradi: SchoolClass | None."""
    grade = student.grade_level
    if grade is None or student.role != User.Role.STUDENT or student.is_superuser:
        return None
    target = get_auto_class(grade)
    if target is None:
        return None
    with transaction.atomic():
        ClassMembership.objects.filter(student=student, school_class__auto_grade__isnull=False).exclude(
            school_class=target
        ).delete()
        ClassMembership.objects.get_or_create(school_class=target, student=student)
    return target


def sync_students_grade_classes(students):
    """Ommaviy variant (bulk_create dan keyin / backfill). Qaytaradi: yaratilgan a'zoliklar soni."""
    created = 0
    for s in students:
        before = ClassMembership.objects.filter(student=s, school_class__auto_grade=s.grade_level).exists()
        if sync_student_grade_class(s) is not None and not before:
            created += 1
    return created
