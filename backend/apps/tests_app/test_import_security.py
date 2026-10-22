# ruff: noqa: E501
"""Excel import xavfsizligi (zip-bomb/DoS), ball validatsiyasi, noto'g'ri pk lar va DB cheklovlari uchun regressiya testlari."""
import io
import time
import zipfile
from decimal import Decimal
from unittest.mock import patch

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user
from apps.question_bank.models import QuestionBank

from . import utils
from .models import Question, Test
from .test_api import build_xlsx

XLSX_CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
HUGE = '9' * 30


def make_bomb(rows=1001, cols=16384):
    """Audit topgan fayl: rows x cols bo'sh `<c/>` — siqilganda ~100 KB, ochilganda ~65 MB (openpyxl 286 s ishlatgan)."""
    base = build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, 'easy']])
    src = zipfile.ZipFile(io.BytesIO(base.read()))
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zf:
        for item in src.infolist():
            data = src.read(item.filename)
            if item.filename == 'xl/worksheets/sheet1.xml':
                row_xml = '<c/>' * cols
                body = ''.join(f'<row r="{i}">{row_xml}</row>' for i in range(1, rows + 1))
                data = (
                    '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/'
                    f'spreadsheetml/2006/main"><sheetData>{body}</sheetData></worksheet>'
                ).encode()
            zf.writestr(item.filename, data)
    return SimpleUploadedFile('bomb.xlsx', out.getvalue(), content_type=XLSX_CT)


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.t1 = make_user('t1', 'teacher')
        self.admin = make_user('adm', 'admin')
        self.student = make_user('s1', 'student')
        self.subject = make_subject()
        self.test = make_test(self.t1, self.subject)
        self.c = client_for(self.t1)

    def imp(self, f, c=None, **extra):
        data = {'file': f, 'test_id': self.test.id}
        data.update(extra)
        return (c or self.c).post('/api/questions/import/', data, format='multipart')


class ZipBombTests(Base):
    def test_zip_bomb_rejected_quickly_with_400(self):
        bomb = make_bomb()
        self.assertLess(bomb.size, 1024 * 1024)  # yuklanadigan fayl kichik (5 MB limitdan ancha past)
        started = time.monotonic()
        r = self.imp(bomb)
        elapsed = time.monotonic() - started
        self.assertEqual(r.status_code, 400, r.data)
        self.assertEqual(r.data['code'], 'invalid_file')
        self.assertLess(elapsed, 2.0, f'zip-bomb {elapsed:.1f}s ishladi')
        self.assertFalse(Question.objects.filter(test=self.test).exists())

    def test_cell_count_limit_stops_decompression_without_trusting_headers(self):
        """E'lon qilingan o'lcham kichik bo'lsa ham (yolg'on sarlavha), haqiqiy dekompressiya katak limitida to'xtaydi."""
        f = build_xlsx([['single', f'q{i}', 'a', 'b', None, None, 'A', 1, 'easy'] for i in range(50)])
        with patch.object(utils, 'MAX_SHEET_CELLS', 20):
            r = self.imp(f)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['code'], 'invalid_file')

    def test_total_and_ratio_limits(self):
        for name, value in (('MAX_UNCOMPRESSED_TOTAL', 100), ('MAX_SHEET_XML_BYTES', 100), ('MAX_ZIP_ENTRIES', 2)):
            f = build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, 'easy']])
            with patch.object(utils, name, value):
                r = self.imp(f)
            self.assertEqual((name, r.status_code), (name, 400))

    def test_garbage_and_non_zip_rejected(self):
        r = self.imp(SimpleUploadedFile('x.xlsx', b'not a zip at all', content_type=XLSX_CT))
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_file'))

    def test_normal_file_still_imports(self):
        f = build_xlsx([
            ['single', '2+2?', '3', '4', '5', None, 'B', 1, 'easy'],
            ['multiple', 'Tublar', 2, 4, 7, 9, 'A, C', 3, 'hard'],
        ])
        r = self.imp(f)
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['created'], 2)

    def test_extra_columns_beyond_limit_are_ignored(self):
        header = ['type', 'text', 'option_a', 'option_b', 'option_c', 'option_d', 'correct', 'points', 'difficulty']
        header += [f'junk{i}' for i in range(60)]
        f = build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, 'easy'] + ['z'] * 60], header=header)
        self.assertEqual(self.imp(f).status_code, 201)

    def test_template_roundtrip_passes_safety_check(self):
        f = SimpleUploadedFile('t.xlsx', utils.build_template_xlsx(), content_type=XLSX_CT)
        self.assertEqual(self.imp(f).status_code, 201)


