"""Sinf jamlama jadvali (/api/classes/<id>/summary/) va 1-o'rin sertifikati."""
from decimal import Decimal

from django.core.cache import cache
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.classes.models import ClassMembership, SchoolClass

from . import certificate
from .models import ClassFirstCertificate, TestAttempt


def attempt(student, test, score, number=1, done=True):
    return TestAttempt.objects.create(
        test=test, student=student, attempt_number=number, score=Decimal(str(score)), is_completed=done,
        finished_at=timezone.now() if done else None, total_questions=1,
    )


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('t1', 'teacher')
        self.other_teacher = make_user('t2', 'teacher')
        self.cls = SchoolClass.objects.create(name='1-blue', owner=self.teacher)
        self.foreign = SchoolClass.objects.create(name='Boshqa', owner=self.other_teacher)
        # familiya tartibi: Aliyev < Boboyev < Valiyev < Zokirov
        self.s = [
            make_user('s1', 'student', first_name='Ali', last_name='Zokirov', email='secret1@example.com'),
            make_user('s2', 'student', first_name='Bek', last_name='Aliyev'),
            make_user('s3', 'student', first_name='Vali', last_name='Valiyev'),
            make_user('s4', 'student', first_name='Gani', last_name='Boboyev'),
        ]
        for st in self.s:
            ClassMembership.objects.create(school_class=self.cls, student=st)
        self.math = self.make('Matematika', 50)
        self.lang = self.make('Ona-tili', 50)
        self.url = f'/api/classes/{self.cls.id}/summary/'

    def make(self, subject, points, status='completed', cls=None, title=None):
        t = make_test(self.teacher, make_subject(subject), status, title=title or f'{subject} 8-hafta', max_attempts=0)
        add_question(t, 'single', correct=(0,), points=points)
        t.assigned_classes.add(cls or self.cls)
        return t

    def get(self, url=None, user=None, **params):
        return client_for(user or self.teacher).get(url or self.url, params)

    def scores(self, data):
        return {r['student']['full_name']: r for r in data['rows']}


