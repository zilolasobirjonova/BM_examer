"""Olimpiada seed (Bosqich 13a): validator va `seed_olympiad_tests` (soxta ma'lumot bilan — haqiqiy data fayllariga
bog'lanmaydi)."""
import io
from decimal import Decimal
from unittest import mock

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db.models import Sum
from django.test import SimpleTestCase, TestCase

from apps.accounts.models import LANGUAGE_LEVELS
from apps.accounts.testing import make_user
from apps.subjects.models import Subject

from . import olympiad_validation as ov
from .models import Question, Test

COMMAND_MODULE = 'apps.tests_app.management.commands.seed_olympiad_tests'


def good_items(prefix='Savol'):
    """30 ta yaroqli item; to'g'ri javob indekslari 0,1,2,3,0,1,... (har biri >= 4 marta)."""
    return [
        {'text': f'{prefix} {i}', 'choices': [f'{i}-a', f'{i}-b', f'{i}-c', f'{i}-d'], 'answer': i % 4}
        for i in range(30)
    ]


def fake_loader(**overrides):
    """load_dataset(name) o'rniga: kichik soxta, lekin to'liq kalitli dataset'lar."""
    data = {
        'math': {g: good_items(f'M{g}') for g in range(1, 12)},
        'english': {lv: good_items(f'E{lv}') for lv in LANGUAGE_LEVELS},
        'russian': {lv: good_items(f'R{lv}') for lv in LANGUAGE_LEVELS},
    }
    data.update(overrides)

    def load(name):
        value = data[name]
        if isinstance(value, Exception):
            raise value
        return value

    return load


class ValidatorTests(SimpleTestCase):
    def errors(self, items):
        return ov.validate_set('X', items)

    def test_valid_set(self):
        e, w = self.errors(good_items())
        self.assertEqual((e, w), ([], []))

    def test_points_tiers_sum_to_50(self):
        self.assertEqual(ov.total_points(), Decimal('50.00'))
        self.assertEqual([ov.point_for(i) for i in (0, 9, 10, 19, 20, 29)], [
            Decimal('0.9'), Decimal('0.9'), Decimal('1.5'), Decimal('1.5'), Decimal('2.6'), Decimal('2.6'),
        ])

    def test_wrong_count(self):
        self.assertTrue(any('30 ta savol' in m for m in self.errors(good_items()[:29])[0]))
        self.assertTrue(any('30 ta savol' in m for m in self.errors(good_items() + good_items('Y')[:1])[0]))

    def test_each_invalid_case(self):
        def mutate(index, **changes):
            items = good_items()
            items[index] = {**items[index], **changes}
            return self.errors(items)[0]

        self.assertTrue(mutate(3, text='  '))
        self.assertTrue(mutate(3, text=None))
        self.assertTrue(mutate(3, choices=['a', 'b', 'c']))
        self.assertTrue(mutate(3, choices=['a', 'b', 'c', 'd', 'e']))
        self.assertTrue(mutate(3, choices=['a', 'b', 'c', '']))
        self.assertTrue(mutate(3, choices=['a', 'b', 'c', '   ']))
        self.assertTrue(mutate(3, choices=['a', 'b', 'c', 5]))
        self.assertTrue(mutate(3, choices=['a', 'b', 'c', 'a ']))  # takror (bo'shliq farqi)
        # ударение savollari: variantlar faqat katta harf bilan farqlanadi — bu takror EMAS
        self.assertEqual(mutate(3, choices=['крАсивее', 'красИвее', 'красивЕе', 'красивеЕ']), [])
        self.assertTrue(mutate(3, answer=4))
        self.assertTrue(mutate(3, answer=-1))
        self.assertTrue(mutate(3, answer='1'))
        self.assertTrue(mutate(3, answer=True))
        self.assertTrue(mutate(3, answer=None))
        self.assertTrue(mutate(3, formula='yes'))
        self.assertTrue(mutate(3, choices=['a' * 501, 'b', 'c', 'd']))

    def test_duplicate_texts(self):
        items = good_items()
        items[7] = {**items[7], 'text': '  savol   0 '}
        errors = self.errors(items)[0]
        self.assertEqual(len(errors), 1)
        self.assertIn('takrorlangan', errors[0])

    def test_non_dict_item_and_non_list(self):
        self.assertTrue(self.errors('abc')[0])
        items = good_items()
        items[0] = 'matn'
        self.assertTrue(any('dict' in m for m in self.errors(items)[0]))

    def test_answer_distribution_is_warning_not_error(self):
        items = [{**it, 'answer': 0} for it in good_items()]
        errors, warnings = self.errors(items)
        self.assertEqual(errors, [])
        self.assertEqual(len(warnings), 1)
        self.assertIn('notekis', warnings[0])
        items = good_items()
        for it in items[:3]:
            it['answer'] = 0  # indeks 3 uchun 7 -> 5 ta
        self.assertEqual(self.errors(items)[1], [])  # hali ham >= 4

    def test_formula_flag_allowed(self):
        items = good_items()
        items[0]['formula'] = True
        self.assertEqual(self.errors(items), ([], []))

    def test_dataset_keys(self):
        e, _ = ov.validate_dataset('math', {g: good_items(f'M{g}') for g in range(1, 11)})
        self.assertEqual(len(e), 1)
        self.assertIn('11', e[0])
        e, _ = ov.validate_dataset('english', {**{lv: good_items(lv) for lv in LANGUAGE_LEVELS}, 'D5': []})
        self.assertTrue(any('ortiqcha' in m and 'D5' in m for m in e))
        e, _ = ov.validate_dataset('russian', [])
        self.assertTrue(e)

    def test_load_dataset_reports_missing_module(self):
        with mock.patch.object(ov, 'DATASETS', {'math': ('apps.tests_app.olympiad_data.no_such', 'MATH', (1,), 'M')}):
            with self.assertRaises(ov.OlympiadDataError):
                ov.load_dataset('math')