class ImportThrottleTests(Base):
    def test_import_is_throttled_per_user(self):
        def limit(rate):
            return patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'import': rate})

        with limit('2/min'):
            for _ in range(2):
                f = build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, 'easy']])
                self.assertEqual(self.imp(f).status_code, 201)
            r = self.imp(build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, 'easy']]))
            self.assertEqual(r.status_code, 429)
            self.assertEqual(r.data['code'], 'throttled')
            self.assertGreaterEqual(int(r['Retry-After']), 1)
            # boshqa foydalanuvchi ta'sirlanmaydi
            other = make_test(self.admin, self.subject)
            f = build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, 'easy']])
            r = self.imp(f, c=client_for(self.admin), test_id=other.id)
            self.assertEqual(r.status_code, 201)


class PointsValidationTests(Base):
    def row(self, points):
        return [['single', 'q', 'a', 'b', None, None, 'A', points, 'easy']]

    def test_invalid_points_are_row_errors_not_500(self):
        for bad in ('1e999', 'inf', '-inf', 'nan', '2.555', 2.555, '0.05', 0.05, '0,099', '0', 0, '101', 101, '-3', 'abc', '9' * 400, '1e5', '١٢'):
            r = self.imp(build_xlsx(self.row(bad)))
            self.assertEqual(r.status_code, 400, (bad, r.data))
            self.assertEqual(r.data['code'], 'import_errors', bad)
            self.assertEqual(r.data['errors'][0]['row'], 2)
            self.assertIn('Ball', r.data['errors'][0]['errors'][0])
        self.assertFalse(Question.objects.filter(test=self.test).exists())

    def test_valid_points(self):
        for good, expected in (('3', 3), (3, 3), ('2.0', 2), (100, 100), (1, 1), (None, 1), ('0.9', Decimal('0.9')), ('0,9', Decimal('0.9')), (2.6, Decimal('2.6')), ('0,1', Decimal('0.1')), ('1,25', Decimal('1.25'))):
            Question.objects.filter(test=self.test).delete()
            r = self.imp(build_xlsx(self.row(good)))
            self.assertEqual(r.status_code, 201, (good, r.data))
            self.assertEqual(Question.objects.get(test=self.test).points, expected)


