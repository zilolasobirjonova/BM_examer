"""Bitta urinish — bitta qurilma (X-Device-Id): takeover, save-answer/tab-switch/submit 409, natijalarda ko'rinish."""
import io
from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from openpyxl import load_workbook

from apps.accounts.testing import add_question, client_for, correct_ids, make_subject, make_test, make_user

from . import services
from .models import TestAttempt

A, B = 'device-aaaa-1111', 'device-bbbb-2222'
MSG = "Bu test boshqa qurilmada ochilgan. Shu qurilmada davom etish uchun testni qayta oching."


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1', 'student')
        self.test = make_test(self.teacher, make_subject(), 'active', max_attempts=3, duration_minutes=10)
        self.q = add_question(self.test, 'single', correct=(1,), points=2)
        self.c = client_for(self.student)

    def post(self, action, body=None, device=None, c=None):
        extra = {'HTTP_X_DEVICE_ID': device} if device else {}
        return (c or self.c).post(f'/api/tests/{self.test.id}/{action}/', body or {}, format='json', **extra)

    def start(self, device=None):
        return self.post('start', device=device)

    def save(self, device=None):
        return self.post('save-answer', {'question_id': self.q.id, 'selected_choices': correct_ids(self.q)}, device)

    def attempt(self):
        return TestAttempt.objects.get(test=self.test, student=self.student, is_completed=False)

    def assert_taken_over(self, r):
        self.assertEqual(r.status_code, 409, r.data)
        self.assertEqual(r.data['code'], 'attempt_taken_over')
        self.assertEqual(r.data['detail'], MSG)


class StartDeviceTests(Base):
    def test_new_attempt_stores_device(self):
        r = self.start(A)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['attempt']['device_switches'], 0)
        self.assertFalse(r.data['attempt']['device_taken_over'])
        att = self.attempt()
        self.assertEqual((att.device_id, att.device_switches), (A, 0))

    def test_resume_same_device_no_change(self):
        self.start(A)
        r = self.start(A)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data['attempt']['resumed'])
        self.assertFalse(r.data['attempt']['device_taken_over'])
        self.assertEqual(self.attempt().device_switches, 0)

    def test_resume_other_device_takes_over(self):
        self.start(A)
        r = self.start(B)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.data['attempt']['device_taken_over'])
        self.assertEqual(r.data['attempt']['device_switches'], 1)
        att = self.attempt()
        self.assertEqual((att.device_id, att.device_switches), (B, 1))
        # qayta start (shu qurilma) — o'zgarmaydi
        r = self.start(B)
        self.assertFalse(r.data['attempt']['device_taken_over'])
        self.assertEqual(self.attempt().device_switches, 1)
        # orqaga qaytish — yana takeover
        r = self.start(A)
        self.assertEqual(r.data['attempt']['device_switches'], 2)

    def test_resume_without_header_keeps_device(self):
        self.start(A)
        r = self.start()
        self.assertEqual(r.status_code, 200)
        self.assertFalse(r.data['attempt']['device_taken_over'])
        att = self.attempt()
        self.assertEqual((att.device_id, att.device_switches), (A, 0))

    def test_legacy_attempt_gets_bound_without_switch(self):
        self.start()  # header'siz: device_id bo'sh
        self.assertEqual(self.attempt().device_id, '')
        r = self.start(A)
        self.assertFalse(r.data['attempt']['device_taken_over'])
        att = self.attempt()
        self.assertEqual((att.device_id, att.device_switches), (A, 0))

    def test_invalid_header_400(self):
        for bad in ('x' * 65, 'a b', 'a/b', '<script>'):
            r = self.start(bad)
            self.assertEqual(r.status_code, 400, bad)
            self.assertEqual(r.data['code'], 'invalid_device_id')