class SeedCommandTests(TestCase):
    def setUp(self):
        self.teacher = make_user('oqituvchi', 'teacher')

    def run_cmd(self, *args, loader=None):
        out, err = io.StringIO(), io.StringIO()
        with mock.patch(f'{COMMAND_MODULE}.load_dataset', loader or fake_loader()):
            call_command('seed_olympiad_tests', *args, stdout=out, stderr=err)
        return out.getvalue(), err.getvalue()

    def test_creates_all_tests_with_exact_50(self):
        out, _ = self.run_cmd()
        self.assertEqual(Test.objects.count(), 33)
        self.assertIn('Yaratildi: 33', out)
        for t in Test.objects.all():
            total = Question.objects.filter(test=t).aggregate(s=Sum('points'))['s']
            self.assertEqual(total, Decimal('50.00'), t.title)
            self.assertEqual(t.questions.count(), 30)
            self.assertEqual(t.created_by, self.teacher)
            self.assertEqual((t.status, t.access, t.max_attempts, t.duration_minutes), ('draft', 'code', 1, 60))
            self.assertEqual(t.difficulty, 'hard')
            self.assertTrue(t.require_fullscreen and t.shuffle_questions and t.shuffle_choices)
            self.assertTrue(t.description.endswith('30 savol: 10 x 0,9 + 10 x 1,5 + 10 x 2,6 = 50 ball'))
            self.assertEqual(len(t.grade_level_list()), 1)

    def test_titles_subjects_and_levels(self):
        self.run_cmd()
        math5 = Test.objects.get(title='Olimpiada: Matematika (5-sinf)')
        self.assertEqual(
            (math5.subject.name, math5.grade_level_list(), math5.language, math5.language_level),
            ('Matematika', [5], '', ''),
        )
        en = Test.objects.get(title='Olimpiada: Ingliz tili (3-sinf)')
        self.assertEqual(
            (en.subject.name, en.grade_level_list(), en.language, en.language_level), ('Ingliz tili', [3], 'en', 'A1+')
        )
        self.assertIn('Daraja: A1+ (3-sinf)', en.description)
        ru = Test.objects.get(title='Olimpiada: Rus tili (11-sinf)')
        self.assertEqual((ru.subject.name, ru.grade_level_list(), ru.language, ru.language_level), (
            'Rus tili', [11], 'ru', 'C1'))
        self.assertEqual(Test.objects.filter(language='en').count(), 11)
        self.assertEqual(Test.objects.filter(language='ru').count(), 11)

    def test_grade_to_level_map(self):
        self.run_cmd()
        expected = dict(zip(range(1, 12), ['A1', 'A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1', 'C1']))
        self.assertEqual(ov.GRADE_LANGUAGE_LEVEL, expected)
        for subject, lang in (('Ingliz tili', 'en'), ('Rus tili', 'ru')):
            tests = Test.objects.filter(subject__name=subject)
            self.assertEqual(tests.count(), 11)
            for t in tests:
                (grade,) = t.grade_level_list()
                self.assertEqual((t.language, t.language_level), (lang, expected[grade]))
                self.assertEqual(t.title, f'Olimpiada: {subject} ({grade}-sinf)')

    def test_question_structure_points_and_correct_choice(self):
        self.run_cmd('--only', 'math')
        t = Test.objects.get(title='Olimpiada: Matematika (3-sinf)')
        qs = list(t.questions.order_by('order').prefetch_related('choices'))
        self.assertEqual([q.points for q in qs[:10]], [Decimal('0.9')] * 10)
        self.assertEqual([q.points for q in qs[10:20]], [Decimal('1.5')] * 10)
        self.assertEqual([q.points for q in qs[20:]], [Decimal('2.6')] * 10)
        self.assertEqual({q.difficulty for q in qs[:10]}, {'easy'})
        self.assertEqual({q.difficulty for q in qs[20:]}, {'hard'})
        items = good_items('M3')
        for q, item in zip(qs, items, strict=True):
            self.assertEqual(q.question_type, 'single')
            self.assertEqual(q.text, item['text'])
            choices = list(q.choices.all())
            self.assertEqual(len(choices), 4)
            self.assertEqual([c.text for c in choices], item['choices'])
            self.assertEqual([i for i, c in enumerate(choices) if c.is_correct], [item['answer']])

    def test_formula_flag(self):
        math = {g: good_items(f'M{g}') for g in range(1, 12)}
        math[1][0]['formula'] = True
        self.run_cmd('--only', 'math', loader=fake_loader(math=math))
        q = Test.objects.get(title='Olimpiada: Matematika (1-sinf)').questions.order_by('order')
        self.assertTrue(q[0].has_formula)
        self.assertFalse(q[1].has_formula)

    def test_idempotent(self):
        self.run_cmd()
        out, _ = self.run_cmd()
        self.assertEqual(Test.objects.count(), 33)
        self.assertIn('Yaratildi: 0', out)
        self.assertIn("o'tkazib yuborildi (mavjud): 33", out)
        self.assertEqual(Question.objects.count(), 33 * 30)
        self.assertEqual(Subject.objects.count(), 3)

    def test_only_option(self):
        self.run_cmd('--only', 'english')
        self.assertEqual(Test.objects.count(), 11)
        self.assertEqual(set(Test.objects.values_list('language', flat=True)), {'en'})
        self.run_cmd('--only', 'russian')
        self.assertEqual(Test.objects.count(), 22)

    def test_activate_only_new_tests(self):
        self.run_cmd('--only', 'math')
        t = Test.objects.get(title='Olimpiada: Matematika (1-sinf)')
        self.assertEqual(t.status, 'draft')
        self.run_cmd('--only', 'english', '--activate')
        self.assertEqual(set(Test.objects.filter(language='en').values_list('status', flat=True)), {'active'})
        math_statuses = Test.objects.filter(subject__name='Matematika').values_list('status', flat=True)
        self.assertEqual(set(math_statuses), {'draft'})
        self.run_cmd('--only', 'math', '--activate')  # mavjud draft testlar o'tkazib yuboriladi (o'zgarmaydi)
        t.refresh_from_db()
        self.assertEqual(t.status, 'draft')

    def test_teacher_option(self):
        other = make_user('ustoz2', 'teacher')
        self.run_cmd('--only', 'english', '--teacher', 'ustoz2')
        self.assertEqual(set(Test.objects.values_list('created_by', flat=True)), {other.id})
        with self.assertRaises(CommandError):
            self.run_cmd('--teacher', 'yoq-odam')

    def test_default_teacher_prefers_oqituvchi_then_first(self):
        make_user('aaa', 'teacher')
        self.run_cmd('--only', 'english')
        self.assertEqual(set(Test.objects.values_list('created_by__username', flat=True)), {'oqituvchi'})

    def test_no_teacher_is_error(self):
        self.teacher.delete()
        with self.assertRaises(CommandError):
            self.run_cmd()

    def test_missing_key_is_clear_error_and_nothing_created(self):
        english = {lv: good_items(lv) for lv in LANGUAGE_LEVELS if lv != 'B2+'}
        with self.assertRaises(CommandError) as ctx:
            self.run_cmd(loader=fake_loader(english=english))
        self.assertIn('B2+', str(ctx.exception))
        self.assertIn('english', str(ctx.exception))
        self.assertEqual(Test.objects.count(), 0)  # matematika ham yaratilmadi (qisman bajarmaydi)

    def test_missing_module_is_clear_error(self):
        err = ov.OlympiadDataError("russian: ma'lumot moduli topilmadi (x)")
        with self.assertRaises(CommandError) as ctx:
            self.run_cmd(loader=fake_loader(russian=err))
        self.assertIn('russian', str(ctx.exception))
        self.assertEqual(Test.objects.count(), 0)

    def test_invalid_item_is_error_nothing_created(self):
        bad = {g: good_items(f'M{g}') for g in range(1, 12)}
        bad[4][2]['answer'] = 9
        with self.assertRaises(CommandError) as ctx:
            self.run_cmd(loader=fake_loader(math=bad))
        self.assertIn('math[4]', str(ctx.exception))
        self.assertIn('3-savol', str(ctx.exception))
        self.assertEqual(Test.objects.count(), 0)

    def test_distribution_warning_does_not_stop(self):
        skewed = {g: [{**it, 'answer': 0} for it in good_items(f'M{g}')] for g in range(1, 12)}
        _, err = self.run_cmd('--only', 'math', loader=fake_loader(math=skewed))
        self.assertIn('Ogohlantirish', err)
        self.assertEqual(Test.objects.count(), 11)

    def test_partial_failure_rolls_back_everything(self):
        with mock.patch(f'{COMMAND_MODULE}.ov.point_for', side_effect=lambda i: Decimal('1')):
            with self.assertRaises(CommandError):  # jami 30 != 50.00 -> tranzaksiya qaytariladi
                self.run_cmd('--only', 'math')
        self.assertEqual(Test.objects.count(), 0)
        self.assertEqual(Question.objects.count(), 0)
