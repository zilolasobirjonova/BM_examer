"""Bosqich 14a: sertifikat PDF, tekshiruv kodi, ommaviy tekshiruv, certificate_available, throttle."""
from datetime import timedelta
from decimal import Decimal
from types import SimpleNamespace
from unittest import mock

from django.core.cache import cache
from django.test import SimpleTestCase, TestCase
from django.utils import timezone
from rest_framework.throttling import ScopedRateThrottle

from apps.accounts.testing import add_question, client_for, make_subject, make_test, make_user

from . import certificate
from .models import TestAttempt

UZ_LATIN = 'Oʻtkir Gʻaniyev O‘tkir G’aniyev'
CYRILLIC = 'Ғуломов Шахзод Қодиров Ўрозов Ҳамидов Ёдгор Эшматов'


def make_attempt(student, test, percentage=50.0, score='5.00', finished=True, number=1):
    return TestAttempt.objects.create(
        test=test, student=student, attempt_number=number, score=Decimal(score), percentage=percentage,
        is_completed=finished, finished_at=timezone.now() if finished else None, total_questions=1,
    )


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('t1', 'teacher')
        self.other_teacher = make_user('t2', 'teacher')
        self.student = make_user('s1', 'student', first_name='Ali', last_name='Valiyev', email='ali@secret.example')
        self.other = make_user('s2', 'student')
        self.test = make_test(self.teacher, make_subject('Matematika'), 'active', title='Algebra — 1-chorak')
        add_question(self.test, 'single', correct=(0,), points=10)
        self.attempt = make_attempt(self.student, self.test, 87.5, '8.75')

    def url(self, attempt=None):
        return f'/api/results/attempt/{(attempt or self.attempt).id}/certificate/'

    def get_pdf(self, user=None, attempt=None):
        return client_for(user or self.student).get(self.url(attempt))

    def tearDown(self):
        cache.clear()


class CodeTests(SimpleTestCase):
    def test_format_and_alphabet(self):
        banned = set('0O1IL')
        for _ in range(300):
            code = certificate.generate_code()
            self.assertEqual(len(code), 10)
            self.assertTrue(set(code) <= set(certificate.CODE_ALPHABET))
            self.assertFalse(set(code) & banned)
            self.assertEqual(certificate.normalize_code(code), code)

    def test_normalize(self):
        self.assertEqual(certificate.normalize_code(' abcde-fghjk '), 'ABCDEFGHJK')
        self.assertEqual(certificate.normalize_code('abcde fghjk'), 'ABCDEFGHJK')
        self.assertIsNone(certificate.normalize_code('ABCDE'))  # qisqa
        self.assertIsNone(certificate.normalize_code('0BCDEFGHJK'))  # taqiqlangan belgi
        self.assertIsNone(certificate.normalize_code(''))


class DegreeTests(SimpleTestCase):
    def test_boundaries(self):
        cases = [
            (100, 'I daraja diplomi'), (90, 'I daraja diplomi'), (89.99, 'II daraja diplomi'),
            (75, 'II daraja diplomi'), (74.99, 'III daraja diplomi'), (60, 'III daraja diplomi'),
            (59.99, 'Ishtirokchi sertifikati'), (0, 'Ishtirokchi sertifikati'),
            (Decimal('90.00'), 'I daraja diplomi'), (Decimal('89.995'), 'II daraja diplomi'),
        ]
        for pct, label in cases:
            self.assertEqual(certificate.degree_for(pct)[0], label, pct)

    def test_diploma_flag(self):
        self.assertTrue(certificate.degree_for(60)[1])
        self.assertFalse(certificate.degree_for(59.99)[1])