class GuardTests(Base):
    def test_old_device_blocked_after_takeover(self):
        self.start(A)
        self.start(B)
        self.assert_taken_over(self.save(A))
        self.assert_taken_over(self.post('tab-switch', device=A))
        self.assert_taken_over(self.post('submit', device=A))
        att = self.attempt()
        self.assertEqual(att.tab_switches, 0)
        self.assertEqual(att.answers.count(), 0)  # eski qurilma hech narsa yoza olmadi
        # yangi qurilma ishlaydi
        self.assertEqual(self.save(B).status_code, 200)
        self.assertEqual(self.post('tab-switch', device=B).status_code, 200)
        r = self.post('submit', device=B)
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['score'], 2)

    def test_old_device_submit_with_answers_does_not_write(self):
        self.start(A)
        self.start(B)
        body = {'answers': [{'question_id': self.q.id, 'selected_choices': correct_ids(self.q)}]}
        self.assert_taken_over(self.post('submit', body, A))
        self.assertEqual(self.attempt().answers.count(), 0)

    def test_missing_header_on_device_bound_attempt_409(self):
        self.start(A)
        self.assert_taken_over(self.save())
        self.assert_taken_over(self.post('tab-switch'))
        self.assert_taken_over(self.post('submit'))

    def test_same_device_other_tab_allowed(self):
        self.start(A)
        # boshqa brauzer tabi — o'sha profil, o'sha X-Device-Id
        self.assertEqual(self.start(A).status_code, 200)
        self.assertEqual(self.save(A).status_code, 200)
        self.assertEqual(self.post('tab-switch', device=A).status_code, 200)

    def test_legacy_attempt_without_device_works_with_and_without_header(self):
        self.start()
        self.assertEqual(self.save().status_code, 200)
        self.assertEqual(self.save(A).status_code, 200)  # bog'lanmagan urinish: header berilsa ham tekshirilmaydi
        self.assertEqual(self.post('tab-switch').status_code, 200)
        self.assertEqual(self.post('submit').status_code, 200)

    def test_expired_attempt_lazy_finalize_ignores_device(self):
        self.start(A)
        att = self.attempt()
        TestAttempt.objects.filter(pk=att.pk).update(started_at=timezone.now() - timedelta(minutes=30))
        # lazy yopish (teacher natijalari) qurilmaga bog'liq emas
        r = client_for(self.teacher).get(f'/api/results/test/{self.test.id}/')
        self.assertEqual(r.status_code, 200)
        att.refresh_from_db()
        self.assertTrue(att.is_completed)

    def test_close_open_and_close_expired_ignore_device(self):
        self.start(A)
        services.close_open_attempts(self.test)
        self.assertTrue(TestAttempt.objects.get(student=self.student).is_completed)
        s2 = make_user('s2', 'student')
        client_for(s2).post(f'/api/tests/{self.test.id}/start/', HTTP_X_DEVICE_ID=B)
        TestAttempt.objects.filter(student=s2).update(started_at=timezone.now() - timedelta(minutes=30))
        self.assertEqual(services.close_expired_attempts(test=self.test), 1)

    def test_auto_submit_after_takeover_only_from_new_device(self):
        self.start(A)
        self.start(B)
        att = self.attempt()
        TestAttempt.objects.filter(pk=att.pk).update(started_at=timezone.now() - timedelta(minutes=10, seconds=5))
        self.assert_taken_over(self.post('submit', device=A))
        self.assertEqual(self.post('submit', device=B).status_code, 200)


class VisibilityTests(Base):
    def setUp(self):
        super().setUp()
        self.start(A)
        self.start(B)
        self.save(B)
        self.post('submit', device=B)
        self.att = TestAttempt.objects.get(student=self.student)

    def test_student_does_not_see_device_info(self):
        r = self.c.get(f'/api/results/attempt/{self.att.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertNotIn('device', str(r.data))
        r = self.c.get('/api/results/my/')
        self.assertNotIn('device', str(r.data))

    def test_student_submit_response_has_no_device_info(self):
        s2 = make_user('s2', 'student')
        c2 = client_for(s2)
        c2.post(f'/api/tests/{self.test.id}/start/', HTTP_X_DEVICE_ID=A)
        r = c2.post(f'/api/tests/{self.test.id}/submit/', {}, format='json', HTTP_X_DEVICE_ID=A)
        self.assertEqual(r.status_code, 200)
        self.assertNotIn('device', str(r.data))

    def test_teacher_and_admin_see_device_switches(self):
        for u in (self.teacher, self.admin):
            r = client_for(u).get(f'/api/results/test/{self.test.id}/')
            self.assertEqual(r.data['results'][0]['device_switches'], 1)
            r = client_for(u).get(f'/api/results/attempt/{self.att.id}/')
            self.assertEqual(r.data['device_switches'], 1)
            self.assertNotIn('device_id', r.data)

    def test_export_has_column(self):
        r = client_for(self.teacher).get(f'/api/results/test/{self.test.id}/export/?format=xlsx')
        self.assertEqual(r.status_code, 200)
        ws = load_workbook(io.BytesIO(r.content)).active
        header = [c.value for c in ws[2]]
        self.assertIn('Qurilma almashtirish', header)
        self.assertEqual(ws[3][header.index('Qurilma almashtirish')].value, 1)
        r = client_for(self.teacher).get(f'/api/results/test/{self.test.id}/export/?format=pdf')
        self.assertEqual(r.status_code, 200)
