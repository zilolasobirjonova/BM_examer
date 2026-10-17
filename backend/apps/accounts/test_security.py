"""Xavfsizlik testlari: throttling, JWT blacklist/rotation, logout, parol o'zgartirgach sessiyalar."""
from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

from .testing import PASSWORD, User, client_for, make_user

NEW_PASSWORD = 'An0ther!pass-77'
PW_CHANGE = {'old_password': PASSWORD, 'new_password': NEW_PASSWORD}


def limits(**rates):
    """ScopedRateThrottle.THROTTLE_RATES import vaqtida o'qiladi, shuning uchun override_settings yetmaydi."""
    return patch.dict(ScopedRateThrottle.THROTTLE_RATES, rates)


def login(client, username='ali', password=PASSWORD, **extra):
    return client.post('/api/auth/login/', {'username': username, 'password': password}, format='json', **extra)


class SecurityBase(TestCase):
    def setUp(self):
        cache.clear()
        self.user = make_user('ali')
        self.c = APIClient()

    def tokens(self, username='ali'):
        r = login(self.c, username)
        self.assertEqual(r.status_code, 200, r.data)
        return r.data['access'], r.data['refresh']

    def refresh(self, token):
        return self.c.post('/api/auth/refresh/', {'refresh': token}, format='json')


class ThrottlingTests(SecurityBase):
    def assert_throttled(self, r):
        self.assertEqual(r.status_code, 429)
        self.assertEqual(r.data['code'], 'throttled')
        self.assertTrue(r.data['detail'])
        self.assertGreaterEqual(int(r['Retry-After']), 1)

    def test_login_throttled(self):
        with limits(login='3/min'):
            for _ in range(3):
                self.assertEqual(login(self.c, password='wrong-pass').status_code, 401)
            self.assert_throttled(login(self.c))  # to'g'ri parol bilan ham bloklangan

    def test_login_user_limit_blocks_single_account_hammering(self):
        with limits(login_user='3/min'):
            for _ in range(3):
                self.assertEqual(login(self.c, password='wrong-pass', REMOTE_ADDR='10.0.0.1').status_code, 401)
            self.assert_throttled(login(self.c, REMOTE_ADDR='10.0.0.1'))
            # katta-kichik harf va bo'shliq farqi yo'q
            self.assert_throttled(login(self.c, username='ALI ', REMOTE_ADDR='10.0.0.1'))
            make_user('vali')
            # boshqa akkaunt (shu IP) ham, shu akkaunt (boshqa IP) ham bloklanmaydi
            self.assertEqual(login(self.c, username='vali', REMOTE_ADDR='10.0.0.1').status_code, 200)
            self.assertEqual(login(self.c, REMOTE_ADDR='10.0.0.2').status_code, 200)

    def test_classroom_behind_one_ip_is_not_blocked(self):
        names = [f'o{i}' for i in range(30)]
        for n in names:
            make_user(n)
        with limits(login='120/min', login_user='10/min'):
            for n in names:
                r = login(self.c, username=n, REMOTE_ADDR='203.0.113.7')
                self.assertEqual(r.status_code, 200, f'{n}: {r.status_code}')

    def test_login_without_username_is_not_keyed(self):
        with limits(login_user='1/min'):
            for _ in range(3):
                r = self.c.post('/api/auth/login/', {'password': 'x'}, format='json')
                self.assertEqual(r.status_code, 400)  # throttle emas, validatsiya xatosi

    def test_retry_after_is_exposed_to_browsers(self):
        r = self.c.post('/api/auth/login/', {'username': 'ali', 'password': PASSWORD}, format='json',
                        HTTP_ORIGIN='http://localhost:5173')
        self.assertIn('retry-after', r['Access-Control-Expose-Headers'].lower())

    def test_login_limit_is_per_ip(self):
        with limits(login='2/min'):
            for _ in range(2):
                login(self.c, password='wrong-pass', REMOTE_ADDR='10.0.0.1')
            self.assert_throttled(login(self.c, REMOTE_ADDR='10.0.0.1'))
            self.assertEqual(login(self.c, REMOTE_ADDR='10.0.0.2').status_code, 200)  # boshqa IP ta'sirlanmaydi

    def test_x_forwarded_for_cannot_bypass_login_limit(self):
        with limits(login='2/min'):
            for i in range(2):
                login(self.c, password='wrong-pass', REMOTE_ADDR='10.0.0.1', HTTP_X_FORWARDED_FOR=f'1.1.1.{i}')
            r = login(self.c, REMOTE_ADDR='10.0.0.1', HTTP_X_FORWARDED_FOR='9.9.9.9')
            self.assert_throttled(r)

    def test_register_throttled(self):
        with limits(register='2/min'):
            for i in range(2):
                r = self.c.post('/api/auth/register/', {'username': f'new{i}', 'password': NEW_PASSWORD}, format='json')
                self.assertEqual(r.status_code, 201, r.data)
            r = self.c.post('/api/auth/register/', {'username': 'new9', 'password': NEW_PASSWORD}, format='json')
            self.assert_throttled(r)

    def test_change_password_throttled_per_user(self):
        other = make_user('vali')
        payload = {'old_password': 'wrong', 'new_password': NEW_PASSWORD}
        with limits(password='2/min'):
            c = client_for(self.user)
            for _ in range(2):
                self.assertEqual(c.post('/api/auth/change-password/', payload, format='json').status_code, 400)
            self.assert_throttled(c.post('/api/auth/change-password/', payload, format='json'))
            # boshqa foydalanuvchi (user id bo'yicha) ta'sirlanmaydi
            r = client_for(other).post('/api/auth/change-password/', payload, format='json')
            self.assertEqual(r.status_code, 400)

    def test_logout_throttled(self):
        with limits(logout='2/min'):
            for _ in range(2):
                self.c.post('/api/auth/logout/', {'refresh': 'x'}, format='json')
            self.assert_throttled(self.c.post('/api/auth/logout/', {'refresh': 'x'}, format='json'))