class SummaryComputationTests(Base):
    def setUp(self):
        super().setUp()
        s1, s2, s3, s4 = self.s
        # s1 (Zokirov): 40+30=70; s2 (Aliyev): 45+45=90; s3 (Valiyev): 45+45=90 (tenglik); s4: faqat math 20
        attempt(s1, self.math, 40), attempt(s1, self.lang, 30)
        attempt(s2, self.math, 45), attempt(s2, self.lang, 45)
        attempt(s3, self.math, 45), attempt(s3, self.lang, 45)
        attempt(s4, self.math, 20)

    def test_shape_and_ranking(self):
        resp = self.get()
        self.assertEqual(resp.status_code, 200, resp.content)
        d = resp.json()
        self.assertEqual(d['class'], {'id': self.cls.id, 'name': '1-blue'})
        self.assertEqual([c['subject'] for c in d['columns']], ['Matematika', 'Ona-tili'])  # fan nomi bo'yicha
        self.assertEqual([c['max_points'] for c in d['columns']], [50, 50])
        self.assertEqual(d['max_total'], 100)
        # tartib: total kamayish, tenglikda familiya (Aliyev, Valiyev), keyin 70, keyin 20
        self.assertEqual([r['student']['full_name'] for r in d['rows']],
                         ['Bek Aliyev', 'Vali Valiyev', 'Ali Zokirov', 'Gani Boboyev'])
        self.assertEqual([r['rank'] for r in d['rows']], [1, 1, 3, 4])  # competition ranking
        self.assertEqual([r['total'] for r in d['rows']], [90, 90, 70, 20])
        self.assertEqual([r['percent'] for r in d['rows']], [90, 90, 70, 20])

    def test_null_for_missing_and_incomplete(self):
        d = self.get().json()
        row = self.scores(d)['Gani Boboyev']
        self.assertEqual(row['scores'], [20, None])  # Matematika, Ona-tili
        self.assertTrue(row['incomplete'])
        self.assertEqual(sum(1 for a in row['attempt_ids'] if a is None), 1)
        self.assertEqual(d['incomplete_students'], 1)
        self.assertEqual(d['submitted_students'], 4)
        self.assertFalse(self.scores(d)['Bek Aliyev']['incomplete'])

    def test_efficiency_is_class_average_including_missing(self):
        d = self.get().json()
        # Matematika: (40+45+45+20)/(50*4)=75%; Ona-tili: (30+45+45+0)/200=60%
        self.assertEqual(d['efficiency'], [75, 60])

    def test_tie_for_first_has_no_single_winner(self):
        d = self.get().json()
        self.assertTrue(d['certificate_eligible'])
        self.assertIsNone(d['winner_student_id'])
        self.assertEqual(sorted(d['first_place_student_ids']), sorted([self.s[1].id, self.s[2].id]))

    def test_single_winner(self):
        attempt(self.s[0], self.lang, 50, number=2)  # eng yaxshi urinish: 30 -> 50, jami 90 -> tenglik 3 ta
        attempt(self.s[0], self.math, 50, number=2)  # 100
        d = self.get().json()
        self.assertEqual(d['winner_student_id'], self.s[0].id)
        self.assertEqual(d['rows'][0]['total'], 100)
        self.assertEqual(d['rows'][0]['rank'], 1)
        self.assertEqual(d['rows'][1]['rank'], 2)

    def test_best_attempt_used_and_ids(self):
        low = attempt(self.s[3], self.lang, 5)
        high = attempt(self.s[3], self.lang, 35, number=2)
        attempt(self.s[3], self.lang, 10, number=3)
        d = self.get().json()
        row = self.scores(d)['Gani Boboyev']
        i = [c['subject'] for c in d['columns']].index('Ona-tili')
        self.assertEqual(row['scores'][i], 35)
        self.assertEqual(row['attempt_ids'][i], high.id)
        self.assertNotEqual(row['attempt_ids'][i], low.id)
        self.assertFalse(row['incomplete'])

    def test_unfinished_attempt_ignored(self):
        attempt(self.s[3], self.lang, 40, number=2, done=False)
        row = self.scores(self.get().json())['Gani Boboyev']
        self.assertTrue(row['incomplete'])

    def test_decimal_scores_are_json_numbers(self):
        t = self.make('Fizika', '2.6')
        attempt(self.s[1], t, '2.60')
        d = self.get(tests=f'{self.math.id},{t.id}').json()
        col = d['columns'][1]
        self.assertEqual(col['max_points'], 2.6)
        row = self.scores(d)['Bek Aliyev']
        self.assertIsInstance(row['scores'][1], float)
        self.assertEqual(row['scores'][1], 2.6)
        self.assertEqual(row['total'], 47.6)  # 45 + 2.6, float shovqinsiz
        self.assertEqual(d['max_total'], 52.6)

    def test_percent_rounds_half_up(self):
        t = self.make('Fizika', 8)  # max 8: 5/8 = 62.5 -> 63 (ROUND_HALF_UP)
        attempt(self.s[1], t, 5)
        d = self.get(tests=str(t.id)).json()
        self.assertEqual(self.scores(d)['Bek Aliyev']['percent'], 63)

    def test_only_current_members(self):
        ClassMembership.objects.filter(student=self.s[1]).delete()
        d = self.get().json()
        names = [r['student']['full_name'] for r in d['rows']]
        self.assertNotIn('Bek Aliyev', names)
        self.assertEqual(d['student_count'], 3)
        self.assertEqual(d['winner_student_id'], self.s[2].id)

    def test_default_takes_only_completed_tests(self):
        draft_like = self.make('Fizika', 10, status='active')
        d = self.get().json()
        self.assertNotIn(draft_like.id, [c['test_id'] for c in d['columns']])
        # aniq tanlansa active ham mumkin
        d = self.get(tests=f'{self.math.id},{draft_like.id}').json()
        self.assertEqual([c['test_id'] for c in d['columns']], [self.math.id, draft_like.id])  # berilgan tartib

    def test_title(self):
        self.assertEqual(self.get().json()['title'], '1-blue')
        self.assertEqual(self.get(title='1-blue - 1-chorak 8-hafta').json()['title'], '1-blue - 1-chorak 8-hafta')

    def test_empty_class_has_no_certificate(self):
        empty = SchoolClass.objects.create(name='Bosh', owner=self.teacher)
        t = self.make('Fizika', 10, cls=empty)
        d = self.get(f'/api/classes/{empty.id}/summary/', tests=str(t.id)).json()
        self.assertEqual(d['rows'], [])
        self.assertEqual(d['efficiency'], [0])
        self.assertFalse(d['certificate_eligible'])

    def test_nobody_submitted_not_eligible(self):
        TestAttempt.objects.all().delete()
        d = self.get().json()
        self.assertFalse(d['certificate_eligible'])
        self.assertIsNone(d['winner_student_id'])
        self.assertEqual(d['submitted_students'], 0)
        self.assertEqual(d['incomplete_students'], 4)

    def test_query_count_independent_of_class_size(self):
        def count():
            with CaptureQueriesContext(connection) as ctx:
                self.assertEqual(self.get().status_code, 200)
            return len(ctx)

        base = count()
        for i in range(12):
            st = make_user(f'x{i}', 'student', first_name=f'N{i}', last_name=f'L{i}')
            ClassMembership.objects.create(school_class=self.cls, student=st)
            attempt(st, self.math, 10 + i)
        self.assertEqual(count(), base)


