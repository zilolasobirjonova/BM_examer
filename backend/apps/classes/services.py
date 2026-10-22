"""Sinf xizmatlari: a'zolarni qo'shish/olib tashlash, tayinlangan testlar haqida bildirishnomalar.

Hamma bildirishnomalar `safe_notify_many` orqali (asosiy amalni yiqitmaydi) va BULK: so'rovlar soni
o'quvchilar soniga bog'liq emas.
"""
from django.contrib.auth import get_user_model
from django.db import transaction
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


def language_field(language):
    """Test tiliga mos User maydoni: en -> english_level, ru -> russian_level."""
    return 'english_level' if language == 'en' else 'russian_level'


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
    if test.language_level:  # til darajali test: o'quvchining shu tildagi darajasi TENG bo'lishi shart
        recipients = recipients.filter(**{language_field(test.language): test.language_level})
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


def _notify_joined(school_class, new_student_ids):
    """Sinfga yangi qo'shilganlarga `class_added` + sinfning faol testlari uchun `test_assigned` (<= 10 ta)."""
    from apps.tests_app.models import Test

    owner = school_class.owner
    safe_notify_many(
        new_student_ids, kind=Notification.Kind.CLASS_ADDED, title=f'Siz «{school_class.name}» sinfiga qo\'shildingiz',
        body=f"O'qituvchi: {teacher_label(owner)}", link='/student',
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
        pk: (grade, {'en': en, 'ru': ru})
        for pk, grade, en, ru in User.objects.filter(pk__in=new_student_ids).values_list(
            'pk', 'grade_level', 'english_level', 'russian_level'
        )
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
            and (not t.language_level or students.get(sid, (None, {}))[1].get(t.language) == t.language_level)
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


def add_students(school_class, usernames=(), student_ids=()):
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
        _notify_joined(school_class, new_ids)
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
