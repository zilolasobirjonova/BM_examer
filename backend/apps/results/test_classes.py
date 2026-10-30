"""Natijalar: sinf filtri, by_class, per_class, eksport; o'quvchi maxfiyligi."""
import io

from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from openpyxl import load_workbook

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.classes.models import ClassMembership, SchoolClass

from .models import TestAttempt


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.t1 = make_user('t1', 'teacher')
        self.t2 = make_user('t2', 'teacher')
        self.s = [make_user(f's{i}', 'student') for i in range(4)]
        self.a = SchoolClass.objects.create(name='9-A', owner=self.t1)
        self.b = SchoolClass.objects.create(name='9-B', owner=self.t1)
        self.empty = SchoolClass.objects.create(name='Bo\'sh', owner=self.t1)
        self.foreign = SchoolClass.objects.create(name='Boshqa', owner=self.t2)
        for st, cls in ((self.s[0], self.a), (self.s[1], self.a), (self.s[1], self.b), (self.s[2], self.b),
                        (self.s[3], self.foreign)):
            ClassMembership.objects.create(school_class=cls, student=st)
        self.test = make_test(self.t1, make_subject(), 'active', max_attempts=0)
        add_question(self.test, points=10)
        # s0: 100, s1: 50, s2: 20, s3: 80 (3 tasi s3 — faqat begona sinfda)
        for st, pct in zip(self.s, (100, 50, 20, 80)):
            TestAttempt.objects.create(
                test=self.test, student=st, is_completed=True, finished_at=timezone.now(), percentage=pct,
                score=pct / 10, total_questions=1, correct_answers=1,
            )
        self.url = f'/api/results/test/{self.test.id}/'

    def usernames(self, resp):
        return [r['student']['username'] for r in resp.data['results']]


class ClassFilterTests(Base):
    def test_filter_limits_results_and_summary(self):
        r = client_for(self.t1).get(self.url + f'?class={self.a.id}')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(sorted(self.usernames(r)), ['s0', 's1'])
        self.assertEqual(r.data['summary']['attempts'], 2)
        self.assertEqual(r.data['summary']['avg_percentage'], 75.0)
        # rank — BUTUN reyting bo'yicha (s1: 3-o'rin, chunki s3=80 undan yuqori)
        ranks = {x['student']['username']: x['rank'] for x in r.data['results']}
        self.assertEqual(ranks, {'s0': 1, 's1': 3})

    def test_without_filter_all(self):
        r = client_for(self.t1).get(self.url)
        self.assertEqual(r.data['summary']['attempts'], 4)

    def test_multi_class_student_not_duplicated(self):
        r = client_for(self.t1).get(self.url + f'?class={self.b.id}')
        self.assertEqual(sorted(self.usernames(r)), ['s1', 's2'])

    def test_invalid_class_400(self):
        c = client_for(self.t1)
        for val in (999999, 'abc', '-1', '9' * 30):
            r = c.get(self.url + f'?class={val}')
            self.assertEqual(r.status_code, 400, val)
            self.assertEqual(r.data['code'], 'invalid_class')
        self.assertEqual(c.get(self.url + '?class=').status_code, 200)

    def test_admin_and_teacher_may_use_any_class(self):
        for who in (self.admin, self.t1):
            r = client_for(who).get(self.url + f'?class={self.foreign.id}')
            self.assertEqual(r.status_code, 200)
            self.assertEqual(self.usernames(r), ['s3'])

    def test_permissions(self):
        self.assertEqual(client_for().get(self.url + f'?class={self.a.id}').status_code, 401)
        self.assertEqual(client_for(self.s[0]).get(self.url + f'?class={self.a.id}').status_code, 403)
        self.assertEqual(client_for(self.t2).get(self.url + f'?class={self.foreign.id}').status_code, 404)


