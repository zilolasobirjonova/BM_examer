"""Parolni tiklash (vaqtinchalik parol) va "parolni almashtirish majburiy" qoidasi."""
import time
from unittest.mock import patch

from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.test import TestCase
from django.urls import get_resolver, reverse
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from apps.classes.models import ClassMembership, SchoolClass
from apps.notifications.models import Notification

from .passwords import ALPHABET, generate_temp_password
from .testing import PASSWORD, User, client_for, make_user

NEW_PASSWORD = 'N3w!strong-pass-77'
# Autentifikatsiyasiz view'lar (authentication_classes=[]): majburlash ularga tegishli emas
UNAUTH_VIEWS = {'auth-register', 'auth-login', 'auth-logout', 'auth-refresh', 'certificate-verify'}
ALLOWED = {('auth-change-password', 'POST'), ('auth-profile', 'GET'), ('auth-logout', 'POST')}


def login(username, password=PASSWORD):
    r = APIClient().post('/api/auth/login/', {'username': username, 'password': password}, format='json')
    return r


def bearer(access):
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
    return c


def all_url_names():
    resolver = get_resolver()
    return sorted(k for k in resolver.reverse_dict if isinstance(k, str))


def url_for(name):
    """Marshrutning (format-suffixsiz) birinchi variantiga mos URL; barcha parametrlar = 1."""
    for possibilities, _pattern, _defaults, _converters in get_resolver().reverse_dict.getlist(name):
        for _template, params in possibilities:
            if 'format' not in params:
                return reverse(name, kwargs={p: 1 for p in params})
    return None


