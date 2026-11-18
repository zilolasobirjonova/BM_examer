"""Deploy sozlamalari testlari: settings.py HAR TEST UCHUN yangi jarayonda, berilgan env bilan import qilinadi
(settings modul darajasida hisoblanadi, override_settings yetarli emas). Real Postgres/Render kerak emas."""
import json
import os
import subprocess
import sys
import tempfile
from io import StringIO
from pathlib import Path
from unittest import mock

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.http import Http404
from django.test import RequestFactory, SimpleTestCase, TestCase

from config.media import serve_media

BACKEND = Path(__file__).resolve().parent.parent
PROBE = (
    "import json, django.conf as c; s = c.settings; "
    "print(json.dumps({k: getattr(s, k, None) for k in ("
    "'DEBUG','ALLOWED_HOSTS','CSRF_TRUSTED_ORIGINS','CORS_ALLOWED_ORIGINS','SESSION_COOKIE_SECURE','CSRF_COOKIE_SECURE',"
    "'SECURE_SSL_REDIRECT','SECURE_HSTS_SECONDS','SECURE_PROXY_SSL_HEADER','SERVE_MEDIA','NUM_PROXIES',"
    "'USE_WHITENOISE')} "
    "| {'engine': s.DATABASES['default']['ENGINE'], 'media_root': str(s.MEDIA_ROOT)}, default=list))"
)


def load_settings(**env):
    """settings.py ni berilgan env bilan alohida jarayonda yuklaydi. (returncode, dict | stderr)."""
    clean = {k: v for k, v in os.environ.items() if not k.startswith(('DJANGO_', 'DATABASE_URL', 'RENDER_', 'BM_'))}
    clean.update({'DJANGO_SETTINGS_MODULE': 'config.settings', 'PYTHONPATH': str(BACKEND)})
    clean.update(env)
    proc = subprocess.run([sys.executable, '-W', 'ignore', '-c', PROBE], cwd=BACKEND, env=clean,
                          capture_output=True, text=True, timeout=120)
    if proc.returncode != 0:
        return proc.returncode, proc.stderr
    return 0, json.loads(proc.stdout.strip().splitlines()[-1])


PROD = {'DJANGO_DEBUG': '0', 'DJANGO_SECRET_KEY': 'x' * 64}


class LocalModeTests(SimpleTestCase):
    def test_no_env_is_unchanged_local_mode(self):
        code, s = load_settings()
        self.assertEqual(code, 0, s)
        self.assertIs(s['DEBUG'], True)
        self.assertEqual(s['engine'], 'django.db.backends.sqlite3')
        self.assertIs(s['SERVE_MEDIA'], True)
        self.assertIs(s['USE_WHITENOISE'], False)
        self.assertEqual(s['ALLOWED_HOSTS'], [])
        self.assertEqual(s['CORS_ALLOWED_ORIGINS'], ['http://localhost:5173', 'http://127.0.0.1:5173'])
        self.assertTrue(s['media_root'].replace('\\', '/').endswith('backend/media'))
        self.assertIs(s['SECURE_SSL_REDIRECT'], False)  # Django default; prod sozlamalari lokalda yoqilmaydi
        self.assertIs(s['SESSION_COOKIE_SECURE'], False)


class ProdModeTests(SimpleTestCase):
    def test_missing_secret_key_fails(self):
        code, err = load_settings(DJANGO_DEBUG='0')
        self.assertNotEqual(code, 0)
        self.assertIn('DJANGO_SECRET_KEY', err)

    def test_insecure_secret_key_fails(self):
        code, err = load_settings(DJANGO_DEBUG='0', DJANGO_SECRET_KEY='django-insecure-abc')
        self.assertNotEqual(code, 0)
        self.assertIn('ImproperlyConfigured', err)

    def test_env_lists_and_https(self):
        code, s = load_settings(
            **PROD,
            DJANGO_ALLOWED_HOSTS='api.example.com, www.example.com',
            DJANGO_CSRF_TRUSTED_ORIGINS='https://api.example.com',
            DJANGO_CORS_ALLOWED_ORIGINS='https://app.example.com',
            DJANGO_SECURE_SSL_REDIRECT='1', DJANGO_SECURE_HSTS_SECONDS='300', DJANGO_BEHIND_PROXY='1',
        )
        self.assertEqual(code, 0, s)
        self.assertEqual(s['ALLOWED_HOSTS'], ['api.example.com', 'www.example.com'])
        self.assertEqual(s['CSRF_TRUSTED_ORIGINS'], ['https://api.example.com'])
        self.assertEqual(s['CORS_ALLOWED_ORIGINS'], ['https://app.example.com'])
        self.assertIs(s['SESSION_COOKIE_SECURE'], True)
        self.assertIs(s['CSRF_COOKIE_SECURE'], True)
        self.assertIs(s['SECURE_SSL_REDIRECT'], True)
        self.assertEqual(s['SECURE_HSTS_SECONDS'], 300)
        self.assertEqual(s['SECURE_PROXY_SSL_HEADER'], ['HTTP_X_FORWARDED_PROTO', 'https'])
        self.assertEqual(s['NUM_PROXIES'], 1)
        self.assertIs(s['SERVE_MEDIA'], False)

    def test_render_hostname_added_to_allowed_hosts(self):
        code, s = load_settings(**PROD, DJANGO_ALLOWED_HOSTS='a.com', RENDER_EXTERNAL_HOSTNAME='bm.onrender.com')
        self.assertEqual(code, 0, s)
        self.assertEqual(s['ALLOWED_HOSTS'], ['a.com', 'bm.onrender.com'])

    def test_database_url_selects_postgres(self):
        code, s = load_settings(**PROD, DATABASE_URL='postgres://u:p@h:5432/db?sslmode=require')
        self.assertEqual(code, 0, s)
        self.assertEqual(s['engine'], 'django.db.backends.postgresql')

    def test_media_root_and_serve_media_env(self):
        code, s = load_settings(**PROD, DJANGO_MEDIA_ROOT='/var/data/media', DJANGO_SERVE_MEDIA='1')
        self.assertEqual(code, 0, s)
        self.assertEqual(s['media_root'].replace('\\', '/').split(':')[-1], '/var/data/media')
        self.assertIs(s['SERVE_MEDIA'], True)