class FontTests(SimpleTestCase):
    def test_bundled_font_has_uzbek_latin_and_cyrillic(self):
        regular, bold = certificate._register_fonts()
        self.assertEqual((regular, bold), ('CertFont', 'CertFontBold'))
        serif, serif_bold = certificate._serif_fonts()
        self.assertEqual((serif, serif_bold), ('CertSerif', 'CertSerifBold'))
        for font in (regular, bold, serif, serif_bold):
            self.assertEqual(
                certificate.font_missing_glyphs(UZ_LATIN + CYRILLIC + ' 0123456789%/—…', font), set(), font
            )

    def test_safe_keeps_cyrillic_and_replaces_missing(self):
        regular, _ = certificate._register_fonts()
        self.assertEqual(certificate._safe(CYRILLIC, regular), CYRILLIC)
        self.assertEqual(certificate._safe(CYRILLIC, certificate._serif_fonts()[1]), CYRILLIC)
        self.assertEqual(certificate._safe('ab', regular), 'a?b')  # private use: shriftda yo'q

    def test_fit_lines(self):
        regular, bold = certificate._register_fonts()
        lines, size = certificate.fit_lines('Ali', bold, 38, 22, 500, 2)
        self.assertEqual((lines, size), (['Ali'], 38))
        long = 'Abdurahmonovich-Qodirxonovich ' * 12
        lines, size = certificate.fit_lines(long.strip(), bold, 38, 22, 500, 2)
        self.assertLessEqual(len(lines), 2)
        self.assertTrue(lines[-1].endswith('…'))
        from reportlab.pdfbase.pdfmetrics import stringWidth

        for ln in lines:
            self.assertLessEqual(stringWidth(ln, bold, size), 500 + 0.01)
        # bo'shliqsiz juda uzun so'z
        lines, size = certificate.fit_lines('Ш' * 200, bold, 38, 22, 500, 2)
        self.assertLessEqual(len(lines), 2)


class PdfTests(Base):
    def test_pdf_response(self):
        r = self.get_pdf()
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r['Content-Type'], 'application/pdf')
        body = b''.join(r.streaming_content) if r.streaming else r.content
        self.assertTrue(body.startswith(b'%PDF'))
        self.assertGreater(len(body), 5000)
        self.attempt.refresh_from_db()
        code = self.attempt.certificate_code
        self.assertTrue(certificate.normalize_code(code))
        self.assertEqual(r['Content-Disposition'], f'attachment; filename="sertifikat-{code}.pdf"')

    def test_code_issued_once_and_stable(self):
        self.get_pdf()
        self.attempt.refresh_from_db()
        first = self.attempt.certificate_code
        self.get_pdf()
        self.attempt.refresh_from_db()
        self.assertEqual(self.attempt.certificate_code, first)

    def test_codes_unique_across_attempts(self):
        other_attempt = make_attempt(self.other, self.test, 70, '7.00')
        self.get_pdf()
        self.get_pdf(self.other, other_attempt)
        codes = set(TestAttempt.objects.values_list('certificate_code', flat=True))
        self.assertEqual(len(codes), 2)
        self.assertNotIn(None, codes)

    def test_code_collision_retries(self):
        TestAttempt.objects.filter(pk=self.attempt.pk).update(certificate_code='AAAAAAAAAA')
        other_attempt = make_attempt(self.other, self.test, 70, '7.00')
        with mock.patch.object(certificate, 'generate_code', side_effect=['AAAAAAAAAA', 'BBBBBBBBBB']):
            code = certificate.ensure_certificate_code(other_attempt)
        self.assertEqual(code, 'BBBBBBBBBB')

    def test_unicode_and_long_names_render(self):
        for first, last, title in (
            ('Oʻtkir', 'Gʻaniyev', 'Matematika — 1-chorak'),
            ('Шахзод', 'Ғуломов', 'Русский язык: диктант'),
            ('Абдурахмонович ' * 6, 'Қодирхонов ' * 6, 'Juda uzun test nomi ' * 15),
        ):
            st = make_user(f'u{abs(hash(first)) % 10**6}', 'student', first_name=first[:150], last_name=last[:150])
            test = make_test(self.teacher, make_subject('Fan'), 'active', title=title[:200])
            add_question(test, 'single', correct=(0,), points=2)
            att = make_attempt(st, test, 95, '1.90')
            r = self.get_pdf(st, att)
            self.assertEqual(r.status_code, 200, (first, title))
            self.assertTrue(r.content.startswith(b'%PDF'))

    def test_pdf_contains_embedded_cyrillic_font_and_text_stream(self):
        """Kirill ismli PDF generatsiya qilinadi va shrift (DejaVu) joylashtiriladi (Helvetica'ga tushmaydi)."""
        st = make_user('kir', 'student', first_name='Шахзод', last_name='Ғуломов')
        att = make_attempt(st, self.test, 92, '9.20')
        r = self.get_pdf(st, att)
        self.assertEqual(r.status_code, 200)
        self.assertIn(b'DejaVuSerif', r.content)  # sarlavha/ism serif; matn DejaVu Sans

    def test_result_text_not_split_across_lines(self):
        """Natija ("X / Y ball (P%)") bo'shliqlari qattiq (NBSP) - qator o'ralganda "20 /" va "50 ball" ajralmaydi."""
        certificate.ensure_certificate_code(self.attempt)
        with mock.patch.object(certificate, 'fit_lines', wraps=certificate.fit_lines) as spy:
            certificate.build_certificate_pdf(self.attempt)
        bodies = [c.args[0] for c in spy.call_args_list if 'fani bo' in c.args[0]]
        self.assertEqual(len(bodies), 1)
        self.assertRegex(bodies[0], r'\S+ / \S+ ball \(\S+%\)')

    def test_diploma_vs_participant_title(self):
        st = make_user('low', 'student')
        att = make_attempt(st, self.test, 59.99, '5.99')
        with mock.patch.object(certificate, 'degree_for', wraps=certificate.degree_for) as spy:
            self.assertEqual(self.get_pdf(st, att).status_code, 200)
        self.assertEqual(spy.call_args[0][0], 59.99)