class MustChangePasswordEnforcementTests(TestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user('tmpuser')
        self.user.must_change_password = True
        self.user.save()

    def token(self):
        return login('tmpuser').data['access']

    def test_login_returns_flag(self):
        r = login('tmpuser')
        self.assertEqual(r.status_code, 200)
        self.assertIs(r.data['user']['must_change_password'], True)
        make_user('normal')
        self.assertIs(login('normal').data['user']['must_change_password'], False)

    def test_every_other_endpoint_blocked_for_all_methods(self):
        c = bearer(self.token())
        checked = 0
        for name in all_url_names():
            if name in UNAUTH_VIEWS or name.startswith(('admin:', 'django')):
                continue
            url = url_for(name)
            if not url or not url.startswith('/api/'):
                continue
            for method in ('get', 'post', 'put', 'patch', 'delete'):
                if (name, method.upper()) in ALLOWED:
                    continue
                r = getattr(c, method)(url, {}, format='json') if method != 'get' else c.get(url)
                self.assertEqual(r.status_code, 403, f'{method.upper()} {url} -> {r.status_code}')
                self.assertEqual(r.data['code'], 'password_change_required', f'{method.upper()} {url}')
                self.assertEqual(r.data['detail'], 'Davom etishdan oldin parolni almashtiring.')
                checked += 1
        self.assertGreater(checked, 150)  # barcha marshrutlar qamrab olingan (tests, results, classes, users, ...)

    def test_allowed_paths_work(self):
        access = self.token()
        refresh = login('tmpuser').data['refresh']
        c = bearer(access)
        r = c.get('/api/auth/profile/')
        self.assertEqual(r.status_code, 200)
        self.assertIs(r.data['must_change_password'], True)
        self.assertEqual(c.get('/api/auth/profile/?x=1&next=/api/users/').status_code, 200)
        self.assertEqual(c.post('/api/auth/logout/', {'refresh': refresh}, format='json').status_code, 205)

    def test_profile_write_methods_blocked_only_get_allowed(self):
        c = bearer(self.token())
        for method in ('put', 'patch', 'post', 'delete'):
            r = getattr(c, method)('/api/auth/profile/', {'first_name': 'X'}, format='json')
            self.assertEqual((r.status_code, r.data['code']), (403, 'password_change_required'), method)
        self.user.refresh_from_db()
        self.assertEqual(self.user.first_name, '')

    def test_refresh_and_anonymous_unaffected(self):
        refresh = login('tmpuser').data['refresh']
        r = APIClient().post('/api/auth/refresh/', {'refresh': refresh}, format='json')
        self.assertEqual(r.status_code, 200)
        self.assertEqual(APIClient().get('/api/tests/').status_code, 401)

    def test_change_password_clears_flag_and_unblocks(self):
        access = self.token()
        c = bearer(access)
        self.assertEqual(c.get('/api/tests/').status_code, 403)
        body = {'old_password': PASSWORD, 'new_password': NEW_PASSWORD}
        r = c.post('/api/auth/change-password/', body, format='json')
        self.assertEqual(r.status_code, 200)
        self.user.refresh_from_db()
        self.assertFalse(self.user.must_change_password)
        c2 = bearer(r.data['access'])
        self.assertEqual(c2.get('/api/tests/').status_code, 200)
        self.assertEqual(c2.get('/api/notifications/').status_code, 200)
        self.assertEqual(login('tmpuser', NEW_PASSWORD).status_code, 200)
        self.assertEqual(login('tmpuser', PASSWORD).status_code, 401)

    def test_new_password_must_differ_from_temporary(self):
        c = bearer(self.token())
        r = c.post('/api/auth/change-password/', {'old_password': PASSWORD, 'new_password': PASSWORD}, format='json')
        self.assertEqual(r.status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.must_change_password)

    def test_wrong_temporary_password_rejected(self):
        c = bearer(self.token())
        r = c.post('/api/auth/change-password/', {'old_password': 'nope', 'new_password': NEW_PASSWORD}, format='json')
        self.assertEqual(r.status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.must_change_password)


class TempPasswordGeneratorTests(TestCase):
    def test_composition_and_validators(self):
        seen = set()
        for _ in range(300):
            p = generate_temp_password(User(username='ali'))
            seen.add(p)
            self.assertEqual(len(p), 10)
            self.assertTrue(set(p) <= set(ALPHABET), p)
            self.assertFalse(set(p) & set('0OIl1'), p)
            self.assertTrue(any(c.isupper() for c in p) and any(c.islower() for c in p) and any(c.isdigit() for c in p))
            validate_password(p, user=User(username='ali'))
        self.assertEqual(len(seen), 300)


class ResetPasswordTests(TestCase):
    def setUp(self):
        cache.clear()
        self.admin = make_user('adm', 'admin')
        self.teacher = make_user('teach', 'teacher')
        self.other_teacher = make_user('teach2', 'teacher')
        self.student = make_user('stud')
        self.stranger = make_user('stranger')
        self.other_student = make_user('ostud')
        self.cls = SchoolClass.objects.create(name='7-A', owner=self.teacher)
        ClassMembership.objects.create(school_class=self.cls, student=self.student)
        ocls = SchoolClass.objects.create(name='8-B', owner=self.other_teacher)
        ClassMembership.objects.create(school_class=ocls, student=self.other_student)

    def reset(self, actor, target):
        return client_for(actor).post(f'/api/users/{target.pk}/reset-password/')

    def test_admin_resets_student_full_contract(self):
        self.student.first_name, self.student.last_name = 'Ali', 'Valiyev'
        self.student.save()
        r = self.reset(self.admin, self.student)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(set(r.data), {'username', 'full_name', 'temporary_password', 'must_change_password'})
        self.assertEqual(r.data['username'], 'stud')
        self.assertEqual(r.data['full_name'], 'Ali Valiyev')
        self.assertIs(r.data['must_change_password'], True)
        self.assertIn('no-store', r['Cache-Control'])
        temp = r.data['temporary_password']
        self.assertEqual(len(temp), 10)
        self.student.refresh_from_db()
        self.assertTrue(self.student.check_password(temp))
        self.assertFalse(self.student.check_password(PASSWORD))
        self.assertTrue(self.student.must_change_password)
        self.assertEqual(self.student.password_reset_by, self.admin)
        self.assertIsNotNone(self.student.password_reset_at)
        self.assertNotIn(temp, self.student.password)

    def test_full_flow_temp_login_then_forced_change(self):
        temp = self.reset(self.admin, self.student).data['temporary_password']
        r = login('stud', temp)
        self.assertEqual(r.status_code, 200)
        self.assertIs(r.data['user']['must_change_password'], True)
        c = bearer(r.data['access'])
        self.assertEqual(c.get('/api/tests/').status_code, 403)
        r2 = c.post('/api/auth/change-password/', {'old_password': temp, 'new_password': NEW_PASSWORD}, format='json')
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(bearer(r2.data['access']).get('/api/tests/').status_code, 200)

    def test_admin_can_reset_teacher_and_other_admin_but_not_self(self):
        other_admin = make_user('adm2', 'admin')
        self.assertEqual(self.reset(self.admin, self.teacher).status_code, 200)
        self.assertEqual(self.reset(self.admin, other_admin).status_code, 200)
        r = self.reset(self.admin, self.admin)
        self.assertEqual((r.status_code, r.data['code']), (400, 'cannot_reset_self'))
        self.admin.refresh_from_db()
        self.assertFalse(self.admin.must_change_password)
        self.assertEqual(self.reset(self.admin, type('X', (), {'pk': 999999})).status_code, 404)

    def test_teacher_only_own_class_students(self):
        self.assertEqual(self.reset(self.teacher, self.student).status_code, 200)
        for target in (self.stranger, self.other_student, self.other_teacher, self.admin, self.teacher):
            r = self.reset(self.teacher, target)
            self.assertEqual(r.status_code, 404, target.username)
            target.refresh_from_db()
            self.assertFalse(target.must_change_password)
            self.assertIsNone(target.password_reset_at)

    def test_student_forbidden_and_anonymous_unauthorized(self):
        self.assertEqual(self.reset(self.student, self.stranger).status_code, 403)
        self.assertEqual(self.reset(self.student, self.student).status_code, 403)
        self.assertEqual(APIClient().post(f'/api/users/{self.student.pk}/reset-password/').status_code, 401)

    def test_inactive_user_rejected(self):
        self.student.is_active = False
        self.student.save()
        for actor in (self.admin, self.teacher):
            r = self.reset(actor, self.student)
            self.assertEqual((r.status_code, r.data['code']), (400, 'user_inactive'))
        self.student.refresh_from_db()
        self.assertFalse(self.student.must_change_password)

    def test_old_sessions_are_cut(self):
        old_refresh = RefreshToken.for_user(self.student)
        old_access = AccessToken.for_user(self.student)
        old_access.payload['iat'] = int(time.time()) - 600  # reset'dan oldin berilgan
        self.assertEqual(bearer(str(old_access)).get('/api/tests/').status_code, 200)
        self.reset(self.admin, self.student)
        r = APIClient().post('/api/auth/refresh/', {'refresh': str(old_refresh)}, format='json')
        self.assertEqual(r.status_code, 401)
        self.assertEqual(bearer(str(old_access)).get('/api/auth/profile/').status_code, 401)
        self.assertEqual(
            BlacklistedToken.objects.filter(token__user=self.student).count(),
            OutstandingToken.objects.filter(user=self.student).count(),
        )

    def test_tokens_issued_after_reset_work(self):
        temp = self.reset(self.admin, self.student).data['temporary_password']
        access = login('stud', temp).data['access']
        self.assertEqual(bearer(access).get('/api/auth/profile/').status_code, 200)

    def test_password_not_logged_or_stored_elsewhere(self):
        with self.assertNoLogs(level='DEBUG'):
            r = self.reset(self.admin, self.student)
        temp = r.data['temporary_password']
        self.assertEqual(Notification.objects.filter(user=self.student).count(), 0)  # bildirishnoma YUBORILMAYDI
        for u in User.objects.all():
            for field in u._meta.concrete_fields:
                self.assertNotIn(temp, str(getattr(u, field.attname)), field.name)
        # keyingi GET'larda (admin ro'yxati) parol yo'q
        listing = client_for(self.admin).get('/api/users/')
        self.assertNotIn(temp, listing.content.decode())
        row = next(u for u in listing.data['results'] if u['username'] == 'stud')
        self.assertTrue(row['must_change_password'])
        self.assertEqual(row['password_reset_by'], 'adm')
        self.assertIsNotNone(row['password_reset_at'])

    def test_throttled(self):
        with patch.dict(ScopedRateThrottle.THROTTLE_RATES, {'password_reset': '2/min'}):
            self.assertEqual(self.reset(self.admin, self.student).status_code, 200)
            self.assertEqual(self.reset(self.admin, self.stranger).status_code, 200)
            r = self.reset(self.admin, self.other_student)
            self.assertEqual((r.status_code, r.data['code']), (429, 'throttled'))

    def test_reset_by_set_null_when_actor_deleted(self):
        self.reset(self.admin, self.stranger)
        self.admin.delete()
        self.stranger.refresh_from_db()
        self.assertIsNone(self.stranger.password_reset_by)


class DjangoAdminTests(TestCase):
    def test_admin_pages_render_with_reset_fields(self):
        su = User.objects.create_superuser('root', password=PASSWORD)
        target = make_user('someone')
        c = APIClient()
        c.force_login(su)
        r = c.get(f'/admin/accounts/user/{target.pk}/change/')
        self.assertEqual(r.status_code, 200)
        html = r.content.decode()
        self.assertIn('must_change_password', html)
        self.assertIn('password_reset_at', html)
        self.assertEqual(c.get('/admin/accounts/user/').status_code, 200)