class SummaryErrorsAndPermissionTests(Base):
    def test_multiple_tests_per_subject(self):
        dup = self.make('Matematika', 50, title='Matematika 9-hafta')
        resp = self.get()
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.json()['code'], 'multiple_tests_per_subject')
        self.assertEqual(resp.json()['test_ids'], [self.math.id, dup.id])
        # aniq tanlansa hal bo'ladi
        self.assertEqual(self.get(tests=str(dup.id)).status_code, 200)
        self.assertEqual(self.get(tests=f'{self.math.id},{dup.id}').json()['code'], 'multiple_tests_per_subject')

    def test_invalid_tests_param(self):
        for bad in ('abc', '1,x', '1,,2', '-1'):
            r = self.get(tests=bad)
            self.assertEqual((r.status_code, r.json()['code']), (400, 'invalid_tests'), bad)
        self.assertEqual(self.get(tests=','.join(str(i) for i in range(1, 30))).json()['code'], 'invalid_tests')

    def test_test_not_in_class(self):
        foreign_test = self.make('Fizika', 10, cls=self.foreign)
        draft = self.make('Kimyo', 10, status='draft')
        for tid in (foreign_test.id, draft.id, 999999):
            r = self.get(tests=str(tid))
            self.assertEqual((r.status_code, r.json()['code']), (400, 'test_not_in_class'), tid)

    def test_no_tests(self):
        empty = SchoolClass.objects.create(name='Bosh', owner=self.teacher)
        r = self.get(f'/api/classes/{empty.id}/summary/')
        self.assertEqual((r.status_code, r.json()['code']), (400, 'no_tests'))

    def test_permissions(self):
        self.assertEqual(self.get(user=self.teacher).status_code, 200)
        self.assertEqual(self.get(user=self.admin).status_code, 200)
        self.assertEqual(self.get(user=self.other_teacher).status_code, 200)  # har qanday sinf o'qiladi
        self.assertEqual(self.get(user=self.s[0]).status_code, 403)
        self.assertEqual(self.get(user=self.s[0], tests=str(self.math.id)).status_code, 403)
        anon = client_for().get(self.url)
        self.assertEqual(anon.status_code, 401)
        self.assertEqual(self.get('/api/classes/999999/summary/').status_code, 404)

    def test_student_cannot_get_certificate(self):
        r = self.get(self.url + 'certificate/', user=self.s[0])
        self.assertEqual(r.status_code, 403)
        # boshqa o'qituvchi sinf sertifikatini ko'ra oladi (404 emas; 409 - hali natija yo'q bo'lsa)
        r = self.get(self.url + 'certificate/', user=self.other_teacher)
        self.assertNotIn(r.status_code, (403, 404))