class ByClassTests(Base):
    def test_by_class_for_teacher(self):
        r = client_for(self.t1).get(self.url)
        rows = {x['name']: x for x in r.data['by_class']}
        self.assertEqual(set(rows), {'9-A', '9-B', 'Boshqa'})  # urinishi yo'q 'Bo'sh' sinf yo'q; hamma sinflar
        self.assertEqual(rows['9-A']['students'], 2)
        self.assertEqual(rows['9-A']['attempts'], 2)
        self.assertEqual(rows['9-A']['avg_percentage'], 75.0)
        self.assertEqual(rows['9-A']['max_percentage'], 100)
        self.assertEqual(rows['9-B']['avg_percentage'], 35.0)
        self.assertEqual(rows['9-A']['class_id'], self.a.id)

    def test_by_class_ignores_class_filter_and_admin_sees_all(self):
        r = client_for(self.t1).get(self.url + f'?class={self.a.id}')
        self.assertEqual(len(r.data['by_class']), 3)
        r = client_for(self.admin).get(self.url)
        self.assertEqual({x['name'] for x in r.data['by_class']}, {'9-A', '9-B', 'Boshqa'})

    def test_by_class_counts_multiple_attempts(self):
        TestAttempt.objects.create(
            test=self.test, student=self.s[0], attempt_number=2, is_completed=True, finished_at=timezone.now(),
            percentage=60,
        )
        rows = {x['name']: x for x in client_for(self.t1).get(self.url).data['by_class']}
        self.assertEqual(rows['9-A']['students'], 2)
        self.assertEqual(rows['9-A']['attempts'], 3)

    def test_no_n_plus_one(self):
        def count():
            with CaptureQueriesContext(connection) as ctx:
                client_for(self.t1).get(self.url)
            return len(ctx)
        n1 = count()
        for i in range(10):
            st = make_user(f'x{i}', 'student')
            ClassMembership.objects.create(school_class=self.a, student=st)
            TestAttempt.objects.create(test=self.test, student=st, is_completed=True, percentage=10,
                                       finished_at=timezone.now())
        self.assertEqual(count(), n1)


class StatsPerClassTests(Base):
    def test_per_class_teacher_and_admin(self):
        r = client_for(self.t1).get('/api/results/stats/')
        rows = {x['name']: x for x in r.data['per_class']}
        self.assertEqual(set(rows), {'9-A', '9-B', 'Boshqa'})
        self.assertEqual(rows['9-A'], {'id': self.a.id, 'name': '9-A', 'students': 2, 'attempts': 2,
                                       'avg_percentage': 75.0})
        r = client_for(self.admin).get('/api/results/stats/')
        self.assertEqual({x['name'] for x in r.data['per_class']}, {'9-A', '9-B', 'Boshqa'})

    def test_other_teachers_tests_not_counted(self):
        other = make_test(self.t2, make_subject(), 'active')
        TestAttempt.objects.create(test=other, student=self.s[0], is_completed=True, percentage=0,
                                   finished_at=timezone.now())
        rows = {x['name']: x for x in client_for(self.t1).get('/api/results/stats/').data['per_class']}
        self.assertEqual(rows['9-A']['attempts'], 2)

    def test_empty_for_new_teacher(self):
        t3 = make_user('t3', 'teacher')
        self.assertEqual(client_for(t3).get('/api/results/stats/').data['per_class'], [])


class ExportTests(Base):
    def rows(self, user, qs=''):
        r = client_for(user).get(self.url + 'export/?format=xlsx' + qs)
        self.assertEqual(r.status_code, 200)
        ws = load_workbook(io.BytesIO(r.content)).active
        data = list(ws.iter_rows(values_only=True))
        header = list(data[1])
        return header, [dict(zip(header, row)) for row in data[2:]]

    def test_class_column_only_requesters_classes(self):
        header, rows = self.rows(self.t1)
        self.assertIn('Sinf', header)
        by_user = {r['Username']: r['Sinf'] for r in rows}
        self.assertEqual(by_user['s0'], '9-A')
        self.assertEqual(by_user['s1'], '9-A, 9-B')
        self.assertEqual(by_user['s3'], 'Boshqa')  # hamma sinflar ko'rsatiladi

    def test_export_filter(self):
        _, rows = self.rows(self.t1, f'&class={self.b.id}')
        self.assertEqual(sorted(r['Username'] for r in rows), ['s1', 's2'])
        self.assertEqual({r['#'] for r in rows}, {3, 4})  # umumiy reyting o'rinlari

    def test_export_invalid_class_and_pdf(self):
        c = client_for(self.t1)
        self.assertEqual(c.get(self.url + 'export/?class=999999').status_code, 400)
        r = c.get(self.url + f'export/?format=pdf&class={self.a.id}')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'%PDF'))


class StudentPrivacyTests(Base):
    def test_leaderboard_has_no_class_info(self):
        r = client_for(self.s[0]).get(f'/api/results/leaderboard/{self.test.id}/')
        self.assertEqual(r.status_code, 200)
        for row in r.data['results']:
            self.assertFalse({'class', 'classes', 'class_id', 'by_class'} & set(row))
        self.assertNotIn('by_class', r.data)

    def test_student_cannot_use_staff_results(self):
        self.assertEqual(client_for(self.s[0]).get(self.url).status_code, 403)
        self.assertEqual(client_for(self.s[0]).get('/api/results/stats/').status_code, 403)

    def test_student_my_results_have_no_class_info(self):
        r = client_for(self.s[1]).get('/api/results/my/')
        self.assertEqual(r.status_code, 200)
        self.assertNotIn('9-A', str(r.data))
