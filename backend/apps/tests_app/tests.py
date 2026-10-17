from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.results.models import Answer, AnswerChoice, TestAttempt
from apps.subjects.models import Subject

from .models import Choice, Question, Test

User = get_user_model()


class ModelsTests(TestCase):
    def setUp(self):
        self.teacher = User.objects.create_user('t1', password='pw12345!', role='teacher')
        self.subject = Subject.objects.create(name='Math')
        self.test = Test.objects.create(title='T', subject=self.subject, created_by=self.teacher)

    def test_user_default_role_is_student(self):
        self.assertEqual(User.objects.create_user('s1', password='x').role, 'student')

    def test_code_format_and_uniqueness(self):
        self.assertRegex(self.test.test_code, r'^BM-[A-Z0-9]{6}$')
        codes = {
            Test.objects.create(title=str(i), subject=self.subject, created_by=self.teacher).test_code
            for i in range(30)
        }
        self.assertEqual(len(codes), 30)

    def test_code_not_changed_on_resave(self):
        code = self.test.test_code
        self.test.title = 'Changed'
        self.test.save()
        self.test.refresh_from_db()
        self.assertEqual(self.test.test_code, code)

    def test_defaults(self):
        self.assertEqual(self.test.status, 'draft')
        self.assertEqual(self.test.max_attempts, 1)
        self.assertEqual(self.test.show_results, 'score_only')

    def test_multiple_choice_answer_through_table(self):
        q = Question.objects.create(test=self.test, text='q', question_type='multiple')
        c1 = Choice.objects.create(question=q, text='a', is_correct=True)
        c2 = Choice.objects.create(question=q, text='b', is_correct=True)
        attempt = TestAttempt.objects.create(test=self.test, student=self.teacher)
        ans = Answer.objects.create(attempt=attempt, question=q)
        AnswerChoice.objects.create(answer=ans, choice=c1)
        AnswerChoice.objects.create(answer=ans, choice=c2)
        self.assertEqual(ans.selected_choices.count(), 2)

    def test_duplicate_attempt_number_rejected(self):
        TestAttempt.objects.create(test=self.test, student=self.teacher)
        with self.assertRaises(IntegrityError), transaction.atomic():
            TestAttempt.objects.create(test=self.test, student=self.teacher)

    def test_duplicate_answer_rejected(self):
        q = Question.objects.create(test=self.test, text='q')
        attempt = TestAttempt.objects.create(test=self.test, student=self.teacher)
        Answer.objects.create(attempt=attempt, question=q)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Answer.objects.create(attempt=attempt, question=q)

    def test_subject_with_tests_is_protected(self):
        from django.db.models import ProtectedError
        with self.assertRaises(ProtectedError):
            self.subject.delete()


class DatabaseConfigTests(TestCase):
    def test_sqlite_waits_for_write_lock_instead_of_failing(self):
        """Parallel start/submit da 'database is locked' (500) bo'lmasligi uchun IMMEDIATE + timeout kerak."""
        from django.conf import settings

        opts = settings.DATABASES['default']['OPTIONS']
        self.assertEqual(opts['transaction_mode'], 'IMMEDIATE')
        self.assertGreaterEqual(opts['timeout'], 10)


class AdminPagesTests(TestCase):
    def test_all_admin_pages_render(self):
        from django.apps import apps
        admin = User.objects.create_superuser('adm', 'a@a.uz', 'pw12345!', role='admin')
        self.client.force_login(admin)
        for m in apps.get_models():
            base = f'/admin/{m._meta.app_label}/{m._meta.model_name}/'
            for url in (base, base + 'add/'):
                r = self.client.get(url)
                if r.status_code == 404:
                    continue  # model admin'ga ulanmagan (masalan AnswerChoice)
                if m._meta.app_label == 'token_blacklist' and url.endswith('/add/'):
                    self.assertIn(r.status_code, (200, 403), url)  # OutstandingToken admin'da add taqiqlangan
                    continue
                self.assertEqual(r.status_code, 200, url)