class LogoutTests(SecurityBase):
    def test_logout_blacklists_refresh(self):
        access, refresh = self.tokens()
        r = self.c.post('/api/auth/logout/', {'refresh': refresh}, format='json')
        self.assertEqual(r.status_code, 205)
        self.assertFalse(r.content)
        self.assertEqual(self.refresh(refresh).status_code, 401)

    def test_logout_works_with_expired_or_garbage_access(self):
        _, refresh = self.tokens()
        r = self.c.post('/api/auth/logout/', {'refresh': refresh}, format='json', HTTP_AUTHORIZATION='Bearer garbage')
        self.assertEqual(r.status_code, 205)

    def test_logout_twice_and_invalid_tokens_are_400(self):
        _, refresh = self.tokens()
        self.c.post('/api/auth/logout/', {'refresh': refresh}, format='json')
        for body in ({'refresh': refresh}, {'refresh': 'not-a-token'}, {}, {'refresh': ''}, {'refresh': 123}):
            r = self.c.post('/api/auth/logout/', body, format='json')
            self.assertEqual(r.status_code, 400, body)
            self.assertEqual(r.data['code'], 'invalid_token')

    def test_access_token_is_not_accepted_as_refresh(self):
        access, _ = self.tokens()
        self.assertEqual(self.c.post('/api/auth/logout/', {'refresh': access}, format='json').status_code, 400)

    def test_logout_only_affects_given_session(self):
        _, r1 = self.tokens()
        _, r2 = self.tokens()
        self.c.post('/api/auth/logout/', {'refresh': r1}, format='json')
        self.assertEqual(self.refresh(r2).status_code, 200)


class RotationTests(SecurityBase):
    def test_refresh_rotates_and_old_refresh_cannot_be_reused(self):
        _, old = self.tokens()
        r = self.refresh(old)
        self.assertEqual(r.status_code, 200)
        new = r.data['refresh']
        self.assertNotEqual(new, old)
        self.assertEqual(self.refresh(old).status_code, 401)  # reuse
        self.assertEqual(self.refresh(new).status_code, 200)  # yangisi ishlaydi


class PasswordChangeSessionTests(SecurityBase):
    def test_change_password_revokes_old_refresh_and_returns_working_pair(self):
        access, old1 = self.tokens()
        _, old2 = self.tokens()  # ikkinchi qurilma
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        r = c.post('/api/auth/change-password/', PW_CHANGE, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(set(r.data), {'detail', 'access', 'refresh'})
        self.assertEqual(self.refresh(old1).status_code, 401)
        self.assertEqual(self.refresh(old2).status_code, 401)
        # javobdagi yangi juftlik ishlaydi
        self.assertEqual(self.refresh(r.data['refresh']).status_code, 200)
        me = APIClient()
        me.credentials(HTTP_AUTHORIZATION=f'Bearer {r.data["access"]}')
        self.assertEqual(me.get('/api/auth/profile/').status_code, 200)
        self.assertEqual(login(self.c, password=NEW_PASSWORD).status_code, 200)

    def test_failed_change_password_does_not_revoke_sessions(self):
        access, refresh = self.tokens()
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        r = c.post('/api/auth/change-password/', {'old_password': 'wrong', 'new_password': NEW_PASSWORD}, format='json')
        self.assertEqual(r.status_code, 400)
        self.assertEqual(self.refresh(refresh).status_code, 200)

    def test_other_users_tokens_untouched(self):
        make_user('vali')
        _, vali_refresh = self.tokens('vali')
        access, _ = self.tokens()
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        c.post('/api/auth/change-password/', {'old_password': PASSWORD, 'new_password': NEW_PASSWORD}, format='json')
        self.assertTrue(BlacklistedToken.objects.filter(token__user=self.user).exists())
        self.assertFalse(BlacklistedToken.objects.filter(token__user__username='vali').exists())
        self.assertEqual(self.refresh(vali_refresh).status_code, 200)


class AccountStateTests(SecurityBase):
    def test_deactivated_user_cannot_refresh(self):
        _, refresh = self.tokens()
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertEqual(self.refresh(refresh).status_code, 401)

    def test_deactivated_user_cannot_use_existing_access(self):
        access, _ = self.tokens()
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        c = APIClient()
        c.credentials(HTTP_AUTHORIZATION=f'Bearer {access}')
        self.assertEqual(c.get('/api/auth/profile/').status_code, 401)

    def test_deleted_user_cannot_refresh(self):
        _, refresh = self.tokens()
        self.user.delete()
        self.assertEqual(OutstandingToken.objects.filter(user__isnull=True).count(), 1)  # FK SET_NULL
        self.assertEqual(self.refresh(refresh).status_code, 401)

    def test_admin_deactivation_via_api_blocks_refresh(self):
        admin = make_user('boss', 'admin')
        _, refresh = self.tokens()
        r = client_for(admin).patch(f'/api/users/{self.user.id}/', {'is_active': False}, format='json')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertEqual(self.refresh(refresh).status_code, 401)