class InvalidPkTests(TestCase):
    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.admin = make_user('adm', 'admin')
        self.student = make_user('s1', 'student')
        self.test = make_test(self.t1, status='active')
        add_question(self.test)

    def test_student_actions_with_bad_pk_are_404(self):
        c = client_for(self.student)
        for pk in ('abc', HUGE, '1e5', '-1'):
            for action in ('start', 'submit', 'save-answer', 'tab-switch'):
                r = c.post(f'/api/tests/{pk}/{action}/', {}, format='json')
                self.assertEqual(r.status_code, 404, (pk, action, r.status_code))

    def test_teacher_actions_with_bad_pk_are_404(self):
        c = client_for(self.t1)
        for pk in ('abc', HUGE):
            for action in ('activate', 'complete'):
                self.assertEqual(c.post(f'/api/tests/{pk}/{action}/').status_code, 404, (pk, action))
            self.assertEqual(c.get(f'/api/tests/{pk}/').status_code, 404)
            self.assertEqual(c.put(f'/api/tests/{pk}/', {}, format='json').status_code, 404)
            self.assertEqual(c.delete(f'/api/tests/{pk}/').status_code, 404)

    def test_other_viewsets_with_bad_pk_are_404(self):
        c = client_for(self.admin)
        for pk in ('abc', HUGE):
            for base in ('users', 'subjects', 'question-banks'):
                self.assertEqual(c.get(f'/api/{base}/{pk}/').status_code, 404, (base, pk))
            self.assertEqual(c.post(f'/api/users/{pk}/approve-teacher/').status_code, 404)

    def test_open_attempt_guard_against_non_numeric_pk(self):
        """Router regex'idan o'tib qolsa ham (masalan, view to'g'ridan-to'g'ri chaqirilsa) 500 emas, 404."""
        from django.http import Http404
        from rest_framework.test import APIRequestFactory

        from .views import TestViewSet

        view = TestViewSet()
        request = APIRequestFactory().post('/x')
        request.user = self.student
        for pk in ('abc', HUGE):
            with self.assertRaises(Http404):
                view._open_attempt(request, pk)

    def test_import_with_bad_ids(self):
        c = client_for(self.t1)
        for key in ('test_id', 'bank_id'):
            for bad in ('abc', HUGE, '1e3'):
                f = build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 1, 'easy']])
                r = c.post('/api/questions/import/', {'file': f, key: bad}, format='multipart')
                self.assertIn(r.status_code, (400, 404), (key, bad, r.status_code))


class DbConstraintTests(TestCase):
    def setUp(self):
        self.t1 = make_user('t1', 'teacher')
        self.subject = make_subject()
        self.test = make_test(self.t1, self.subject)
        self.bank = QuestionBank.objects.create(name='B', subject=self.subject, created_by=self.t1)

    def assert_integrity(self, **kw):
        with self.assertRaises(IntegrityError), transaction.atomic():
            Question.objects.create(text='x', **kw)

    def test_question_must_have_exactly_one_owner(self):
        self.assert_integrity()  # ikkalasi ham bo'sh
        self.assert_integrity(test=self.test, bank=self.bank)  # ikkalasi ham to'la
        Question.objects.create(text='x', test=self.test)
        Question.objects.create(text='y', bank=self.bank)

    def test_points_and_duration_must_be_positive(self):
        self.assert_integrity(test=self.test, points=0)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Test.objects.filter(pk=self.test.pk).update(duration_minutes=0)

    def test_existing_flows_respect_constraints(self):
        """add-to-test, import, API orqali savol yaratish — cheklovlarni buzmaydi."""
        c = client_for(self.t1)
        payload = {'question_type': 'single', 'text': 'Q', 'points': 1,
                   'choices': [{'text': 'a', 'is_correct': True}, {'text': 'b', 'is_correct': False}]}
        self.assertEqual(c.post(f'/api/tests/{self.test.id}/questions/', payload, format='json').status_code, 201)
        self.assertEqual(c.post(f'/api/question-banks/{self.bank.id}/questions/', payload, format='json').status_code, 201)
        target = make_test(self.t1, self.subject)
        r = c.post(f'/api/question-banks/{self.bank.id}/add-to-test/', {'test_id': target.id}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        f = build_xlsx([['single', 'q', 'a', 'b', None, None, 'A', 5, 'easy']])
        r = c.post('/api/questions/import/', {'file': f, 'bank_id': self.bank.id}, format='multipart')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertFalse(Question.objects.filter(test__isnull=True, bank__isnull=True).exists())
        # points=0 / duration=0 API da 400 (500 emas)
        bad = {**payload, 'points': 0}
        self.assertEqual(c.post(f'/api/tests/{self.test.id}/questions/', bad, format='json').status_code, 400)
        r = c.post('/api/tests/', {'title': 'T', 'subject': self.subject.id, 'duration_minutes': 0}, format='json')
        self.assertEqual(r.status_code, 400)