class FirstPlaceCertificateTests(Base):
    def setUp(self):
        super().setUp()
        s1, s2, s3, s4 = self.s
        attempt(s1, self.math, 50), attempt(s1, self.lang, 49)  # 99 - yagona g'olib
        attempt(s2, self.math, 40), attempt(s2, self.lang, 40)
        attempt(s4, self.math, 10)
        self.cert_url = self.url + 'certificate/'

    def test_pdf_for_winner(self):
        r = self.get(self.cert_url)
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r['Content-Type'], 'application/pdf')
        self.assertTrue(r.content.startswith(b'%PDF'))
        cert = ClassFirstCertificate.objects.get()
        self.assertEqual(cert.student_id, self.s[0].id)
        self.assertEqual((cert.total, cert.max_total, cert.percent), (Decimal('99'), Decimal('100'), 99))
        self.assertEqual(len(cert.code), 10)
        self.assertIn(cert.code, r['Content-Disposition'])
        self.assertEqual([s['subject'] for s in cert.subjects], ['Matematika', 'Ona-tili'])

    def test_admin_can_and_idempotent(self):
        c1 = self.get(self.cert_url, user=self.admin)
        c2 = self.get(self.cert_url)
        self.assertEqual((c1.status_code, c2.status_code), (200, 200))
        self.assertEqual(ClassFirstCertificate.objects.count(), 1)  # bir xil natija -> bir xil kod

    def test_changed_scores_issue_new_code(self):
        self.get(self.cert_url)
        attempt(self.s[0], self.lang, 50, number=2)
        self.get(self.cert_url)
        self.assertEqual(ClassFirstCertificate.objects.count(), 2)

    def test_tie_for_first_needs_student(self):
        attempt(self.s[2], self.math, 50), attempt(self.s[2], self.lang, 49)  # s3 ham 99
        r = self.get(self.cert_url)
        self.assertEqual((r.status_code, r.json()['code']), (409, 'tie_for_first'))
        self.assertEqual(sorted(r.json()['first_place_student_ids']), sorted([self.s[0].id, self.s[2].id]))
        ok = self.get(self.cert_url, student=self.s[2].id)
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ClassFirstCertificate.objects.get().student_id, self.s[2].id)
        bad = self.get(self.cert_url, student=self.s[1].id)
        self.assertEqual((bad.status_code, bad.json()['code']), (400, 'student_not_first'))
        self.assertEqual(self.get(self.cert_url, student='abc').json()['code'], 'student_not_first')

    def test_not_eligible_when_nobody_submitted(self):
        TestAttempt.objects.all().delete()
        r = self.get(self.cert_url)
        self.assertEqual((r.status_code, r.json()['code']), (409, 'certificate_not_eligible'))

    def test_allowed_even_if_incomplete(self):
        d = self.get().json()
        self.assertGreater(d['incomplete_students'], 0)
        self.assertEqual(self.get(self.cert_url).status_code, 200)

    def test_pdf_with_cyrillic_and_long_names(self):
        st = self.s[0]
        st.first_name, st.last_name = 'Ғуломов Шахзод ' * 3, 'Қодиров Ўрозов Ҳамидов'
        st.save()
        r = self.get(self.cert_url + '?title=' + 'Juda uzun sarlavha ' * 10)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'%PDF'))

    def test_verify_class_certificate(self):
        self.get(self.cert_url, title='1-chorak 8-hafta')
        cert = ClassFirstCertificate.objects.get()
        r = client_for().get(f'/api/certificates/verify/{cert.code.lower()}/')  # ommaviy, harf registri ahamiyatsiz
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertEqual(d['type'], 'class_first')
        self.assertTrue(d['valid'])
        self.assertEqual(d['student_name'], 'Ali Zokirov')
        self.assertEqual(d['class_name'], '1-blue')
        self.assertEqual((d['score'], d['max_score'], d['percentage'], d['rank']), (99, 100, 99, 1))
        self.assertEqual(d['title'], '1-chorak 8-hafta')
        self.assertIn('issued_at', d)
        self.assertEqual(d['subjects'][0], {'subject': 'Matematika', 'score': 50, 'max_points': 50})
        # maxfiylik: login/email/id oshkor bo'lmasin
        body = r.content.decode()
        for secret in ('secret1@example.com', '"student_id"', '"id"', '"username"'):
            self.assertNotIn(secret, body)
        self.assertEqual(set(d), {
            'valid', 'type', 'student_name', 'class_name', 'title', 'rank', 'score', 'max_score', 'percentage',
            'subjects', 'issued_at',
        })

    def test_verify_survives_class_and_student_changes(self):
        self.get(self.cert_url)
        cert = ClassFirstCertificate.objects.get()
        ClassMembership.objects.filter(student=self.s[0]).delete()
        self.cls.delete()
        d = client_for().get(f'/api/certificates/verify/{cert.code}/').json()
        self.assertEqual((d['student_name'], d['class_name'], d['score']), ('Ali Zokirov', '1-blue', 99))

    def test_verify_unknown_and_attempt_type_unchanged(self):
        self.assertEqual(client_for().get('/api/certificates/verify/ABCDEFGHJK/').status_code, 404)
        att = TestAttempt.objects.filter(student=self.s[0], test=self.math).get()
        att.percentage = 100
        att.save()
        att.certificate_code = certificate.ensure_certificate_code(att)
        d = client_for().get(f'/api/certificates/verify/{att.certificate_code}/').json()
        self.assertEqual(d['type'], 'attempt')
        self.assertEqual(d['subject'], 'Matematika')

    def test_codes_distinct_between_tables(self):
        self.get(self.cert_url)
        code = ClassFirstCertificate.objects.get().code
        self.assertFalse(TestAttempt.objects.filter(certificate_code=code).exists())
