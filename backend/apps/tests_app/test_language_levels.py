"""Til darajasi (Bosqich 13a): User.english_level/russian_level, Test.language/language_level, ko'rinish qoidasi,
filtrlar, bildirishnomalar, natijalar, eksport, bulk import."""
import io
import json

from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from openpyxl import Workbook, load_workbook

from apps.accounts.models import LANGUAGE_LEVELS
from apps.accounts.testing import (
    PASSWORD,
    User,
    add_question,
    client_for,
    correct_ids,
    make_subject,
    make_test,
    make_user,
)
from apps.classes import services as class_services
from apps.classes.models import ClassMembership, SchoolClass
from apps.notifications.models import Notification
from apps.results.models import TestAttempt

from .models import Test

NOT_FOUND_MSG = "Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz/til darajangiz uchun emas."


class Base(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('t1', 'teacher')
        self.en_b1 = make_user('enb1', 'student', english_level='B1')
        self.en_a1 = make_user('ena1', 'student', english_level='A1')
        self.ru_b1 = make_user('rub1', 'student', russian_level='B1')
        self.none = make_user('none', 'student')
        self.subject = make_subject('Til')

    def active(self, title, language='', level='', **kw):
        t = make_test(self.teacher, self.subject, 'active', title=title, language=language, language_level=level, **kw)
        add_question(t)
        return t

    def titles(self, user, qs=''):
        r = client_for(user).get('/api/tests/' + qs)
        self.assertEqual(r.status_code, 200, r.content)
        return {t['title'] for t in r.data['results']}


class LevelsConstantTests(TestCase):
    def test_levels_order(self):
        self.assertEqual(LANGUAGE_LEVELS, ('A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1'))


class UserLevelTests(Base):
    def test_model_clears_levels_for_non_student(self):
        t = make_user('tt', 'teacher', english_level='B1', russian_level='A1')
        self.assertEqual((t.english_level, t.russian_level), ('', ''))
        self.assertEqual((self.en_b1.english_level, self.en_b1.russian_level), ('B1', ''))
        self.en_b1.role = 'teacher'
        self.en_b1.save(update_fields=['role'])
        self.en_b1.refresh_from_db()
        self.assertEqual(self.en_b1.english_level, '')

    def test_profile_read_write_clear(self):
        c = client_for(self.none)
        r = c.patch('/api/auth/profile/', {'english_level': 'B1+', 'russian_level': 'C1'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.data['english_level'], r.data['russian_level']), ('B1+', 'C1'))
        self.assertEqual(c.get('/api/auth/profile/').data['english_level'], 'B1+')
        r = c.patch('/api/auth/profile/', {'english_level': ''}, format='json')
        self.assertEqual((r.data['english_level'], r.data['russian_level']), ('', 'C1'))

    def test_profile_invalid_level_is_field_error(self):
        for bad in ('D1', 'a1', 'B3', 'A1 ', 5, 'A0'):
            r = client_for(self.none).patch('/api/auth/profile/', {'english_level': bad}, format='json')
            self.assertEqual(r.status_code, 400, (bad, r.content))
            self.assertIn('english_level', r.json(), bad)
        r = client_for(self.none).patch('/api/auth/profile/', {'russian_level': 'X'}, format='json')
        self.assertIn('russian_level', r.json())

    def test_teacher_and_admin_cannot_set_level(self):
        for u in (self.teacher, self.admin):
            c = client_for(u)
            r = c.patch('/api/auth/profile/', {'english_level': 'A1'}, format='json')
            self.assertEqual(r.status_code, 400, r.content)
            self.assertIn('english_level', r.json())
            self.assertEqual(c.patch('/api/auth/profile/', {'english_level': ''}, format='json').status_code, 200)

    def test_register_with_levels(self):
        r = client_for().post('/api/auth/register/', {
            'username': 'newbie', 'password': PASSWORD, 'english_level': 'A2+', 'russian_level': 'B2',
        }, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.data['english_level'], r.data['russian_level']), ('A2+', 'B2'))
        u = User.objects.get(username='newbie')
        self.assertEqual((u.english_level, u.russian_level), ('A2+', 'B2'))
        bad = client_for().post('/api/auth/register/', {
            'username': 'newbie2', 'password': PASSWORD, 'english_level': 'Z9',
        }, format='json')
        self.assertEqual(bad.status_code, 400)
        self.assertIn('english_level', bad.json())

    def test_login_response_contains_levels(self):
        r = client_for().post('/api/auth/login/', {'username': 'enb1', 'password': PASSWORD}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.data['user']['english_level'], r.data['user']['russian_level']), ('B1', ''))

    def test_admin_update_and_create(self):
        c = client_for(self.admin)
        r = c.patch(f'/api/users/{self.none.id}/', {'english_level': 'C1', 'russian_level': 'A1+'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual((r.data['english_level'], r.data['russian_level']), ('C1', 'A1+'))
        r = c.patch(f'/api/users/{self.none.id}/', {'english_level': 'nope'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('english_level', r.json())
        # o'qituvchiga '' dan boshqa daraja -> 400
        r = c.patch(f'/api/users/{self.teacher.id}/', {'russian_level': 'B1'}, format='json')
        self.assertEqual(r.status_code, 400)
        # yaratish
        r = c.post('/api/users/', {'username': 'stud1', 'role': 'student', 'english_level': 'B2+'}, format='json')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(User.objects.get(username='stud1').english_level, 'B2+')
        r = c.post('/api/users/', {'username': 'teach1', 'role': 'teacher', 'english_level': 'B2'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('english_level', r.json())
        # rol o'zgarsa daraja tozalanadi
        r = c.patch(f'/api/users/{self.en_b1.id}/', {'role': 'teacher'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        self.en_b1.refresh_from_db()
        self.assertEqual(self.en_b1.english_level, '')


class TestLanguageFieldTests(Base):
    def post(self, **extra):
        body = {
            'title': 'T', 'subject': self.subject.id, 'duration_minutes': 10, 'max_attempts': 1, **extra,
        }
        return client_for(self.teacher).post('/api/tests/', body, format='json')

    def test_create_language_and_level(self):
        r = self.post(language='en', language_level='A1+')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.data['language'], r.data['language_level']), ('en', 'A1+'))
        r = self.post(language='ru')
        self.assertEqual((r.data['language'], r.data['language_level']), ('ru', ''))
        r = self.post()
        self.assertEqual((r.data['language'], r.data['language_level']), ('', ''))

    def test_level_requires_language(self):
        r = self.post(language_level='B1')
        self.assertEqual(r.status_code, 400)
        self.assertIn('language_level', r.json())
        r = self.post(language='', language_level='B1')
        self.assertEqual(r.status_code, 400)

    def test_invalid_values(self):
        self.assertEqual(self.post(language='fr').status_code, 400)
        r = self.post(language='en', language_level='D9')
        self.assertEqual(r.status_code, 400)
        self.assertIn('language_level', r.json())

    def test_update_draft_and_active_but_not_completed(self):
        c = client_for(self.teacher)
        t = make_test(self.teacher, self.subject, 'draft')
        add_question(t)
        r = c.patch(f'/api/tests/{t.id}/', {'language': 'en', 'language_level': 'B2'}, format='json')
        self.assertEqual(r.status_code, 200)
        t.refresh_from_db()
        self.assertEqual((t.language, t.language_level), ('en', 'B2'))
        # darajani olib tashlash / tilni olib tashlab daraja qoldirish
        r = c.patch(f'/api/tests/{t.id}/', {'language': ''}, format='json')
        self.assertEqual(r.status_code, 400, r.content)  # daraja hali bor
        r = c.patch(f'/api/tests/{t.id}/', {'language': '', 'language_level': ''}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        # active
        c.patch(f'/api/tests/{t.id}/', {'language': 'ru', 'language_level': 'A2'}, format='json')
        self.assertEqual(c.post(f'/api/tests/{t.id}/activate/').status_code, 200)
        r = c.patch(f'/api/tests/{t.id}/', {'language_level': 'B1'}, format='json')
        self.assertEqual(r.status_code, 200, r.content)
        # completed
        self.assertEqual(c.post(f'/api/tests/{t.id}/complete/').status_code, 200)
        r = c.patch(f'/api/tests/{t.id}/', {'language_level': 'C1'}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_duplicate_copies_language(self):
        t = self.active('Orig', 'en', 'B1')
        Test.objects.filter(pk=t.pk).update(status='draft')
        r = client_for(self.teacher).post(f'/api/tests/{t.id}/duplicate/')
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual((r.data['language'], r.data['language_level']), ('en', 'B1'))

    def test_list_filters(self):
        self.active('EN-B1', 'en', 'B1')
        self.active('EN-A1', 'en', 'A1')
        self.active('RU-B1', 'ru', 'B1')
        self.active('Plain')
        self.assertEqual(self.titles(self.teacher, '?language=en'), {'EN-B1', 'EN-A1'})
        self.assertEqual(self.titles(self.teacher, '?language=ru'), {'RU-B1'})
        self.assertEqual(self.titles(self.teacher, '?language_level=B1'), {'EN-B1', 'RU-B1'})
        self.assertEqual(self.titles(self.teacher, '?language=en&language_level=B1'), {'EN-B1'})
        self.assertEqual(self.titles(self.teacher, '?language='), {'EN-B1', 'EN-A1', 'RU-B1', 'Plain'})

    def test_invalid_filters(self):
        r = client_for(self.teacher).get('/api/tests/?language=de')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_language'))
        r = client_for(self.teacher).get('/api/tests/?language_level=D1')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_language_level'))
        r = client_for(self.en_b1).get('/api/tests/?language_level=b1')
        self.assertEqual((r.status_code, r.data['code']), (400, 'invalid_language_level'))


class VisibilityTests(Base):
    def setUp(self):
        super().setUp()
        self.en_test = self.active('EN-B1', 'en', 'B1')
        self.ru_test = self.active('RU-B1', 'ru', 'B1')
        self.plain = self.active('Plain')
        self.free_en = self.active('EN-any', 'en', '')  # til bor, daraja yo'q -> hammaga

    def test_list(self):
        self.assertEqual(self.titles(self.en_b1), {'EN-B1', 'Plain', 'EN-any'})
        self.assertEqual(self.titles(self.ru_b1), {'RU-B1', 'Plain', 'EN-any'})
        self.assertEqual(self.titles(self.en_a1), {'Plain', 'EN-any'})
        self.assertEqual(self.titles(self.none), {'Plain', 'EN-any'})  # daraja yo'q -> darajali testlar yo'q
        self.assertEqual(self.titles(self.teacher), {'EN-B1', 'RU-B1', 'Plain', 'EN-any'})

    def test_level_must_be_equal_not_higher(self):
        higher = make_user('hi', 'student', english_level='C1')
        self.assertNotIn('EN-B1', self.titles(higher))
        self.assertIn('EN-B1', self.titles(make_user('plus', 'student', english_level='B1')))
        self.assertNotIn('EN-B1', self.titles(make_user('plus2', 'student', english_level='B1+')))

    def test_language_field_of_other_language_does_not_count(self):
        both = make_user('both', 'student', english_level='A1', russian_level='B1')
        self.assertEqual(self.titles(both), {'RU-B1', 'Plain', 'EN-any'})

    def test_filter_applies_on_top_of_visibility(self):
        self.assertEqual(self.titles(self.en_a1, '?language=en'), {'EN-any'})

    def test_retrieve_by_code_and_start(self):
        for user, ok in ((self.en_b1, True), (self.en_a1, False), (self.none, False), (self.ru_b1, False)):
            c = client_for(user)
            self.assertEqual(c.get(f'/api/tests/{self.en_test.id}/').status_code, 200 if ok else 404, user.username)
            r = c.get(f'/api/tests/by-code/{self.en_test.test_code}/')
            self.assertEqual(r.status_code, 200 if ok else 404, user.username)
            if not ok:
                self.assertEqual(r.data['detail'], NOT_FOUND_MSG)
                self.assertEqual(c.post(f'/api/tests/{self.en_test.id}/start/').status_code, 404)
            else:
                self.assertEqual(c.post(f'/api/tests/{self.en_test.id}/start/').status_code, 201)
        # mavjud bo'lmagan kod bilan bir xil javob
        r = client_for(self.en_a1).get('/api/tests/by-code/BM-NOPE00/')
        self.assertEqual(r.data['detail'], NOT_FOUND_MSG)

    def test_student_sees_language_fields(self):
        r = client_for(self.en_b1).get(f'/api/tests/{self.en_test.id}/')
        self.assertEqual((r.data['language'], r.data['language_level']), ('en', 'B1'))

    def test_open_attempt_continues_after_level_change(self):
        c = client_for(self.en_b1)
        self.assertEqual(c.post(f'/api/tests/{self.en_test.id}/start/').status_code, 201)
        User.objects.filter(pk=self.en_b1.pk).update(english_level='A1')
        r = c.post(f'/api/tests/{self.en_test.id}/start/')
        self.assertEqual(r.status_code, 200, r.content)
        self.assertTrue(r.data['attempt']['resumed'])
        # javob saqlash va topshirish ham ishlaydi; yangi urinish esa yo'q
        q = self.en_test.questions.first()
        self.assertEqual(c.post(
            f'/api/tests/{self.en_test.id}/save-answer/',
            {'question_id': q.id, 'selected_choices': correct_ids(q)}, format='json',
        ).status_code, 200)
        self.assertEqual(c.post(f'/api/tests/{self.en_test.id}/submit/', {}, format='json').status_code, 200)

    def test_listing_query_count_is_constant(self):
        for i in range(5):
            self.active(f'EXTRA{i}', 'en', 'B1')
        c = client_for(self.en_b1)
        with CaptureQueriesContext(connection) as small:
            c.get('/api/tests/')
        for i in range(10):
            self.active(f'MORE{i}', 'en', 'B1')
        with CaptureQueriesContext(connection) as big:
            c.get('/api/tests/')
        self.assertEqual(len(small), len(big))


class NotificationTests(Base):
    def setUp(self):
        super().setUp()
        self.klass = SchoolClass.objects.create(name='9-A', owner=self.teacher)
        for u in (self.en_b1, self.en_a1, self.ru_b1, self.none):
            ClassMembership.objects.create(school_class=self.klass, student=u)
        Notification.objects.all().delete()

    def recipients(self, test):
        return set(
            Notification.objects.filter(kind=Notification.Kind.TEST_ASSIGNED, link=f'/student/tests/{test.id}')
            .values_list('user__username', flat=True)
        )

    def test_assign_notifies_only_matching_level(self):
        t = make_test(self.teacher, self.subject, 'active', language='en', language_level='B1', access='classes')
        add_question(t)
        t.assigned_classes.add(self.klass)
        class_services.notify_test_assigned(t, [self.klass])
        self.assertEqual(self.recipients(t), {'enb1'})

    def test_non_language_test_notifies_everyone(self):
        t = make_test(self.teacher, self.subject, 'active', access='classes')
        add_question(t)
        class_services.notify_test_assigned(t, [self.klass])
        self.assertEqual(self.recipients(t), {'enb1', 'ena1', 'rub1', 'none'})

    def test_joining_class_notifies_by_level(self):
        t = make_test(self.teacher, self.subject, 'active', language='ru', language_level='B1', access='classes')
        add_question(t)
        t.assigned_classes.add(self.klass)
        Notification.objects.all().delete()
        newcomers = [make_user('n_ru', 'student', russian_level='B1'), make_user('n_en', 'student', english_level='B1')]
        class_services.add_students(self.klass, usernames=[u.username for u in newcomers])
        self.assertEqual(self.recipients(t), {'n_ru'})


class ResultsTests(Base):
    def test_staff_sees_levels_and_export_column(self):
        t = self.active('EN-B1', 'en', 'B1')
        c = client_for(self.en_b1)
        c.post(f'/api/tests/{t.id}/start/')
        c.post(f'/api/tests/{t.id}/submit/', {}, format='json')
        attempt = TestAttempt.objects.get()
        tc = client_for(self.teacher)
        res = json.loads(tc.get(f'/api/results/test/{t.id}/').content)
        self.assertEqual(res['results'][0]['student']['english_level'], 'B1')
        self.assertEqual(res['results'][0]['student']['russian_level'], '')
        detail = json.loads(tc.get(f'/api/results/attempt/{attempt.id}/').content)
        self.assertEqual(detail['student']['english_level'], 'B1')
        ws = load_workbook(io.BytesIO(tc.get(f'/api/results/test/{t.id}/export/?format=xlsx').content)).active
        headers = [x.value for x in ws[2]]
        self.assertEqual(ws[3][headers.index('Til darajasi')].value, 'B1')

    def test_export_uses_level_of_test_language(self):
        both = make_user('both', 'student', english_level='A1', russian_level='C1')
        t = self.active('RU', 'ru', '')
        c = client_for(both)
        c.post(f'/api/tests/{t.id}/start/')
        c.post(f'/api/tests/{t.id}/submit/', {}, format='json')
        ws = load_workbook(io.BytesIO(
            client_for(self.teacher).get(f'/api/results/test/{t.id}/export/?format=xlsx').content
        )).active
        headers = [x.value for x in ws[2]]
        self.assertEqual(ws[3][headers.index('Til darajasi')].value, 'C1')

    def test_results_query_count_has_no_n_plus_one(self):
        t = self.active('EN', 'en', '')
        for i in range(3):
            u = make_user(f'st{i}', 'student', english_level='B1')
            c = client_for(u)
            c.post(f'/api/tests/{t.id}/start/')
            c.post(f'/api/tests/{t.id}/submit/', {}, format='json')
        tc = client_for(self.teacher)
        with CaptureQueriesContext(connection) as few:
            tc.get(f'/api/results/test/{t.id}/')
        for i in range(3, 9):
            u = make_user(f'st{i}', 'student', english_level='B1')
            c = client_for(u)
            c.post(f'/api/tests/{t.id}/start/')
            c.post(f'/api/tests/{t.id}/submit/', {}, format='json')
        with CaptureQueriesContext(connection) as many:
            tc.get(f'/api/results/test/{t.id}/')
        self.assertEqual(len(few), len(many))


class BulkImportTests(Base):
    def upload(self, rows):
        wb = Workbook()
        ws = wb.active
        for r in rows:
            ws.append(r)
        buf = io.BytesIO()
        wb.save(buf)
        f = SimpleUploadedFile('s.xlsx', buf.getvalue(), content_type='application/octet-stream')
        return client_for(self.admin).post('/api/users/bulk-students/', {'file': f}, format='multipart')

    def test_levels_column(self):
        r = self.upload([
            ['full_name', 'username', 'english_level', 'russian_level'],
            ['Karimov Azizbek', '', 'b1+', ''],
            ['Valiyeva Dilnoza', '', '', 'C1'],
            ['Soliyev Anvar', '', '', ''],
        ])
        self.assertEqual(r.status_code, 201, r.content)
        a = User.objects.get(first_name='Azizbek')
        d = User.objects.get(first_name='Dilnoza')
        s = User.objects.get(first_name='Anvar')
        self.assertEqual((a.english_level, a.russian_level), ('B1+', ''))
        self.assertEqual((d.english_level, d.russian_level), ('', 'C1'))
        self.assertEqual((s.english_level, s.russian_level), ('', ''))

    def test_invalid_level_is_row_error(self):
        r = self.upload([
            ['full_name', 'english_level'],
            ['Karimov Azizbek', 'B1'],
            ['Valiyeva Dilnoza', 'Z9'],
        ])
        self.assertEqual(r.status_code, 400, r.content)
        errors = r.json()['errors']
        self.assertEqual(errors[0]['row'], 3)
        self.assertIn('english_level', errors[0]['errors'][0])
        self.assertFalse(User.objects.filter(first_name='Azizbek').exists())  # atomik

    def test_template_has_level_columns(self):
        r = client_for(self.admin).get('/api/users/bulk-students/template/')
        ws = load_workbook(io.BytesIO(r.content)).active
        self.assertEqual([c.value for c in ws[1]], ['full_name', 'username', 'grade', 'english_level', 'russian_level'])
