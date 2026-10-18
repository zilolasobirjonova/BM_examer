# ruff: noqa: E501
"""Audit tuzatishlari: unikallik, foydalanuvchi o'chirish qoidalari, o'qituvchi so'rovi, o'zbekcha xatolar,
NUM_PROXIES, avatar yuklash."""
import io
import os
import tempfile
from pathlib import Path

from django.conf import settings
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.test import SimpleTestCase, TestCase
from PIL import Image
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from apps.question_bank.models import QuestionBank
from apps.results.models import TestAttempt
from apps.subjects.models import Subject

from .exceptions import translate_message
from .testing import PASSWORD, User, add_question, client_for, make_subject, make_test, make_user


def register(c, **over):
    data = {'username': 'ali', 'password': PASSWORD, 'email': 'ali@x.uz'}
    data.update(over)
    return c.post('/api/auth/register/', data, format='json')


class UniqueIdentityTests(TestCase):
    def setUp(self):
        self.c = APIClient()

    def test_username_case_insensitive_on_register(self):
        self.assertEqual(register(self.c).status_code, 201)
        r = register(self.c, username='Ali', email='other@x.uz')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['username'][0], 'Bu username band. Boshqasini tanlang.')
        self.assertEqual(User.objects.count(), 1)

    def test_parallel_register_db_conflict_is_400_not_500(self):
        """Serializer tekshiruvidan o'tib DB constraint'da to'qnashgan (poyga) holat 500 bermasligi kerak."""
        from unittest.mock import patch

        from .serializers import RegisterSerializer

        with patch.object(RegisterSerializer, 'create', side_effect=IntegrityError('UNIQUE constraint failed')):
            r = register(self.c, username='poyga')
        self.assertEqual(r.status_code, 400)
        self.assertIn('username', r.data)

    def test_exact_duplicate_username_is_uzbek_field_error(self):
        register(self.c)
        r = register(self.c, email='other@x.uz')
        self.assertEqual(r.status_code, 400)
        self.assertIn('username', r.data)
        self.assertNotIn('already exists', str(r.data))

    def test_email_duplicate_case_insensitive(self):
        register(self.c)
        r = register(self.c, username='vali', email='ALI@X.UZ')
        self.assertEqual(r.status_code, 400)
        self.assertIn('email', r.data)
        self.assertEqual(r.data['email'][0], "Bu email manzil allaqachon ro'yxatdan o'tgan.")

    def test_blank_emails_may_repeat(self):
        self.assertEqual(register(self.c, email='').status_code, 201)
        self.assertEqual(register(self.c, username='vali', email='').status_code, 201)
        self.assertEqual(register(self.c, username='soli').status_code, 201)  # email'siz ham mumkin

    def test_profile_update_email_rules(self):
        make_user('other', email='taken@x.uz')
        me = make_user('me', email='me@x.uz')
        c = client_for(me)
        r = c.put('/api/auth/profile/', {'email': 'TAKEN@x.uz'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('email', r.data)
        # o'z emailini (boshqa harf bilan) qaytadan yuborish mumkin
        self.assertEqual(c.put('/api/auth/profile/', {'email': 'ME@x.uz', 'first_name': 'A'}, format='json').status_code, 200)

    def test_admin_put_email_rules(self):
        admin = make_user('adm', 'admin')
        make_user('other', email='taken@x.uz')
        target = make_user('t', email='t@x.uz')
        c = client_for(admin)
        r = c.put(f'/api/users/{target.id}/', {'email': 'Taken@x.uz'}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('email', r.data)
        self.assertEqual(c.put(f'/api/users/{target.id}/', {'email': 'new@x.uz'}, format='json').status_code, 200)

    def test_db_constraints_back_the_serializers(self):
        make_user('ali', email='a@x.uz')
        with self.assertRaises(IntegrityError), transaction.atomic():
            make_user('ALI')
        with self.assertRaises(IntegrityError), transaction.atomic():
            make_user('other', email='A@X.UZ')
        make_user('e1', email='')
        make_user('e2', email='')

    def test_subject_name_case_insensitive(self):
        admin = make_user('adm', 'admin')
        c = client_for(admin)
        self.assertEqual(c.post('/api/subjects/', {'name': 'Math'}).status_code, 201)
        r = c.post('/api/subjects/', {'name': 'MATH'})
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['name'][0], 'Bu nomdagi fan allaqachon mavjud.')
        r2 = c.post('/api/subjects/', {'name': 'Fizika'})
        # o'z nomini boshqa harf bilan o'zgartirish mumkin, boshqasinikiga o'xshatish mumkin emas
        sid = r2.data['id']
        self.assertEqual(c.patch(f'/api/subjects/{sid}/', {'name': 'FIZIKA'}, format='json').status_code, 200)
        self.assertEqual(c.patch(f'/api/subjects/{sid}/', {'name': 'math'}, format='json').status_code, 400)
        with self.assertRaises(IntegrityError), transaction.atomic():
            Subject.objects.create(name='mAtH')


class DeleteUserTests(TestCase):
    def setUp(self):
        self.admin = make_user('adm', 'admin')
        self.admin2 = make_user('adm2', 'admin')
        self.c = client_for(self.admin)

    def delete(self, user, c=None):
        return (c or self.c).delete(f'/api/users/{user.id}/')

    def test_user_without_data_is_deleted(self):
        u = make_user('clean', 'teacher')
        self.assertEqual(self.delete(u).status_code, 204)
        self.assertFalse(User.objects.filter(pk=u.pk).exists())

    def test_teacher_with_tests_is_protected(self):
        t = make_user('t1', 'teacher')
        test = make_test(t)
        r = self.delete(t)
        self.assertEqual(r.status_code, 409)
        self.assertEqual(r.data['code'], 'user_has_data')
        self.assertIn('nofaol', r.data['detail'])
        self.assertTrue(User.objects.filter(pk=t.pk).exists())
        self.assertTrue(type(test).objects.filter(pk=test.pk).exists())

    def test_student_with_attempts_is_protected(self):
        t = make_user('t1', 'teacher')
        s = make_user('s1')
        test = make_test(t, status='active')
        TestAttempt.objects.create(test=test, student=s)
        r = self.delete(s)
        self.assertEqual((r.status_code, r.data['code']), (409, 'user_has_data'))
        self.assertEqual(TestAttempt.objects.count(), 1)

    def test_teacher_with_only_a_question_bank_is_protected(self):
        t = make_user('t1', 'teacher')
        QuestionBank.objects.create(name='B', subject=make_subject(), created_by=t)
        self.assertEqual(self.delete(t).data['code'], 'user_has_data')

    def test_protected_user_can_be_deactivated_instead(self):
        t = make_user('t1', 'teacher')
        make_test(t)
        r = self.c.patch(f'/api/users/{t.id}/', {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 200)

    def test_cannot_delete_self(self):
        r = self.delete(self.admin)
        self.assertEqual((r.status_code, r.data['code']), (400, 'cannot_delete_self'))

    def test_last_admin_protected_from_delete_deactivate_and_demote(self):
        # Yagona rol=admin faol foydalanuvchi + boshqa (superuser, lekin role=student) so'rov yuboruvchi
        self.admin2.delete()
        boss = User.objects.create_superuser(username='root', password=PASSWORD)
        boss.role = 'student'
        boss.save()
        c = client_for(boss)
        for r in (
            self.delete(self.admin, c),
            c.patch(f'/api/users/{self.admin.id}/', {'is_active': False}, format='json'),
            c.patch(f'/api/users/{self.admin.id}/', {'role': 'teacher'}, format='json'),
            c.put(f'/api/users/{self.admin.id}/', {'role': 'student', 'is_active': True}, format='json'),
        ):
            self.assertEqual(r.status_code, 409, r.data)
            self.assertEqual(r.data['code'], 'last_admin')
        self.admin.refresh_from_db()
        self.assertEqual((self.admin.role, self.admin.is_active), ('admin', True))
        # boshqa maydonlarni o'zgartirish mumkin
        self.assertEqual(c.patch(f'/api/users/{self.admin.id}/', {'first_name': 'X'}, format='json').status_code, 200)

    def test_admin_can_change_other_admin_when_not_last(self):
        self.assertEqual(
            self.c.patch(f'/api/users/{self.admin2.id}/', {'role': 'teacher'}, format='json').status_code, 200
        )
        # endi self.admin yagona; boshqa admin yo'q -> o'zini baribir o'zgartira olmaydi (mavjud qoida)
        r = self.c.patch(f'/api/users/{self.admin.id}/', {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_inactive_admin_does_not_count_as_other_admin(self):
        User.objects.filter(pk=self.admin2.pk).update(is_active=False)
        boss = User.objects.create_superuser(username='root', password=PASSWORD)
        boss.role = 'student'
        boss.save()
        r = client_for(boss).delete(f'/api/users/{self.admin.id}/')
        self.assertEqual((r.status_code, r.data['code']), (409, 'last_admin'))


class TeacherRequestTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user('adm', 'admin')
        self.c = APIClient()
        r = register(self.c, role='teacher')
        self.assertEqual(r.status_code, 201, r.data)
        self.user = User.objects.get(username='ali')
        self.uc = APIClient()
        tokens = self.uc.post('/api/auth/login/', {'username': 'ali', 'password': PASSWORD}, format='json').data
        self.uc.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")

    def test_register_response_and_profile_show_request(self):
        r = self.uc.get('/api/auth/profile/')
        self.assertEqual((r.data['role'], r.data['teacher_request']), ('student', 'pending'))
        login = self.c.post('/api/auth/login/', {'username': 'ali', 'password': PASSWORD}, format='json')
        self.assertEqual(login.data['user']['teacher_request'], 'pending')

    def test_pending_student_cannot_use_teacher_endpoints(self):
        subject = make_subject()
        self.assertEqual(
            self.uc.post('/api/tests/', {'title': 'T', 'subject': subject.id, 'duration_minutes': 10}, format='json').status_code,
            403,
        )
        self.assertEqual(self.uc.get('/api/question-banks/').status_code, 403)
        self.assertEqual(self.uc.get('/api/results/stats/').status_code, 403)

    def test_teacher_request_not_writable_via_profile(self):
        self.uc.put('/api/auth/profile/', {'teacher_request': '', 'role': 'teacher'}, format='json')
        self.user.refresh_from_db()
        self.assertEqual((self.user.role, self.user.teacher_request), ('student', 'pending'))

    def test_admin_filter_stats_and_approve(self):
        make_user('plain')
        ac = client_for(self.admin)
        r = ac.get('/api/users/?teacher_request=pending')
        self.assertEqual([u['username'] for u in r.data['results']], ['ali'])
        self.assertEqual(r.data['results'][0]['teacher_request'], 'pending')
        self.assertEqual(ac.get('/api/users/stats/').data['pending_teacher_requests'], 1)

        r = ac.post(f'/api/users/{self.user.id}/approve-teacher/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual((r.data['role'], r.data['teacher_request']), ('teacher', ''))
        self.assertEqual(ac.get('/api/users/stats/').data['pending_teacher_requests'], 0)
        # token o'sha-o'sha: endi teacher endpointlariga kira oladi
        subject = make_subject()
        r = self.uc.post('/api/tests/', {'title': 'T', 'subject': subject.id, 'duration_minutes': 10}, format='json')
        self.assertEqual(r.status_code, 201, r.data)
        # ikkinchi marta approve / reject: 409
        for action in ('approve-teacher', 'reject-teacher'):
            r = ac.post(f'/api/users/{self.user.id}/{action}/')
            self.assertEqual((r.status_code, r.data['code']), (409, 'no_pending_request'))

    def test_reject_and_resubmit(self):
        ac = client_for(self.admin)
        r = ac.post(f'/api/users/{self.user.id}/reject-teacher/')
        self.assertEqual((r.status_code, r.data['role'], r.data['teacher_request']), (200, 'student', 'rejected'))
        self.assertEqual(ac.post(f'/api/users/{self.user.id}/approve-teacher/').status_code, 409)
        self.assertEqual(self.uc.get('/api/auth/profile/').data['teacher_request'], 'rejected')
        self.assertEqual(self.uc.post('/api/subjects/', {'name': 'X'}).status_code, 403)
        # qayta so'rov
        r = self.uc.post('/api/auth/request-teacher/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(r.data['teacher_request'], 'pending')

    def test_request_teacher_rules(self):
        s = make_user('stud')
        sc = client_for(s)
        r = sc.post('/api/auth/request-teacher/')
        self.assertEqual((r.status_code, r.data['teacher_request']), (200, 'pending'))
        r = sc.post('/api/auth/request-teacher/')
        self.assertEqual((r.status_code, r.data['code']), (409, 'already_requested'))
        # teacher, admin va anonim yubora olmaydi
        for u in (make_user('tt', 'teacher'), self.admin):
            self.assertEqual(client_for(u).post('/api/auth/request-teacher/').status_code, 403)
        self.assertEqual(APIClient().post('/api/auth/request-teacher/').status_code, 401)

    def test_request_teacher_throttled(self):
        from unittest.mock import patch

        s = make_user('stud')
        sc = client_for(s)
        with patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'teacher_request': '2/min'}):
            sc.post('/api/auth/request-teacher/')
            sc.post('/api/auth/request-teacher/')
            self.assertEqual(sc.post('/api/auth/request-teacher/').status_code, 429)

    def test_approve_reject_admin_only(self):
        for u in (make_user('t', 'teacher'), make_user('s')):
            c = client_for(u)
            for action in ('approve-teacher', 'reject-teacher'):
                self.assertEqual(c.post(f'/api/users/{self.user.id}/{action}/').status_code, 403)
        self.user.refresh_from_db()
        self.assertEqual((self.user.role, self.user.teacher_request), ('student', 'pending'))

    def test_admin_put_role_clears_request(self):
        ac = client_for(self.admin)
        r = ac.put(f'/api/users/{self.user.id}/', {'role': 'teacher'}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual((r.data['role'], r.data['teacher_request']), ('teacher', ''))
        # teacher_request admin PUT orqali ham yozilmaydi
        r = ac.put(f'/api/users/{self.user.id}/', {'teacher_request': 'pending'}, format='json')
        self.assertEqual(r.data['teacher_request'], '')

    def test_register_student_has_no_request(self):
        r = register(self.c, username='plainstud', email='p@x.uz', role='student')
        self.assertEqual((r.data['role'], r.data['teacher_request']), ('student', ''))
        r = register(self.c, username='admin_try', email='q@x.uz', role='admin')
        self.assertEqual(r.status_code, 400)


class UzbekErrorTests(TestCase):
    def setUp(self):
        cache.clear()
        self.c = APIClient()

    def assert_uzbek(self, data):
        text = str(data)
        for english in ('This field', 'may not', 'Enter a valid', 'already exists', 'Authentication credentials',
                        'Not found', 'permission', 'too short', 'too common', 'entirely numeric', 'not valid',
                        'is required', 'No active account'):
            self.assertNotIn(english, text)

    def test_required_and_blank(self):
        r = self.c.post('/api/auth/register/', {}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['username'][0], "Bu maydon to'ldirilishi shart.")
        self.assertEqual(r.data['password'][0], "Bu maydon to'ldirilishi shart.")
        r = register(self.c, username='')
        self.assertEqual(r.data['username'][0], "Bu maydon bo'sh bo'lishi mumkin emas.")
        self.assert_uzbek(r.data)

    def test_invalid_email_and_username_and_length(self):
        r = register(self.c, email='not-an-email')
        self.assertEqual(r.data['email'][0], "To'g'ri email manzil kiriting.")
        r = register(self.c, username='bad name!')
        self.assertIn('Username faqat harf', r.data['username'][0])
        r = register(self.c, username='x' * 151)
        self.assertEqual(r.data['username'][0], "Ko'pi bilan 150 ta belgi kiriting.")
        r = register(self.c, first_name='x' * 200)
        self.assertEqual(r.data['first_name'][0], "Ko'pi bilan 150 ta belgi kiriting.")

    def test_invalid_choice(self):
        r = register(self.c, role='hacker')
        self.assertEqual(r.data['role'][0], "Noto'g'ri tanlov: ruxsat etilgan qiymatlardan birini tanlang.")

    def test_password_validators(self):
        cases = {
            '123': "Parol juda qisqa: kamida 8 ta belgi bo'lishi kerak.",
            'password': 'Bu parol juda oddiy (keng tarqalgan). Murakkabroq tanlang.',
            '12345678901': "Parol faqat raqamlardan iborat bo'lmasligi kerak.",
        }
        for pw, expected in cases.items():
            r = register(self.c, username='zzz', password=pw)
            self.assertEqual(r.status_code, 400)
            self.assertIn(expected, r.data['password'], (pw, r.data))
        r = register(self.c, username='abcdefgh1', password='abcdefgh1')
        self.assertTrue(any('juda o\'xshash' in m for m in r.data['password']), r.data)
        self.assert_uzbek(r.data)

    def test_change_password_validators_uzbek_and_custom_messages_untouched(self):
        u = make_user('me')
        c = client_for(u)
        r = c.post('/api/auth/change-password/', {'old_password': 'wrong', 'new_password': PASSWORD + 'x'}, format='json')
        self.assertEqual(r.data['old_password'][0], "Eski parol noto'g'ri.")  # allaqachon o'zbekcha — o'zgarmagan
        r = c.post('/api/auth/change-password/', {'old_password': PASSWORD, 'new_password': '123'}, format='json')
        self.assertIn("Parol juda qisqa: kamida 8 ta belgi bo'lishi kerak.", r.data['new_password'])
        r = c.post('/api/auth/change-password/', {'old_password': PASSWORD, 'new_password': PASSWORD}, format='json')
        self.assertEqual(r.data['new_password'], ['Yangi parol eskisidan farq qilishi kerak.'])

    def test_auth_errors_401_403_404(self):
        r = self.c.get('/api/auth/profile/')
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.data['detail'], 'Avtorizatsiya talab qilinadi: tizimga kiring.')
        r = self.c.get('/api/auth/profile/', HTTP_AUTHORIZATION='Bearer garbage')
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.data['detail'], 'Token yaroqsiz yoki muddati tugagan. Qayta kiring.')
        self.assertEqual(r.data['code'], 'token_not_valid')  # mashina kodi tegilmaydi
        self.assertEqual(r.data['messages'][0]['message'], 'Token yaroqsiz.')
        r = self.c.post('/api/auth/login/', {'username': 'x', 'password': 'y'}, format='json')
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.data['detail'], "Username yoki parol noto'g'ri.")
        r = self.c.post('/api/auth/refresh/', {'refresh': 'junk'}, format='json')
        self.assertEqual(r.data['detail'], 'Token yaroqsiz yoki muddati tugagan. Qayta kiring.')
        # 403: permission.message allaqachon o'zbekcha (tegilmaydi); DRF standart matni tarjima qilinadi
        s = client_for(make_user('s'))
        self.assertEqual(s.get('/api/users/').data['detail'], 'Faqat admin uchun.')
        self.assertEqual(s.get('/api/users/99999/').status_code, 403)
        admin = client_for(make_user('adm', 'admin'))
        r = admin.get('/api/users/99999/')
        self.assertEqual((r.status_code, r.data['detail']), (404, 'Topilmadi.'))
        r = admin.post('/api/auth/profile/')
        self.assertEqual((r.status_code, r.data['detail']), (405, 'Bu usul (HTTP method) ruxsat etilmagan.'))
        self.assert_uzbek(r.data)

    def test_nested_choices_and_non_field_errors(self):
        t = make_user('t', 'teacher')
        c = client_for(t)
        test = make_test(t)
        r = c.post(f'/api/tests/{test.id}/questions/', {
            'question_type': 'single', 'text': 'Q', 'choices': [{'is_correct': True}, {'text': 'b'}],
        }, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['choices'][0]['text'][0], "Bu maydon to'ldirilishi shart.")
        r = c.post(f'/api/tests/{test.id}/questions/', {'question_type': 'single', 'text': 'Q', 'choices': 'x'}, format='json')
        self.assertIn('choices', r.data)
        self.assert_uzbek(r.data)
        r = c.post('/api/tests/', {'title': 'T', 'subject': 99999, 'duration_minutes': 0}, format='json')
        self.assertEqual(r.data['subject'][0], 'Bunday obyekt topilmadi.')
        self.assertEqual(r.data['duration_minutes'][0], 'Qiymat kamida 1 bo\'lishi kerak.')
        r = c.post('/api/tests/', {'title': 'T', 'subject': 'abc', 'duration_minutes': 1000}, format='json')
        self.assertEqual(r.data['duration_minutes'][0], 'Qiymat 600 dan oshmasligi kerak.')
        self.assertEqual(r.data['subject'][0], 'Qiymat turi noto\'g\'ri.')
        r = c.post(f'/api/tests/{test.id}/submit/', {}, format='json')  # teacher -> 403 (o'zbekcha permission)
        self.assertEqual(r.status_code, 403)
        r = c.put('/api/tests/1/', 'not json{', content_type='application/json')
        self.assertEqual(r.data['detail'], "So'rov ma'lumotlarini o'qib bo'lmadi: format noto'g'ri.")

    def test_non_list_and_empty(self):
        student = make_user('s')
        test = make_test(make_user('t', 'teacher'), status='active')
        add_question(test)
        sc = client_for(student)
        sc.post(f'/api/tests/{test.id}/start/')
        r = sc.post(f'/api/tests/{test.id}/save-answer/', {'question_id': 1, 'selected_choices': 'x'}, format='json')
        self.assertEqual(r.data['selected_choices'][0], "Ro'yxat (massiv) yuborilishi kerak.")
        r = sc.post(f'/api/tests/{test.id}/save-answer/', {'selected_choices': []}, format='json')
        self.assertEqual(r.data['question_id'][0], "Bu maydon to'ldirilishi shart.")

    def test_api_error_and_throttle_messages_untouched(self):
        r = client_for(make_user('adm', 'admin')).delete('/api/subjects/99999/')
        self.assertEqual(r.status_code, 404)
        r = client_for(make_user('s')).get('/api/results/attempt/99999/')
        self.assertEqual(r.data['detail'], 'Topilmadi.')
        r = self.c.post('/api/auth/logout/', {}, format='json')
        self.assertEqual((r.data['detail'], r.data['code']), ('Refresh token talab qilinadi.', 'invalid_token'))

    def test_translate_message_unit(self):
        self.assertEqual(translate_message('Anything custom', 'invalid'), 'Anything custom')
        self.assertEqual(translate_message("Mening xabarim", 'permission_denied'), 'Mening xabarim')
        self.assertEqual(translate_message('x', 'unknown_code_xyz'), 'x')
        self.assertEqual(translate_message('A user with that username already exists.', 'unique'),
                         'Bu qiymat allaqachon band.')
        self.assertEqual(translate_message('Ensure this value is less than or equal to 5.', 'max_value'),
                         'Qiymat 5 dan oshmasligi kerak.')
        # regex mos kelmasa — kod bo'yicha umumiy matn
        self.assertEqual(translate_message('weird', 'max_length'), 'Qiymat juda uzun.')


class NumProxiesTests(SimpleTestCase):
    def resolve(self, env, debug=False):
        from config.settings import _resolve_num_proxies

        return _resolve_num_proxies(env, debug)

    def test_defaults(self):
        self.assertEqual(self.resolve({}), (0, None))
        self.assertEqual(self.resolve({'DJANGO_BEHIND_PROXY': '1'}), (1, None))
        self.assertEqual(self.resolve({'DJANGO_BEHIND_PROXY': '0'}), (0, None))

    def test_explicit_value_wins(self):
        self.assertEqual(self.resolve({'DJANGO_BEHIND_PROXY': '1', 'DJANGO_NUM_PROXIES': '2'}), (2, None))
        self.assertEqual(self.resolve({'DJANGO_NUM_PROXIES': '3'}), (3, None))

    def test_warning_when_prod_behind_proxy_with_zero(self):
        num, warning = self.resolve({'DJANGO_BEHIND_PROXY': '1', 'DJANGO_NUM_PROXIES': '0'}, debug=False)
        self.assertEqual(num, 0)
        self.assertIn('DJANGO_NUM_PROXIES', warning)
        # DEBUG=1 da ogohlantirish yo'q
        self.assertIsNone(self.resolve({'DJANGO_BEHIND_PROXY': '1', 'DJANGO_NUM_PROXIES': '0'}, debug=True)[1])

    def test_blank_env_treated_as_unset(self):
        self.assertEqual(self.resolve({'DJANGO_BEHIND_PROXY': '1', 'DJANGO_NUM_PROXIES': ''}), (1, None))


def png_bytes(size=(20, 20), fmt='PNG', noise=False):
    img = Image.frombytes('RGB', size, os.urandom(size[0] * size[1] * 3)) if noise else Image.new('RGB', size, 'red')
    buf = io.BytesIO()
    img.save(buf, fmt)
    return buf.getvalue()


class AvatarTests(TestCase):
    def setUp(self):
        self.user = make_user('me')
        self.c = client_for(self.user)

    def upload(self, name, data, ctype='image/png'):
        f = SimpleUploadedFile(name, data, content_type=ctype)
        return self.c.put('/api/auth/profile/', {'avatar': f}, format='multipart')

    def test_media_root_is_temporary_during_tests(self):
        root = Path(settings.MEDIA_ROOT).resolve()
        self.assertTrue(str(root).startswith(str(Path(tempfile.gettempdir()).resolve())), root)
        self.assertNotEqual(root, (settings.BASE_DIR / 'media').resolve())

    def test_valid_avatar_upload_and_replace(self):
        r = self.upload('a.png', png_bytes())
        self.assertEqual(r.status_code, 200, r.data)
        self.user.refresh_from_db()
        first = self.user.avatar.name
        self.assertTrue(first.startswith('avatars/'))
        self.assertTrue(Path(settings.MEDIA_ROOT, first).is_file())
        self.assertIn(first, r.data['avatar'])
        r = self.upload('b.jpg', png_bytes(fmt='JPEG'), 'image/jpeg')
        self.assertEqual(r.status_code, 200, r.data)
        self.user.refresh_from_db()
        self.assertNotEqual(self.user.avatar.name, first)
        self.assertTrue(Path(settings.MEDIA_ROOT, self.user.avatar.name).is_file())

    def test_remove_avatar(self):
        self.upload('a.png', png_bytes())
        r = self.c.put('/api/auth/profile/', {'avatar': None}, format='json')
        self.assertEqual(r.status_code, 200)
        self.user.refresh_from_db()
        self.assertFalse(self.user.avatar)

    def test_fake_file_rejected(self):
        for data in (b'not an image', b'<?php echo 1;', b''):
            r = self.upload('evil.png', data)
            self.assertEqual(r.status_code, 400, data)
            self.assertIn('avatar', r.data)
        self.user.refresh_from_db()
        self.assertFalse(self.user.avatar)

    def test_disallowed_format_rejected(self):
        r = self.upload('a.bmp', png_bytes(fmt='BMP'), 'image/bmp')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['avatar'][0], 'Faqat JPEG, PNG, GIF yoki WEBP rasm yuklash mumkin.')

    def test_oversize_rejected(self):
        big = png_bytes(size=(1500, 1500), noise=True)
        self.assertGreater(len(big), 5 * 1024 * 1024)
        r = self.upload('big.png', big)
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.data['avatar'][0], 'Rasm hajmi 5 MB dan oshmasligi kerak.')
        self.user.refresh_from_db()
        self.assertFalse(self.user.avatar)

    def test_admin_cannot_set_avatar_through_user_admin_endpoint(self):
        admin = client_for(make_user('adm', 'admin'))
        f = SimpleUploadedFile('a.png', png_bytes(), content_type='image/png')
        admin.patch(f'/api/users/{self.user.id}/', {'avatar': f}, format='multipart')
        self.user.refresh_from_db()
        self.assertFalse(self.user.avatar)
