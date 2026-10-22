"""Sinf darajasi (1-11): User.grade_level, Test.grade_levels, ko'rinish qoidasi, ro'yxat filtri, bulk import."""
import io

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from openpyxl import Workbook

from apps.accounts.testing import PASSWORD, User, add_question, client_for, make_subject, make_test, make_user
from apps.classes.models import ClassMembership, SchoolClass
from apps.notifications.models import Notification
from apps.results.models import TestAttempt

from .models import TestGradeLevel

NOT_FOUND_MSG = "Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz/til darajangiz uchun emas."


def set_levels(test, *levels):
    TestGradeLevel.objects.bulk_create([TestGradeLevel(test=test, level=lv) for lv in levels])
    return test


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('t1', 'teacher')
        self.s5 = make_user('s5', 'student', grade_level=5)
        self.s9 = make_user('s9', 'student', grade_level=9)
        self.s_none = make_user('snone', 'student')
        self.subject = make_subject()

    def active(self, title, *levels, **kw):
        t = make_test(self.teacher, self.subject, 'active', title=title, **kw)
        add_question(t)
        return set_levels(t, *levels)

    def titles(self, user):
        r = client_for(user).get('/api/tests/')
        self.assertEqual(r.status_code, 200)
        return {t['title'] for t in r.data['results']}


