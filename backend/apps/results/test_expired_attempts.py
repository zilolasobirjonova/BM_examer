"""Vaqti o'tgan, lekin hech kim yopmagan urinishlar: command, o'qituvchi natijalari, student o'z urinishi."""
from datetime import timedelta
from io import StringIO

from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.results import services
from apps.results.models import TestAttempt


class ExpiredAttemptsTests(TestCase):
    def setUp(self):
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1', 'student')
        self.subject = make_subject()
        self.test = make_test(self.teacher, self.subject, 'active', duration_minutes=10)
        add_question(self.test, points=2)

    def open_attempt(self, minutes_ago):
        att = TestAttempt.objects.create(test=self.test, student=self.student, attempt_number=1)
        TestAttempt.objects.filter(pk=att.pk).update(started_at=timezone.now() - timedelta(minutes=minutes_ago))
        return TestAttempt.objects.get(pk=att.pk)

    def test_command_closes_only_expired(self):
        expired = self.open_attempt(minutes_ago=15)  # deadline 10 min + 30 s grace o'tgan
        other = make_user('s2', 'student')
        fresh = TestAttempt.objects.create(test=self.test, student=other, attempt_number=1)
        out = StringIO()
        call_command('close_expired_attempts', stdout=out)
        expired.refresh_from_db()
        fresh.refresh_from_db()
        self.assertTrue(expired.is_completed)
        self.assertEqual(expired.finished_at, services.attempt_deadline(expired))
        self.assertFalse(fresh.is_completed)
        self.assertIn('1', out.getvalue())

    def test_teacher_results_close_stale_attempts(self):
        self.open_attempt(minutes_ago=20)
        r = client_for(self.teacher).get(f'/api/results/test/{self.test.id}/')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data['count'], 1)  # oldin ko'rinmas edi
        self.assertEqual(r.data['summary']['attempts'], 1)

    def test_teacher_stats_and_export_close_stale_attempts(self):
        self.open_attempt(minutes_ago=20)
        r = client_for(self.teacher).get('/api/results/stats/')
        self.assertEqual(r.data['attempts'], 1)

    def test_student_gets_result_of_expired_attempt(self):
        att = self.open_attempt(minutes_ago=20)
        r = client_for(self.student).get(f'/api/results/attempt/{att.id}/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['is_completed'])
        self.assertEqual(r.data['score'], 0)

    def test_student_cannot_see_running_attempt(self):
        att = self.open_attempt(minutes_ago=1)
        r = client_for(self.student).get(f'/api/results/attempt/{att.id}/')
        self.assertEqual(r.status_code, 403)

    def test_attempt_within_grace_stays_open(self):
        att = self.open_attempt(minutes_ago=10)  # deadline o'tgan, lekin 30 s grace ichida (~0 s)
        TestAttempt.objects.filter(pk=att.pk).update(started_at=timezone.now() - timedelta(minutes=10, seconds=5))
        self.assertEqual(services.close_expired_attempts(), 0)
