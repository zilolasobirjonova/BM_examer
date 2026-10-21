"""Namunaviy testlar: ma'lumot tuzilishi validatori va `seed_sample_tests` buyrug'i."""
import io

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from apps.accounts.testing import make_user
from apps.subjects.models import Subject

from .models import Choice, Question, Test
from .sample_data import SAMPLE_TESTS, SUBJECTS

MIN_TESTS = 24


class SampleDataTests(TestCase):
    def test_structure(self):
        self.assertGreaterEqual(len(SAMPLE_TESTS), MIN_TESTS)
        titles = [t['title'] for t in SAMPLE_TESTS]
        self.assertEqual(len(titles), len(set(titles)), 'takror title')
        for t in SAMPLE_TESTS:
            label = t['title']
            self.assertLessEqual(len(label), 200, label)
            self.assertIn(t['subject'], SUBJECTS, label)
            self.assertIn(t['difficulty'], ('easy', 'medium', 'hard'), label)
            self.assertTrue(10 <= t['duration_minutes'] <= 30, label)
            self.assertIn(t['max_attempts'], (0, 3), label)
            levels = t['grade_levels']
            self.assertTrue(levels and len(levels) == len(set(levels)), label)
            self.assertTrue(all(isinstance(lv, int) and 1 <= lv <= 11 for lv in levels), label)
            self.assertEqual(len(t['questions']), 10, label)
            for q in t['questions']:
                self._check_question(q, label)

    def _check_question(self, q, label):
        ctx = f"{label}: {q['text']}"
        choices = q['choices']
        n_ok = sum(1 for c in choices if c['is_correct'])
        texts = [c['text'] for c in choices]
        self.assertTrue(q['text'].strip(), ctx)
        self.assertEqual(len(texts), len(set(texts)), f'variantlar takrori: {ctx}')
        self.assertTrue(all(t.strip() and len(t) <= 500 for t in texts), ctx)
        self.assertTrue(2 <= len(choices) <= 6, ctx)
        formula = '$' in q['text'] or any('$' in t for t in texts)
        self.assertEqual(q['has_formula'], formula, ctx)
        if q['type'] == 'single':
            self.assertEqual(n_ok, 1, ctx)
            self.assertGreaterEqual(len(choices), 3, ctx)
        elif q['type'] == 'multiple':
            self.assertGreaterEqual(n_ok, 2, ctx)
            self.assertLess(n_ok, len(choices), ctx)
        else:
            self.assertEqual(q['type'], 'true_false', ctx)
            self.assertEqual((len(choices), n_ok), (2, 1), ctx)

    def test_coverage(self):
        bands = [(1, 4), (5, 7), (8, 9), (10, 11)]
        for lo, hi in bands:
            self.assertTrue(
                any(set(range(lo, hi + 1)) & set(t['grade_levels']) for t in SAMPLE_TESTS), (lo, hi)
            )
        self.assertEqual({t['subject'] for t in SAMPLE_TESTS}, set(SUBJECTS))
        types = {q['type'] for t in SAMPLE_TESTS for q in t['questions']}
        self.assertEqual(types, {'single', 'multiple', 'true_false'})

    def test_correct_position_varies(self):
        positions = {
            next(i for i, c in enumerate(q['choices']) if c['is_correct'])
            for t in SAMPLE_TESTS for q in t['questions'] if q['type'] == 'single'
        }
        self.assertGreaterEqual(len(positions), 3)


class SeedCommandTests(TestCase):
    def setUp(self):
        self.teacher = make_user('oqituvchi', 'teacher')

    def run_cmd(self, *args):
        out = io.StringIO()
        call_command('seed_sample_tests', *args, stdout=out)
        return out.getvalue()

    def test_creates_drafts_and_is_idempotent(self):
        self.run_cmd()
        n = len(SAMPLE_TESTS)
        self.assertEqual(Test.objects.count(), n)
        self.assertEqual(Question.objects.count(), n * 10)
        self.assertEqual(Subject.objects.count(), len(SUBJECTS))
        self.assertFalse(Test.objects.exclude(status='draft').exists())
        self.assertTrue(all(t.created_by == self.teacher for t in Test.objects.all()))
        counts = (Test.objects.count(), Question.objects.count(), Choice.objects.count(), Subject.objects.count())
        out = self.run_cmd()
        self.assertIn(f'o\'tkazib yuborildi (mavjud): {n}', out)
        self.assertEqual(
            counts, (Test.objects.count(), Question.objects.count(), Choice.objects.count(), Subject.objects.count())
        )

    def test_grade_levels_and_fields_saved(self):
        self.run_cmd('--teacher', 'oqituvchi')
        data = SAMPLE_TESTS[0]
        t = Test.objects.get(title=data['title'])
        self.assertEqual(t.grade_level_list(), sorted(data['grade_levels']))
        self.assertEqual((t.difficulty, t.duration_minutes, t.max_attempts), (
            data['difficulty'], data['duration_minutes'], data['max_attempts']))
        q = t.questions.first()
        self.assertEqual(q.choices.filter(is_correct=True).count(), 1)

    def test_activate(self):
        self.run_cmd('--activate')
        self.assertFalse(Test.objects.exclude(status='active').exists())
        self.assertEqual(Test.objects.count(), len(SAMPLE_TESTS))

    def test_existing_subject_reused_case_insensitive(self):
        Subject.objects.create(name='matematika')
        self.run_cmd()
        self.assertEqual(Subject.objects.filter(name__iexact='matematika').count(), 1)

    def test_errors(self):
        with self.assertRaises(CommandError):
            self.run_cmd('--teacher', 'yoq')
        make_user('stu', 'student')
        with self.assertRaises(CommandError):
            self.run_cmd('--teacher', 'stu')
        self.teacher.delete()
        with self.assertRaises(CommandError):
            self.run_cmd()
        self.assertEqual(Test.objects.count(), 0)
