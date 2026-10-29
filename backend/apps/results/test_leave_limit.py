"""Imtihon oynasidan chiqish -> avto-yakunlash (tab-switch) va submit_reason."""
import io
from datetime import timedelta

from django.test import TestCase, override_settings
from django.utils import timezone
from openpyxl import load_workbook

from apps.accounts.testing import add_question, client_for, correct_ids, make_subject, make_test, make_user

from . import services
from .models import SubmitReason, TestAttempt

DEV = 'device-aaaa-1111'


class Base(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1', 'student', grade_level=6)
        self.test = make_test(self.teacher, make_subject(), 'active', max_attempts=3, duration_minutes=10)
        self.q1 = add_question(self.test, 'single', correct=(1,), points=2)
        self.q2 = add_question(self.test, 'true_false', correct=(0,), points=1)
        self.c = client_for(self.student)

    def post(self, action, body=None, device=None, c=None):
        extra = {'HTTP_X_DEVICE_ID': device} if device else {}
        return (c or self.c).post(f'/api/tests/{self.test.id}/{action}/', body or {}, format='json', **extra)

    def answer_q1(self, device=None):
        return self.post('save-answer', {'question_id': self.q1.id, 'selected_choices': correct_ids(self.q1)}, device)

    def attempt(self):
        return TestAttempt.objects.get(test=self.test, student=self.student)


class LeaveLimitTests(Base):
    def test_first_leave_warns_second_auto_submits(self):
        self.post('start')
        self.assertEqual(self.answer_q1().status_code, 200)
        r = self.post('tab-switch')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(
            r.data, {'tab_switches': 1, 'limit': 2, 'remaining': 1, 'auto_submitted': False}
        )
        self.assertFalse(self.attempt().is_completed)
        r = self.post('tab-switch')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['auto_submitted'])
        self.assertEqual((r.data['tab_switches'], r.data['limit'], r.data['remaining']), (2, 2, 0))
        self.assertIn('detail', r.data)
        res = r.data['result']
        self.assertEqual((res['score'], res['max_score'], res['submit_reason']), (2, 3, 'leave_limit'))
        self.assertTrue(res['is_completed'])
        a = self.attempt()
        self.assertTrue(a.is_completed)
        self.assertEqual((a.score, a.correct_answers, a.submit_reason, a.tab_switches), (2, 1, 'leave_limit', 2))
        self.assertIsNotNone(a.finished_at)
        self.assertEqual(a.answers.count(), 2)  # javobi yo'q savol ham yozildi (0 ball)

    def test_closed_attempt_rejects_further_calls(self):
        self.post('start')
        self.post('tab-switch')
        self.post('tab-switch')
        r = self.post('tab-switch')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['code'], 'already_submitted')
        self.assertEqual(self.attempt().tab_switches, 2)  # oshmadi
        self.assertEqual(TestAttempt.objects.count(), 1)  # ikki marta yakunlanmadi

    def test_register_leave_is_idempotent_on_closed(self):
        self.post('start')
        att = self.attempt()
        services.register_leave(att.pk)
        _, auto = services.register_leave(att.pk)
        self.assertTrue(auto)
        finished_at = self.attempt().finished_at
        with self.assertRaises(Exception) as ctx:
            services.register_leave(att.pk)
        self.assertEqual(ctx.exception.detail['code'], 'already_submitted')
        self.assertEqual(self.attempt().finished_at, finished_at)

    def test_device_check_still_works(self):
        self.post('start', device=DEV)
        r = self.post('tab-switch', device='device-bbbb-2222')
        self.assertEqual((r.status_code, r.data['code']), (409, 'attempt_taken_over'))
        self.assertEqual(self.attempt().tab_switches, 0)
        self.assertEqual(self.post('tab-switch', device=DEV).status_code, 200)

    @override_settings(EXAM_LEAVE_LIMIT=4)
    def test_limit_from_settings(self):
        r = self.post('start')
        self.assertEqual(r.data['attempt']['leave_limit'], 4)
        for n in (1, 2, 3):
            r = self.post('tab-switch')
            self.assertEqual((r.data['tab_switches'], r.data['remaining'], r.data['auto_submitted']),
                             (n, 4 - n, False))
        r = self.post('tab-switch')
        self.assertTrue(r.data['auto_submitted'])

    @override_settings(EXAM_LEAVE_LIMIT=1)
    def test_limit_one_submits_immediately(self):
        self.post('start')
        self.assertTrue(self.post('tab-switch').data['auto_submitted'])

    def test_start_returns_leave_limit_and_counter_on_resume(self):
        self.assertEqual(self.post('start').data['attempt']['leave_limit'], 2)
        self.post('tab-switch')
        r = self.post('start')
        self.assertEqual((r.data['attempt']['tab_switches'], r.data['attempt']['leave_limit']), (1, 2))

    def test_works_without_require_fullscreen(self):
        # Backend to'liq ekransiz holat uchun alohida to'siq qo'ymaydi (iPhone va h.k.): faqat chiqish hisobi.
        type(self.test).objects.filter(pk=self.test.pk).update(require_fullscreen=False)
        self.post('start')
        self.assertEqual(self.post('tab-switch').data['tab_switches'], 1)

    def test_expired_attempt_reason_is_timeout(self):
        self.post('start')
        TestAttempt.objects.update(started_at=timezone.now() - timedelta(minutes=30))
        self.post('tab-switch')
        r = self.post('tab-switch')
        self.assertTrue(r.data['auto_submitted'])
        self.assertEqual(self.attempt().submit_reason, 'timeout')

    def test_settings_validation(self):
        from django.core.exceptions import ImproperlyConfigured

        from config.settings import _resolve_leave_limit

        self.assertEqual(_resolve_leave_limit('3'), 3)
        for bad in ('0', '11', 'x', ''):
            with self.assertRaises(ImproperlyConfigured):
                _resolve_leave_limit(bad)