class PermissionTests(Base):
    def test_matrix(self):
        self.assertEqual(self.get_pdf(self.student).status_code, 200)
        self.assertEqual(self.get_pdf(self.teacher).status_code, 200)
        self.assertEqual(self.get_pdf(self.admin).status_code, 200)
        self.assertEqual(self.get_pdf(self.other).status_code, 404)
        self.assertEqual(self.get_pdf(self.other_teacher).status_code, 404)
        self.assertEqual(client_for().get(self.url()).status_code, 401)
        self.assertEqual(client_for(self.student).get('/api/results/attempt/999999/certificate/').status_code, 404)

    def test_unfinished_attempt_409(self):
        att = make_attempt(self.other, self.test, 0, '0', finished=False)
        for user in (self.other, self.teacher, self.admin):
            r = self.get_pdf(user, att)
            self.assertEqual(r.status_code, 409)
            self.assertEqual(r.json()['code'], 'attempt_not_finished')
        att.refresh_from_db()
        self.assertIsNone(att.certificate_code)

    def test_expired_open_attempt_is_finalized_then_ok(self):
        att = make_attempt(self.other, self.test, 0, '0', finished=False)
        TestAttempt.objects.filter(pk=att.pk).update(started_at=timezone.now() - timedelta(hours=5))
        self.assertEqual(self.get_pdf(self.other, att).status_code, 200)

    def test_score_hidden_for_student_403(self):
        with mock.patch.object(certificate, 'score_visible_to_student', return_value=False):
            r = self.get_pdf(self.student)
            self.assertEqual(r.status_code, 403)
            self.assertEqual(r.json()['code'], 'certificate_unavailable')
            self.assertEqual(r.json()['detail'], 'Natijalar hali ochilmagan.')
            self.assertEqual(self.get_pdf(self.teacher).status_code, 200)  # o'qituvchi/admin uchun to'sqinlik yo'q

    def test_show_results_levels_never_hide_score(self):
        """Mavjud qoida: score_only ham ballni beradi, rejim faqat javoblarni yashiradi -> PDF mumkin."""
        for level in ('score_only', 'correct_answers', 'detailed'):
            self.test.show_results = level
            self.test.save()
            self.assertEqual(self.get_pdf().status_code, 200, level)


