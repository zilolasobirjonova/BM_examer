"""Avto sinf guruhi: o'quvchi grade_level bo'yicha "{N}-sinf" guruhiga avtomatik qo'shiladi."""
from io import StringIO

from django.core.management import call_command
from django.test import TestCase

from apps.accounts.testing import client_for, make_user
from apps.classes import services
from apps.classes.models import ClassMembership, SchoolClass
from apps.notifications.models import Notification


def auto(grade):
    return SchoolClass.objects.filter(auto_grade=grade).first()


def member_ids(cls):
    return set(ClassMembership.objects.filter(school_class=cls).values_list('student_id', flat=True))


class AutoGradeClassTests(TestCase):
    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.manual = SchoolClass.objects.create(name='9-A', owner=self.t2)

    def test_create_student_joins_grade_class(self):
        s = make_user('s1', 'student', grade_level=9)
        cls = auto(9)
        self.assertEqual(cls.name, '9-sinf')
        self.assertEqual(cls.owner, self.t1)  # admin yo'q -> birinchi faol o'qituvchi
        self.assertEqual(member_ids(cls), {s.pk})
        self.assertFalse(Notification.objects.filter(user=s).exists())  # shovqin yo'q

    def test_manual_class_untouched(self):
        s = make_user('s1', 'student', grade_level=9)
        ClassMembership.objects.create(school_class=self.manual, student=s)
        s.grade_level = 10
        s.save()
        self.assertEqual(member_ids(self.manual), {s.pk})
        self.assertEqual(self.manual.auto_grade, None)
        self.assertEqual(SchoolClass.objects.get(pk=self.manual.pk).name, '9-A')

    def test_grade_change_moves_membership(self):
        s = make_user('s1', 'student', grade_level=9)
        ClassMembership.objects.create(school_class=self.manual, student=s)
        s.grade_level = 10
        s.save()
        self.assertEqual(member_ids(auto(9)), set())
        self.assertEqual(member_ids(auto(10)), {s.pk})
        self.assertEqual(member_ids(self.manual), {s.pk})  # qo'lda qo'shilgani qoladi

    def test_grade_change_via_update_fields(self):
        s = make_user('s1', 'student', grade_level=5)
        s.grade_level = 6
        s.save(update_fields=['grade_level'])
        self.assertEqual(member_ids(auto(6)), {s.pk})
        self.assertEqual(member_ids(auto(5)), set())

    def test_null_grade_does_nothing(self):
        s = make_user('s1', 'student')
        self.assertFalse(SchoolClass.objects.filter(auto_grade__isnull=False).exists())
        self.assertFalse(ClassMembership.objects.filter(student=s).exists())

    def test_non_students_ignored(self):
        make_user('t3', 'teacher')
        make_user('a1', 'admin')
        self.assertFalse(SchoolClass.objects.filter(auto_grade__isnull=False).exists())

    def test_idempotent(self):
        s = make_user('s1', 'student', grade_level=7)
        for _ in range(3):
            s.save()
            services.sync_student_grade_class(s)
        self.assertEqual(SchoolClass.objects.filter(auto_grade=7).count(), 1)
        self.assertEqual(ClassMembership.objects.filter(student=s).count(), 1)

    def test_last_login_save_no_sync_queries(self):
        s = make_user('s1', 'student', grade_level=7)
        ClassMembership.objects.filter(student=s).delete()
        s.save(update_fields=['last_login'])
        self.assertFalse(ClassMembership.objects.filter(student=s).exists())

    def test_many_students_one_group(self):
        ss = [make_user(f's{i}', 'student', grade_level=8) for i in range(4)]
        self.assertEqual(SchoolClass.objects.filter(auto_grade=8).count(), 1)
        self.assertEqual(member_ids(auto(8)), {s.pk for s in ss})

    def test_owner_prefers_admin_then_teacher_then_none(self):
        SchoolClass.objects.all().delete()
        adm = make_user('adm', 'admin')
        make_user('s1', 'student', grade_level=2)
        self.assertEqual(auto(2).owner, adm)  # admin bor -> egasi admin (o'qituvchilar bor bo'lsa ham)
        SchoolClass.objects.all().delete()
        adm.is_active = False
        adm.save()
        make_user('s2', 'student', grade_level=3)
        self.assertEqual(auto(3).owner, self.t1)  # faol admin yo'q -> birinchi faol o'qituvchi
        SchoolClass.objects.all().delete()
        self.t1.is_active = False
        self.t1.save()
        self.t2.is_active = False
        self.t2.save()
        make_user('s0', 'student', grade_level=5)
        self.assertIsNone(auto(5))  # egasi yo'q

    def test_existing_auto_group_owner_unchanged_when_admin_appears(self):
        make_user('s1', 'student', grade_level=6)
        self.assertEqual(auto(6).owner, self.t1)
        make_user('adm', 'admin')
        make_user('s2', 'student', grade_level=6)
        self.assertEqual(auto(6).owner, self.t1)  # mavjud guruh o'z holicha qoladi

    def test_name_clash_with_owner_manual_class(self):
        SchoolClass.objects.create(name='4-SINF', owner=self.t1)
        make_user('s1', 'student', grade_level=4)
        self.assertEqual(auto(4).name, '4-sinf (avto)')

    def test_bulk_import_students_joined(self):
        from apps.accounts import bulk

        items = [
            {'row': 1, 'username': 'b1', 'first_name': 'A', 'last_name': 'B', 'full_name': 'A B', 'grade_level': 6},
            {'row': 2, 'username': 'b2', 'first_name': 'C', 'last_name': 'D', 'full_name': 'C D'},
        ]
        bulk.create_students(items, default_grade=6)
        self.assertEqual(len(member_ids(auto(6))), 2)

    def test_backfill_command(self):
        a = make_user('s1', 'student', grade_level=9)
        b = make_user('s2', 'student', grade_level=9)
        make_user('s3', 'student')
        ClassMembership.objects.filter(student__in=[a, b]).delete()
        out = StringIO()
        call_command('sync_grade_classes', '--dry-run', stdout=out)
        self.assertFalse(ClassMembership.objects.exists())
        call_command('sync_grade_classes', stdout=out)
        call_command('sync_grade_classes', stdout=out)  # takror
        self.assertEqual(member_ids(auto(9)), {a.pk, b.pk})
        self.assertEqual(ClassMembership.objects.count(), 2)

    def test_summary_works_for_auto_class(self):
        from decimal import Decimal

        from django.utils import timezone

        from apps.accounts.testing import add_question, make_test
        from apps.results.models import TestAttempt

        s1 = make_user('s1', 'student', grade_level=9)
        s2 = make_user('s2', 'student', grade_level=9)
        cls = auto(9)
        test = make_test(self.t1, status='completed', max_attempts=0)
        add_question(test, 'single', correct=(0,), points=50)
        test.assigned_classes.add(cls)
        for st, score in ((s1, 40), (s2, 30)):
            TestAttempt.objects.create(
                test=test, student=st, attempt_number=1, score=Decimal(score), is_completed=True,
                finished_at=timezone.now(), total_questions=1,
            )
        r = client_for(self.t1).get(f'/api/classes/{cls.pk}/summary/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(len(r.json()['rows']), 2)
        listing = client_for(self.t1).get('/api/classes/').data['results']
        self.assertEqual({c['auto_grade'] for c in listing if c['auto_grade']}, {9})
        # Boshqa o'qituvchi avto-guruhni O'QIY oladi (jadval ham), lekin egasi emas
        self.assertEqual(client_for(self.t2).get(f'/api/classes/{cls.pk}/').status_code, 200)
        self.assertEqual(client_for(self.t2).get(f'/api/classes/{cls.pk}/summary/').status_code, 200)


class AutoGradeClassAccessTests(TestCase):
    """Avto-guruhlar: admin va o'qituvchi O'QIYDI (ro'yxat, tafsilot, a'zolar, jadval); yozish FAQAT admin."""

    def setUp(self):
        self.admin = make_user('adm', 'admin')  # birinchi admin -> avto-guruhlar egasi
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.student = make_user('s1', 'student', grade_level=7)
        self.cls = auto(7)
        self.manual_t1 = SchoolClass.objects.create(name='Yopiq', owner=self.t1)

    def test_owner_is_admin(self):
        self.assertEqual(self.cls.owner_id, self.admin.pk)

    def test_any_teacher_sees_all_classes_in_list_and_detail(self):
        for who in (self.t1, self.t2):
            c = client_for(who)
            ids = {row['id'] for row in c.get('/api/classes/').json()['results']}
            self.assertEqual(ids, {self.cls.pk, self.manual_t1.pk})  # boshqaning qo'lda sinfi ham ko'rinadi
            r = c.get(f'/api/classes/{self.cls.pk}/')
            self.assertEqual(r.status_code, 200)
            self.assertFalse(r.json()['can_edit'])
            self.assertEqual(r.json()['auto_grade'], 7)
            self.assertEqual(c.get(f'/api/classes/{self.manual_t1.pk}/').status_code, 200)

    def test_can_edit_flag_admin_only(self):
        self.assertFalse(client_for(self.t1).get(f'/api/classes/{self.manual_t1.pk}/').json()['can_edit'])
        self.assertTrue(client_for(self.admin).get(f'/api/classes/{self.cls.pk}/').json()['can_edit'])

    def test_teacher_reads_members(self):
        r = client_for(self.t2).get(f'/api/classes/{self.cls.pk}/students/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()['results']), 1)

    def test_teacher_cannot_write_any_class(self):
        for who, cls in ((self.t2, self.cls), (self.t1, self.manual_t1)):  # t1 o'z sinfida ham yozolmaydi
            c = client_for(who)
            url = f'/api/classes/{cls.pk}/'
            self.assertEqual(c.patch(url, {'name': 'Hack'}, format='json').status_code, 403)
            self.assertEqual(c.put(url, {'name': 'Hack'}, format='json').status_code, 403)
            self.assertEqual(c.delete(url).status_code, 403)
            other = make_user(f'x{who.pk}', 'student')
            r = c.post(f'{url}students/', {'student_ids': [other.pk]}, format='json')
            self.assertEqual(r.status_code, 403)
            self.assertEqual(c.delete(f'{url}students/{self.student.pk}/').status_code, 403)
            r = c.post(f'{url}students/remove/', {'student_ids': [self.student.pk]}, format='json')
            self.assertEqual(r.status_code, 403)
            cls.refresh_from_db()
            self.assertNotEqual(cls.name, 'Hack')
        self.assertIn(self.student.pk, member_ids(self.cls))

    def test_admin_can_edit_auto_and_manual_teacher_class(self):
        r = client_for(self.admin).patch(f'/api/classes/{self.cls.pk}/', {'description': 'Admin'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        r = client_for(self.admin).patch(f'/api/classes/{self.manual_t1.pk}/', {'description': 'A'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)  # "9-A" kabi o'qituvchi egasi sinfini admin tahrirlaydi

    def test_teacher_opens_any_summary_and_student_cannot(self):
        for who in (self.t1, self.t2):
            for cls in (self.cls, self.manual_t1):
                r = client_for(who).get(f'/api/classes/{cls.pk}/summary/')
                self.assertNotEqual(r.status_code, 404, r.content)  # jamlama ruxsati bor (400 - hali test yo'q)
                self.assertNotEqual(r.status_code, 403, r.content)
        self.assertEqual(client_for(self.student).get(f'/api/classes/{self.cls.pk}/summary/').status_code, 403)