class SubmitReasonTests(Base):
    def test_manual_submit(self):
        self.post('start')
        r = self.post('submit')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['submit_reason'], 'manual')
        self.assertEqual(self.attempt().submit_reason, 'manual')

    def test_late_submit_is_timeout(self):
        self.post('start')
        TestAttempt.objects.update(started_at=timezone.now() - timedelta(minutes=11))
        self.assertEqual(self.post('submit').data['submit_reason'], 'timeout')

    def test_close_expired_is_timeout(self):
        self.post('start')
        TestAttempt.objects.update(started_at=timezone.now() - timedelta(hours=3))
        self.assertEqual(services.close_expired_attempts(), 1)
        self.assertEqual(self.attempt().submit_reason, SubmitReason.TIMEOUT)

    def test_teacher_complete_is_test_closed(self):
        self.post('start')
        self.assertEqual(client_for(self.teacher).post(f'/api/tests/{self.test.id}/complete/').status_code, 200)
        self.assertEqual(self.attempt().submit_reason, SubmitReason.TEST_CLOSED)

    def test_visible_to_student_and_staff(self):
        self.post('start')
        self.post('tab-switch')
        self.post('tab-switch')
        a = self.attempt()
        r = self.c.get(f'/api/results/attempt/{a.pk}/')
        self.assertEqual(r.data['submit_reason'], 'leave_limit')
        self.assertNotIn('tab_switches', r.data)  # o'quvchiga hisoblagich ko'rsatilmaydi (avvalgidek)
        r = self.c.get('/api/results/my/')
        self.assertEqual(r.data['results'][0]['submit_reason'], 'leave_limit')
        t = client_for(self.teacher)
        r = t.get(f'/api/results/attempt/{a.pk}/')
        self.assertEqual((r.data['submit_reason'], r.data['student']['grade_level']), ('leave_limit', 6))
        r = t.get(f'/api/results/test/{self.test.id}/')
        row = r.data['results'][0]
        self.assertEqual((row['submit_reason'], row['student']['grade_level']), ('leave_limit', 6))

    def test_old_attempts_have_empty_reason(self):
        self.post('start')
        TestAttempt.objects.update(is_completed=True)
        self.assertEqual(self.attempt().submit_reason, '')

    def test_export_columns(self):
        self.post('start')
        self.post('tab-switch')
        self.post('tab-switch')
        r = client_for(self.teacher).get(f'/api/results/test/{self.test.id}/export/?format=xlsx')
        self.assertEqual(r.status_code, 200)
        ws = load_workbook(io.BytesIO(r.content)).active
        header = [c.value for c in ws[2]]
        row = dict(zip(header, [c.value for c in ws[3]], strict=True))
        self.assertEqual(row['Sinf darajasi'], 6)
        self.assertEqual(row['Yakunlanish sababi'], 'Oynadan chiqdi (avto)')
        self.assertEqual(client_for(self.teacher).get(
            f'/api/results/test/{self.test.id}/export/?format=pdf').status_code, 200)
