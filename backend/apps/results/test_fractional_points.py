"""Kasr ball (Bosqich 13a): 0.9 / 1.5 / 2.6 — Decimal arifmetikasi, JSON'da raqam, eksport, import, validatsiya."""
import io
import json
from decimal import Decimal

from django.test import TestCase
from openpyxl import load_workbook

from apps.accounts.testing import client_for, correct_ids, make_subject, make_test, make_user
from apps.results import export
from apps.results.models import TestAttempt
from apps.tests_app.models import Choice, Question, Test

TIERS = (Decimal('0.9'), Decimal('1.5'), Decimal('2.6'))


def add_fraction_question(test, order, points, qtype='single', correct=(0,)):
    q = Question.objects.create(
        test=test, question_type=qtype, text=f'Savol {order}', points=points, order=order,
    )
    for i, t in enumerate(['A', 'B', 'C', 'D']):
        Choice.objects.create(question=q, text=t, is_correct=i in correct, order=i)
    return q


def make_olympiad_like_test(teacher):
    """30 savol: 10 x 0.9 + 10 x 1.5 + 10 x 2.6 = 50. Qaytaradi: (test, [savollar])."""
    test = make_test(teacher, make_subject('Olimpiada'), 'active', max_attempts=0, duration_minutes=60)
    questions = []
    for i in range(30):
        questions.append(add_fraction_question(test, i + 1, TIERS[i // 10]))
    return test, questions


class FractionalScoringTests(TestCase):
    def setUp(self):
        self.teacher = make_user('t1', 'teacher')
        self.student = make_user('s1', 'student', first_name='Ali', last_name='Valiyev', english_level='B1')
        self.test, self.qs = make_olympiad_like_test(self.teacher)
        self.c = client_for(self.student)
        self.tc = client_for(self.teacher)

    def run_attempt(self, correct_indexes, client=None):
        """correct_indexes — to'g'ri javob beriladigan savollar (self.qs bo'yicha). Qaytaradi: submit javobi."""
        client = client or self.c
        self.assertIn(client.post(f'/api/tests/{self.test.id}/start/').status_code, (200, 201))
        for i in correct_indexes:
            q = self.qs[i]
            r = client.post(
                f'/api/tests/{self.test.id}/save-answer/',
                {'question_id': q.id, 'selected_choices': correct_ids(q)}, format='json',
            )
            self.assertEqual(r.status_code, 200, r.content)
        return client.post(f'/api/tests/{self.test.id}/submit/', {}, format='json')

    def test_total_is_exactly_50(self):
        total = sum((q.points for q in self.qs), Decimal('0'))
        self.assertEqual(total, Decimal('50.0'))
        r = self.tc.get(f'/api/results/test/{self.test.id}/')
        self.assertEqual(json.loads(r.content)['summary']['max_score'], 50)

    def test_all_correct_gives_50_and_100_percent(self):
        r = self.run_attempt(range(30))
        data = json.loads(r.content)
        self.assertEqual(data['score'], 50)
        self.assertEqual(data['max_score'], 50)
        self.assertEqual(data['percentage'], 100)
        self.assertEqual(data['total_questions'], 30)
        attempt = TestAttempt.objects.get()
        self.assertIsInstance(attempt.score, Decimal)
        self.assertEqual(attempt.score, Decimal('50.00'))
        self.assertEqual(attempt.correct_answers, 30)

    def test_partial_three_small_and_one_big_gives_exact_5_3(self):
        # 3 ta 0.9 + 1 ta 2.6 = 5.3 (float bilan 5.300000000000001 chiqardi)
        r = self.run_attempt([0, 1, 2, 20])
        raw = r.content.decode()
        data = json.loads(raw)
        self.assertEqual(data['score'], 5.3)
        self.assertEqual(data['percentage'], 10.6)
        self.assertEqual(Decimal(str(data['score'])), Decimal('5.3'))  # float shovqini yo'q
        self.assertNotIn('5.30000', raw)
        self.assertEqual(TestAttempt.objects.get().score, Decimal('5.30'))

    def test_each_tier_value_is_exact_in_json(self):
        for idx, expected in ((0, 0.9), (10, 1.5), (20, 2.6)):
            TestAttempt.objects.all().delete()
            data = json.loads(self.run_attempt([idx]).content)
            self.assertEqual(data['score'], expected)
            self.assertEqual(repr(data['score']), repr(expected))

    def test_no_answers_is_zero(self):
        data = json.loads(self.run_attempt([]).content)
        self.assertEqual((data['score'], data['percentage'], data['max_score']), (0, 0, 50))

    def test_multiple_question_with_fraction(self):
        test = make_test(self.teacher, make_subject('Fan'), 'active', max_attempts=0)
        q = add_fraction_question(test, 1, Decimal('2.6'), qtype='multiple', correct=(0, 2))
        add_fraction_question(test, 2, Decimal('0.9'))
        self.c.post(f'/api/tests/{test.id}/start/')
        ids = correct_ids(q)
        self.c.post(
            f'/api/tests/{test.id}/save-answer/', {'question_id': q.id, 'selected_choices': ids}, format='json'
        )
        data = json.loads(self.c.post(f'/api/tests/{test.id}/submit/', {}, format='json').content)
        self.assertEqual((data['score'], data['max_score'], data['percentage']), (2.6, 3.5, 74.29))
        # qisman javob (faqat 1 ta to'g'ri variant) -> 0 ball
        TestAttempt.objects.all().delete()
        self.c.post(f'/api/tests/{test.id}/start/')
        self.c.post(
            f'/api/tests/{test.id}/save-answer/', {'question_id': q.id, 'selected_choices': ids[:1]}, format='json'
        )
        data = json.loads(self.c.post(f'/api/tests/{test.id}/submit/', {}, format='json').content)
        self.assertEqual(data['score'], 0)

    def test_result_endpoints_show_numbers(self):
        self.run_attempt([0, 1, 2, 20])
        attempt = TestAttempt.objects.get()
        # o'quvchining ro'yxati
        mine = json.loads(self.c.get('/api/results/my/').content)['results'][0]
        self.assertEqual((mine['score'], mine['max_score'], mine['percentage']), (5.3, 50, 10.6))
        self.assertIsInstance(mine['score'], (int, float))
        # teacher natijalari
        res = json.loads(self.tc.get(f'/api/results/test/{self.test.id}/').content)
        row = res['results'][0]
        self.assertEqual((row['score'], row['max_score']), (5.3, 50))
        self.assertEqual(row['student']['english_level'], 'B1')
        self.assertEqual(res['summary']['max_score'], 50)
        # leaderboard
        lb = json.loads(self.tc.get(f'/api/results/leaderboard/{self.test.id}/').content)
        self.assertEqual(lb['results'][0]['score'], 5.3)
        # urinish tafsiloti (staff: detailed): savol ballari
        detail = json.loads(self.tc.get(f'/api/results/attempt/{attempt.id}/').content)
        by_order = {q['text']: q for q in detail['questions']}
        self.assertEqual(by_order['Savol 1']['points'], 0.9)
        self.assertEqual(by_order['Savol 1']['points_earned'], 0.9)
        self.assertEqual(by_order['Savol 21']['points'], 2.6)
        self.assertEqual(by_order['Savol 5']['points_earned'], 0)
        # savollar statistikasi
        qs = json.loads(self.tc.get(f'/api/results/test/{self.test.id}/questions-stats/').content)
        first = next(q for q in qs['questions'] if q['text'] == 'Savol 1')
        self.assertEqual((first['points'], first['avg_points']), (0.9, 0.9))

    def test_stats_averages_work_with_fractions(self):
        self.run_attempt([0, 1, 2, 20])
        s2 = make_user('s2', 'student')
        self.run_attempt(range(30), client_for(s2))
        stats = json.loads(self.tc.get('/api/results/stats/').content)
        self.assertEqual(stats['attempts'], 2)
        self.assertEqual(stats['avg_percentage'], 55.3)  # (10.6 + 100) / 2

    def test_student_start_shows_fraction_points(self):
        r = self.c.post(f'/api/tests/{self.test.id}/start/')
        pts = sorted({q['points'] for q in json.loads(r.content)['questions']})
        self.assertEqual(pts, [0.9, 1.5, 2.6])

    def test_export_xlsx_has_numeric_cells(self):
        self.run_attempt([0, 1, 2, 20])
        r = self.tc.get(f'/api/results/test/{self.test.id}/export/?format=xlsx')
        ws = load_workbook(io.BytesIO(r.content)).active
        headers = [c.value for c in ws[2]]
        row = {h: c for h, c in zip(headers, ws[3], strict=True)}
        self.assertEqual(row['Ball'].value, 5.3)
        self.assertEqual(row['Maks. ball'].value, 50)
        self.assertEqual(row['Foiz (%)'].value, 10.6)
        self.assertIsInstance(row['Ball'].value, (int, float))
        self.assertEqual(row['Ball'].number_format, '0.0#')
        self.assertEqual(row['Til darajasi'].value, None)  # test til testi emas

    def test_export_pdf_builds(self):
        self.run_attempt([0, 1, 2, 20])
        r = self.tc.get(f'/api/results/test/{self.test.id}/export/?format=pdf')
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.content.startswith(b'%PDF'))

    def test_pdf_number_format(self):
        self.assertEqual(export.format_number(Decimal('50.00')), '50')
        self.assertEqual(export.format_number(Decimal('5.30')), '5.3')
        self.assertEqual(export.format_number(0.9), '0.9')
        self.assertEqual(export.format_number(10.6), '10.6')
        self.assertEqual(export.format_number(33.33), '33.33')

    def test_duplicate_keeps_fractions(self):
        self.test.status = Test.Status.DRAFT
        self.test.save()
        r = self.tc.post(f'/api/tests/{self.test.id}/duplicate/')
        self.assertEqual(r.status_code, 201, r.content)
        new = Test.objects.get(pk=r.data['id'])
        self.assertEqual(
            list(new.questions.order_by('order').values_list('points', flat=True)),
            [q.points for q in self.qs],
        )


class QuestionPointsApiTests(TestCase):
    def setUp(self):
        self.teacher = make_user('t1', 'teacher')
        self.tc = client_for(self.teacher)
        self.test = make_test(self.teacher, make_subject('Fan'))
        self.url = f'/api/tests/{self.test.id}/questions/'

    def payload(self, points):
        return {
            'question_type': 'single', 'text': 'Savol', 'points': points,
            'choices': [{'text': 'A', 'is_correct': True}, {'text': 'B', 'is_correct': False}],
        }

    def test_too_small_and_too_precise_points_rejected(self):
        for bad in (0.05, '0.05', 0, '0', -1, 100.01, 101, '0.955', 'abc', None):
            r = self.tc.post(self.url, self.payload(bad), format='json')
            self.assertEqual(r.status_code, 400, (bad, r.content))
            self.assertIn('points', r.json(), bad)
        self.assertFalse(Question.objects.filter(test=self.test).exists())

    def test_valid_fractions_created_and_returned_as_numbers(self):
        for value, expected in ((0.9, 0.9), ('1.5', 1.5), (2.6, 2.6), (0.1, 0.1), (100, 100), ('2.65', 2.65)):
            r = self.tc.post(self.url, self.payload(value), format='json')
            self.assertEqual(r.status_code, 201, (value, r.content))
            body = json.loads(r.content)
            self.assertEqual(body['points'], expected)
            self.assertIsInstance(body['points'], (int, float))  # satr EMAS
        self.assertEqual(Question.objects.filter(test=self.test).count(), 6)

    def test_default_points_is_one(self):
        payload = self.payload(1)
        del payload['points']
        r = self.tc.post(self.url, payload, format='json')
        self.assertEqual(json.loads(r.content)['points'], 1)

    def test_patch_points_fraction(self):
        q = Question.objects.create(test=self.test, text='x', points=1, order=1)
        Choice.objects.create(question=q, text='A', is_correct=True)
        Choice.objects.create(question=q, text='B')
        r = self.tc.patch(f'/api/questions/{q.id}/', {'points': 0.9}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        q.refresh_from_db()
        self.assertEqual(q.points, Decimal('0.90'))
        self.assertEqual(self.tc.patch(f'/api/questions/{q.id}/', {'points': 0.05}, format='json').status_code, 400)

    def test_export_import_roundtrip_with_fraction(self):
        self.tc.post(self.url, self.payload(0.9), format='json')
        r = self.tc.get(f'/api/questions/export/{self.test.id}/?format=xlsx')
        ws = load_workbook(io.BytesIO(r.content)).active
        header = [c.value for c in ws[1]]
        self.assertEqual(ws[2][header.index('points')].value, 0.9)
        other = make_test(self.teacher, make_subject('Fan2'))
        from django.core.files.uploadedfile import SimpleUploadedFile
        up = SimpleUploadedFile('q.xlsx', r.content)
        r2 = self.tc.post('/api/questions/import/', {'file': up, 'test_id': other.id}, format='multipart')
        self.assertEqual(r2.status_code, 201, r2.content)
        self.assertEqual(Question.objects.get(test=other).points, Decimal('0.90'))

    def test_docx_export_shows_trimmed_points(self):
        from docx import Document
        self.tc.post(self.url, self.payload(0.9), format='json')
        r = self.tc.get(f'/api/questions/export/{self.test.id}/?format=docx')
        text = '\n'.join(p.text for p in Document(io.BytesIO(r.content)).paragraphs)
        self.assertIn('(0.9 ball)', text)

    def test_model_validators_and_db_constraint(self):
        from django.core.exceptions import ValidationError
        from django.db import IntegrityError, transaction
        q = Question(test=self.test, text='x', points=Decimal('0.05'))
        with self.assertRaises(ValidationError):
            q.full_clean(exclude=['image'])
        with self.assertRaises(IntegrityError), transaction.atomic():
            Question.objects.create(test=self.test, text='y', points=Decimal('0.05'))