class VerifyTests(Base):
    def setUp(self):
        super().setUp()
        self.get_pdf()
        self.attempt.refresh_from_db()
        self.code = self.attempt.certificate_code
        self.anon = client_for()

    def verify(self, code):
        return self.anon.get(f'/api/certificates/verify/{code}/')

    def test_valid_anonymous(self):
        r = self.verify(self.code)
        self.assertEqual(r.status_code, 200)
        d = r.json()
        self.assertTrue(d['valid'])
        self.assertEqual(d['student_name'], 'Ali Valiyev')
        self.assertEqual(d['test_title'], 'Algebra — 1-chorak')
        self.assertEqual(d['subject'], 'Matematika')
        self.assertEqual(d['score'], 8.75)
        self.assertEqual(d['max_score'], 10)
        self.assertEqual(d['percentage'], 87.5)
        self.assertIsInstance(d['score'], (int, float))
        self.assertEqual(d['degree'], 'II daraja diplomi')
        self.assertTrue(d['issued_at'].startswith(str(timezone.localtime(self.attempt.finished_at).year)))

    def test_case_space_dash_insensitive(self):
        low = self.code.lower()
        for variant in (low, f'{low[:5]}-{low[5:]}', f'{self.code[:5]}%20{self.code[5:]}', f' {self.code} '):
            self.assertEqual(self.verify(variant).status_code, 200, variant)

    def test_not_found(self):
        for code in ('ZZZZZZZZZZ', 'abc', 'x' * 40, '0000000000'):
            r = self.verify(code)
            self.assertEqual(r.status_code, 404, code)
            self.assertEqual(
                r.json(), {'valid': False, 'detail': 'Bunday sertifikat topilmadi.', 'code': 'certificate_not_found'}
            )

    def test_unfinished_attempt_not_found(self):
        att = make_attempt(self.other, self.test, 0, '0', finished=False)
        TestAttempt.objects.filter(pk=att.pk).update(certificate_code='QQQQQQQQQQ')
        self.assertEqual(self.verify('QQQQQQQQQQ').status_code, 404)

    def test_privacy_no_login_email_class_id(self):
        text = self.verify(self.code).content.decode()
        for secret in ('s1', 'ali@secret.example', '"id"', 'username', 'email', 'class', 'student_id'):
            self.assertNotIn(secret, text.replace('"student_name"', ''), secret)
        self.assertEqual(
            set(self.verify(self.code).json()),
            {'valid', 'type', 'student_name', 'test_title', 'subject', 'score', 'max_score', 'percentage',
             'degree', 'issued_at'},
        )

    def test_works_with_bad_token(self):
        r = self.anon.get(f'/api/certificates/verify/{self.code}/', HTTP_AUTHORIZATION='Bearer garbage')
        self.assertEqual(r.status_code, 200)

    def test_hidden_score_returns_null_fields(self):
        with mock.patch.object(certificate, 'score_visible_to_student', return_value=False):
            d = self.verify(self.code).json()
        self.assertTrue(d['valid'])
        for key in ('score', 'max_score', 'percentage', 'degree'):
            self.assertIsNone(d[key])
        self.assertEqual(d['student_name'], 'Ali Valiyev')


class ThrottleTests(Base):
    def test_certificate_scope(self):
        with mock.patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'certificate': '2/min'}):
            codes = [self.get_pdf().status_code for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])

    def test_verify_scope(self):
        self.get_pdf()
        self.attempt.refresh_from_db()
        anon = client_for()
        with mock.patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'certificate_verify': '2/min'}):
            url = f'/api/certificates/verify/{self.attempt.certificate_code}/'
            codes = [anon.get(url).status_code for _ in range(3)]
        self.assertEqual(codes, [200, 200, 429])

    def test_scopes_configured(self):
        from django.conf import settings

        rates = settings.REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']
        self.assertIn('certificate', rates)
        self.assertIn('certificate_verify', rates)


class AvailabilityTests(Base):
    def test_in_results_endpoints(self):
        c = client_for(self.student)
        mine = c.get('/api/results/my/').json()
        items = mine['results'] if isinstance(mine, dict) else mine
        self.assertTrue(items[0]['certificate_available'])
        self.assertTrue(c.get(f'/api/results/attempt/{self.attempt.id}/').json()['certificate_available'])

    def test_in_submit_response(self):
        test = make_test(self.teacher, make_subject('Fizika'), 'active', max_attempts=1)
        add_question(test, 'single', correct=(0,), points=1)
        c = client_for(self.other)
        self.assertEqual(c.post(f'/api/tests/{test.id}/start/').status_code, 201)
        r = c.post(f'/api/tests/{test.id}/submit/', {}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertIs(r.json()['certificate_available'], True)

    def test_false_when_score_hidden(self):
        with mock.patch.object(certificate, 'score_visible_to_student', return_value=False):
            c = client_for(self.student)
            self.assertFalse(c.get(f'/api/results/attempt/{self.attempt.id}/').json()['certificate_available'])
            mine = c.get('/api/results/my/').json()
            items = mine['results'] if isinstance(mine, dict) else mine
            self.assertFalse(items[0]['certificate_available'])

    def test_helper_false_when_unfinished(self):
        att = SimpleNamespace(is_completed=False)
        self.assertFalse(certificate.certificate_available(att))


class SettingsTests(SimpleTestCase):
    def test_settings_site_url_default(self):
        from django.conf import settings

        self.assertTrue(settings.SITE_URL.startswith('http'))
        self.assertFalse(settings.SITE_URL.endswith('/'))
        self.assertEqual(certificate.verify_url('ABC'), f'{settings.SITE_URL}/verify/ABC')