class UserGradeTests(Base):
    def test_model_rules(self):
        self.assertIsNone(make_user('tt', 'teacher', grade_level=4).grade_level)  # student bo'lmasa None
        self.assertEqual(self.s5.grade_level, 5)

    def test_register_with_and_without_grade(self):
        c = client_for()
        r = c.post('/api/auth/register/', {'username': 'new1', 'password': PASSWORD, 'grade_level': 7}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['grade_level'], 7)
        r = c.post('/api/auth/register/', {'username': 'new2', 'password': PASSWORD}, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertIsNone(r.data['grade_level'])
        for bad in (0, 12, 'x', 5.5):
            r = c.post('/api/auth/register/', {'username': 'new3', 'password': PASSWORD, 'grade_level': bad},
                       format='json')
            self.assertEqual(r.status_code, 400, bad)
            self.assertIn('grade_level', r.data)

    def test_login_returns_grade_level(self):
        r = client_for().post('/api/auth/login/', {'username': 's5', 'password': PASSWORD}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['user']['grade_level'], 5)

    def test_profile_read_write_clear(self):
        c = client_for(self.s5)
        self.assertEqual(c.get('/api/auth/profile/').data['grade_level'], 5)
        self.assertEqual(c.patch('/api/auth/profile/', {'grade_level': 8}, format='json').data['grade_level'], 8)
        r = c.patch('/api/auth/profile/', {'grade_level': None}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertIsNone(r.data['grade_level'])
        for bad in (0, 12, -1):
            self.assertEqual(c.patch('/api/auth/profile/', {'grade_level': bad}, format='json').status_code, 400)
        self.s5.refresh_from_db()
        self.assertIsNone(self.s5.grade_level)

    def test_profile_form_data_empty_clears(self):
        c = client_for(self.s5)
        r = c.patch('/api/auth/profile/', {'grade_level': ''}, format='multipart')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsNone(r.data['grade_level'])

    def test_teacher_cannot_set_grade_but_can_clear(self):
        c = client_for(self.teacher)
        self.assertEqual(c.patch('/api/auth/profile/', {'grade_level': 5}, format='json').status_code, 400)
        self.assertEqual(c.patch('/api/auth/profile/', {'grade_level': None}, format='json').status_code, 200)

    def test_admin_user_create_and_update(self):
        c = client_for(self.admin)
        r = c.post('/api/users/', {'username': 'stu.x', 'role': 'student', 'grade_level': 3}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['grade_level'], 3)
        r = c.post('/api/users/', {'username': 'tea.x', 'role': 'teacher', 'grade_level': 3}, format='json')
        self.assertEqual(r.status_code, 400)
        uid = User.objects.get(username='stu.x').pk
        self.assertEqual(c.patch(f'/api/users/{uid}/', {'grade_level': 10}, format='json').data['grade_level'], 10)
        # rol o'zgarsa daraja tozalanadi
        r = c.patch(f'/api/users/{uid}/', {'role': 'teacher'}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertIsNone(r.data['grade_level'])
        self.assertEqual(c.patch(f'/api/users/{uid}/', {'grade_level': 4}, format='json').status_code, 400)

    def test_approve_teacher_clears_grade(self):
        self.s5.teacher_request = 'pending'
        self.s5.save()
        r = client_for(self.admin).post(f'/api/users/{self.s5.pk}/approve-teacher/')
        self.assertEqual(r.status_code, 200, r.data)
        self.s5.refresh_from_db()
        self.assertEqual((self.s5.role, self.s5.grade_level), ('teacher', None))

    def test_class_members_show_grade(self):
        sc = SchoolClass.objects.create(name='A', owner=self.teacher)
        ClassMembership.objects.create(school_class=sc, student=self.s5)
        r = client_for(self.teacher).get(f'/api/classes/{sc.pk}/students/')
        self.assertEqual(r.data['results'][0]['grade_level'], 5)


class TestGradeFieldTests(Base):
    def create(self, **extra):
        body = {'title': 'T', 'subject': self.subject.pk, 'duration_minutes': 10, **extra}
        return client_for(self.teacher).post('/api/tests/', body, format='json')

    def test_create_sorted_and_validation(self):
        r = self.create(grade_levels=[7, 5, 6])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['grade_levels'], [5, 6, 7])
        self.assertEqual(self.create().data['grade_levels'], [])
        for bad in ([5, 5], [0], [12], ['a'], list(range(1, 13)), 'x'):
            r = self.create(grade_levels=bad)
            self.assertEqual(r.status_code, 400, bad)
            self.assertIn('grade_levels', r.data)

    def test_update_replaces_in_draft_and_active_but_not_completed(self):
        t = make_test(self.teacher, self.subject, 'draft')
        add_question(t)
        c = client_for(self.teacher)
        url = f'/api/tests/{t.pk}/'
        self.assertEqual(c.patch(url, {'grade_levels': [1, 2]}, format='json').data['grade_levels'], [1, 2])
        self.assertEqual(c.patch(url, {'grade_levels': [2, 3]}, format='json').data['grade_levels'], [2, 3])
        self.assertEqual(c.post(f'{url}activate/').status_code, 200)
        r = c.patch(url, {'grade_levels': [4]}, format='json')  # active: ruxsat
        self.assertEqual((r.status_code, r.data['grade_levels']), (200, [4]))
        self.assertEqual(c.patch(url, {'title': 'Yangi'}, format='json').data['grade_levels'], [4])  # saqlanadi
        self.assertEqual(c.patch(url, {'grade_levels': []}, format='json').data['grade_levels'], [])
        self.assertEqual(c.post(f'{url}complete/').status_code, 200)
        self.assertEqual(c.patch(url, {'grade_levels': [4]}, format='json').status_code, 400)

    def test_duplicate_copies_grades(self):
        t = make_test(self.teacher, self.subject, 'active')
        add_question(t)
        set_levels(t, 5, 6)
        r = client_for(self.teacher).post(f'/api/tests/{t.pk}/duplicate/', {}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['grade_levels'], [5, 6])

    def test_student_sees_grade_levels(self):
        self.active('G5', 5, 6)
        r = client_for(self.s5).get('/api/tests/')
        self.assertEqual(r.data['results'][0]['grade_levels'], [5, 6])

    def test_list_query_count_constant(self):
        def count(n):
            for i in range(n):
                self.active(f'x{n}-{i}', 5)
            with CaptureQueriesContext(connection) as ctx:
                client_for(self.s5).get('/api/tests/')
            return len(ctx)
        self.assertEqual(count(2), count(6))


class VisibilityTests(Base):
    def test_list_visibility(self):
        self.active('open')
        self.active('g5', 5)
        self.active('g5-6', 5, 6)
        self.active('g9', 9)
        self.assertEqual(self.titles(self.s5), {'open', 'g5', 'g5-6'})
        self.assertEqual(self.titles(self.s9), {'open', 'g9'})
        self.assertEqual(self.titles(self.s_none), {'open'})  # daraja yo'q: darajali testlar ko'rinmaydi

    def test_by_code_respects_grade_with_uniform_404(self):
        t = self.active('g9', 9)
        self.assertEqual(client_for(self.s9).get(f'/api/tests/by-code/{t.test_code}/').status_code, 200)
        for user in (self.s5, self.s_none):
            r = client_for(user).get(f'/api/tests/by-code/{t.test_code}/')
            self.assertEqual(r.status_code, 404)
            self.assertEqual(r.data['detail'], NOT_FOUND_MSG)
        r = client_for(self.s5).get('/api/tests/by-code/BM-NOPE00/')
        self.assertEqual((r.status_code, r.data['detail']), (404, NOT_FOUND_MSG))

    def test_retrieve_and_start_respect_grade(self):
        t = self.active('g9', 9)
        self.assertEqual(client_for(self.s5).get(f'/api/tests/{t.pk}/').status_code, 404)
        self.assertEqual(client_for(self.s5).post(f'/api/tests/{t.pk}/start/').status_code, 404)
        self.assertEqual(client_for(self.s9).post(f'/api/tests/{t.pk}/start/').status_code, 201)

    def test_class_test_needs_both_membership_and_grade(self):
        sc = SchoolClass.objects.create(name='9-A', owner=self.teacher)
        ClassMembership.objects.create(school_class=sc, student=self.s5)
        ClassMembership.objects.create(school_class=sc, student=self.s9)
        t = self.active('cls', 9, access='classes')
        t.assigned_classes.set([sc])
        self.assertEqual(self.titles(self.s9), {'cls'})
        self.assertEqual(self.titles(self.s5), set())  # a'zo, lekin daraja mos emas

    def test_open_attempt_continues_after_grade_change_but_new_attempt_hidden(self):
        t = self.active('g9', 9, max_attempts=3)
        c = client_for(self.s9)
        self.assertEqual(c.post(f'/api/tests/{t.pk}/start/').status_code, 201)
        self.s9.grade_level = 5
        self.s9.save()
        r = client_for(self.s9).post(f'/api/tests/{t.pk}/start/')  # resume
        self.assertEqual((r.status_code, r.data['attempt']['resumed']), (200, True))
        TestAttempt.objects.update(is_completed=True)
        self.assertEqual(client_for(self.s9).post(f'/api/tests/{t.pk}/start/').status_code, 404)

    def test_grade_filter(self):
        self.active('open')
        self.active('g5', 5)
        self.active('g9', 9)
        c = client_for(self.teacher)
        titles = {t['title'] for t in c.get('/api/tests/?grade=5').data['results']}
        self.assertEqual(titles, {'g5'})
        titles = {t['title'] for t in client_for(self.admin).get('/api/tests/?grade=9').data['results']}
        self.assertEqual(titles, {'g9'})
        for bad in ('0', '12', 'x', '5.5', '-1'):
            r = c.get(f'/api/tests/?grade={bad}')
            self.assertEqual(r.status_code, 400, bad)
            self.assertEqual(r.data['code'], 'invalid_grade')
        self.assertEqual(len(c.get('/api/tests/?grade=').data['results']), 3)

    def test_notifications_skip_other_grades(self):
        sc = SchoolClass.objects.create(name='mix', owner=self.teacher)
        ClassMembership.objects.create(school_class=sc, student=self.s5)
        ClassMembership.objects.create(school_class=sc, student=self.s9)
        t = make_test(self.teacher, self.subject, 'draft', title='cls', access='classes')
        add_question(t)
        set_levels(t, 9)
        t.assigned_classes.set([sc])
        self.assertEqual(client_for(self.teacher).post(f'/api/tests/{t.pk}/activate/').status_code, 200)
        users = set(Notification.objects.filter(kind='test_assigned').values_list('user__username', flat=True))
        self.assertEqual(users, {'s9'})


def xlsx(rows):
    wb = Workbook()
    ws = wb.active
    for r in rows:
        ws.append(r)
    buf = io.BytesIO()
    wb.save(buf)
    return SimpleUploadedFile('s.xlsx', buf.getvalue(), content_type='application/octet-stream')


class BulkGradeTests(Base):
    URL = '/api/users/bulk-students/'

    def post(self, rows, **extra):
        return client_for(self.teacher).post(self.URL, {'file': xlsx(rows), **extra}, format='multipart')

    def test_column_and_default(self):
        r = self.post(
            [['full_name', 'username', 'grade'], ['Aliyev Vali', '', 7], ['Karimov Anvar', '', ''],
             ['Nodirov Sardor', '', '11']],
            grade_level='4',
        )
        self.assertEqual(r.status_code, 201, r.data)
        grades = dict(User.objects.filter(role='student', username__in=[a['username'] for a in r.data['accounts']])
                      .values_list('last_name', 'grade_level'))
        self.assertEqual(grades, {'Aliyev': 7, 'Karimov': 4, 'Nodirov': 11})  # ustun > default

    def test_no_grade_anywhere(self):
        r = self.post([['full_name'], ['Aliyev Vali']])
        self.assertEqual(r.status_code, 201, r.data)
        self.assertIsNone(User.objects.get(last_name='Aliyev').grade_level)

    def test_row_errors_for_bad_grade(self):
        r = self.post([['full_name', 'grade'], ['Aliyev Vali', 12], ['Karimov Anvar', 'x'], ['Nodirov Sardor', 0],
                       ['Ok Person', 5]])
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['code'], 'import_errors')
        self.assertEqual([e['row'] for e in r.data['errors']], [2, 3, 4])
        self.assertFalse(User.objects.filter(last_name='Ok').exists())  # atomik

    def test_invalid_default_grade(self):
        for bad in ('0', '12', 'abc'):
            r = self.post([['full_name'], ['Aliyev Vali']], grade_level=bad)
            self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_grade_level'), bad)