class ServeMediaTests(SimpleTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        root = Path(self.tmp.name)
        (root / 'avatars').mkdir()
        (root / 'avatars' / 'a.png').write_bytes(b'\x89PNG\r\n\x1a\n')
        (root / 'avatars' / 'evil.html').write_text('<script>alert(1)</script>')
        (root / 'avatars' / 'evil.svg').write_text('<svg onload="alert(1)"/>')
        self.rf = RequestFactory()

    def get(self, path, method='get'):
        return serve_media(getattr(self.rf, method)('/media/' + path), path, document_root=self.tmp.name)

    def test_image_served_with_headers(self):
        resp = self.get('avatars/a.png')
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp['X-Content-Type-Options'], 'nosniff')
        self.assertIn('max-age', resp['Cache-Control'])
        resp.close()

    def test_non_image_and_traversal_and_missing_rejected(self):
        for bad in ('avatars/evil.html', 'avatars/evil.svg', 'avatars/', '../settings.py', 'avatars/nope.png'):
            with self.assertRaises(Http404, msg=bad):
                self.get(bad)

    def test_post_not_allowed(self):
        self.assertEqual(self.get('avatars/a.png', method='post').status_code, 405)


class HealthzTests(SimpleTestCase):
    def test_healthz_ok_without_auth(self):
        resp = self.client.get('/healthz')
        self.assertEqual((resp.status_code, resp.content), (200, b'ok'))


class EnsureAdminTests(TestCase):
    def run_cmd(self, **env):
        env = {'BM_ADMIN_USERNAME': '', 'BM_ADMIN_PASSWORD': '', **env}
        out = StringIO()
        with mock.patch.dict(os.environ, env):
            call_command('ensure_admin', stdout=out)
        return out.getvalue()

    def test_skipped_without_env(self):
        self.run_cmd()
        self.assertFalse(get_user_model().objects.exists())

    def test_creates_admin_with_forced_password_change(self):
        self.run_cmd(BM_ADMIN_USERNAME='boss', BM_ADMIN_PASSWORD='Zq9-long-Pass-47')
        u = get_user_model().objects.get(username='boss')
        self.assertEqual(u.role, 'admin')
        self.assertTrue(u.is_staff and u.is_superuser and u.must_change_password)
        self.assertTrue(u.check_password('Zq9-long-Pass-47'))

    def test_existing_admin_password_never_overwritten(self):
        User = get_user_model()
        User.objects.create_user('boss', password='old-Pass-123x', role='admin')
        self.run_cmd(BM_ADMIN_USERNAME='Boss', BM_ADMIN_PASSWORD='Zq9-long-Pass-47')
        self.assertTrue(User.objects.get(username='boss').check_password('old-Pass-123x'))

    def test_existing_non_admin_not_promoted(self):
        User = get_user_model()
        User.objects.create_user('stud', password='old-Pass-123x', role='student')
        with self.assertRaises(CommandError):
            self.run_cmd(BM_ADMIN_USERNAME='stud', BM_ADMIN_PASSWORD='Zq9-long-Pass-47')
        self.assertEqual(User.objects.get(username='stud').role, 'student')

    def test_weak_password_rejected(self):
        with self.assertRaises(CommandError):
            self.run_cmd(BM_ADMIN_USERNAME='boss', BM_ADMIN_PASSWORD='12345678')
        self.assertFalse(get_user_model().objects.exists())


class ResetPasswordsTests(TestCase):
    def run_cmd(self, **env):
        env = {'BM_RESET_USERS': '', 'BM_RESET_PASSWORD': '', **env}
        out = StringIO()
        with mock.patch.dict(os.environ, env):
            call_command('reset_passwords', stdout=out, stderr=StringIO())
        return out.getvalue()

    def test_skipped_without_env(self):
        User = get_user_model()
        User.objects.create_user('boss', password='old-Pass-123x', role='admin')
        self.run_cmd()
        self.assertTrue(User.objects.get(username='boss').check_password('old-Pass-123x'))

    def test_resets_listed_users_and_forces_change(self):
        User = get_user_model()
        User.objects.create_user('boss', password='old-Pass-123x', role='admin')
        User.objects.create_user('teach', password='old-Pass-456y', role='teacher')
        User.objects.create_user('other', password='old-Pass-789z', role='student')
        self.run_cmd(BM_RESET_USERS='Boss, teach, ghost', BM_RESET_PASSWORD='Zq9-long-Pass-47')
        for name in ('boss', 'teach'):
            u = User.objects.get(username=name)
            self.assertTrue(u.check_password('Zq9-long-Pass-47'))
            self.assertTrue(u.must_change_password)
        self.assertTrue(User.objects.get(username='other').check_password('old-Pass-789z'))

    def test_weak_password_rejected(self):
        User = get_user_model()
        User.objects.create_user('boss', password='old-Pass-123x', role='admin')
        with self.assertRaises(CommandError):
            self.run_cmd(BM_RESET_USERS='boss', BM_RESET_PASSWORD='12345678')
        self.assertTrue(User.objects.get(username='boss').check_password('old-Pass-123x'))
