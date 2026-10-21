"""config/ yordamchilari: DATABASE_URL parseri, DATABASES qurish, Sentry sanitizatsiyasi (real Postgres/Sentry'siz)."""
import logging
from pathlib import Path
from unittest import mock

from django.test import SimpleTestCase

from config import sentry
from config.dburl import DatabaseUrlError, build_databases, parse_database_url


class DatabaseUrlTests(SimpleTestCase):
    def test_full_url(self):
        cfg = parse_database_url('postgres://exam:s3cret@db.example.com:6543/examdb')
        self.assertEqual(cfg['ENGINE'], 'django.db.backends.postgresql')
        self.assertEqual(
            (cfg['NAME'], cfg['USER'], cfg['PASSWORD'], cfg['HOST'], cfg['PORT']),
            ('examdb', 'exam', 's3cret', 'db.example.com', '6543'),
        )
        self.assertNotIn('OPTIONS', cfg)

    def test_postgresql_scheme_and_no_port(self):
        cfg = parse_database_url('postgresql://u:p@localhost/db')
        self.assertEqual((cfg['HOST'], cfg['PORT']), ('localhost', ''))

    def test_special_chars_unquoted(self):
        cfg = parse_database_url('postgres://us%40er:p%40ss%3Aw%2Ford%23%25@h:5432/my%20db')
        self.assertEqual(cfg['USER'], 'us@er')
        self.assertEqual(cfg['PASSWORD'], 'p@ss:w/ord#%')
        self.assertEqual(cfg['NAME'], 'my db')

    def test_query_options(self):
        cfg = parse_database_url(
            'postgres://u:p@h/db?sslmode=require&conn_max_age=120&conn_health_checks=true&connect_timeout=5'
        )
        self.assertEqual(cfg['OPTIONS'], {'sslmode': 'require', 'connect_timeout': '5'})
        self.assertEqual(cfg['CONN_MAX_AGE'], 120)
        self.assertIs(cfg['CONN_HEALTH_CHECKS'], True)

    def test_health_checks_false(self):
        self.assertIs(parse_database_url('postgres://u:p@h/db?conn_health_checks=0')['CONN_HEALTH_CHECKS'], False)

    def test_invalid_urls(self):
        for bad in (
            'mysql://u:p@h/db', 'sqlite:///x.db', 'postgres://u:p@h', 'postgres://u:p@h/', 'postgres://u:p@h:abc/db',
            'postgres://u:p@h/db?conn_max_age=xx', 'just-garbage', 'postgres://u:p@h/a/b',
        ):
            with self.assertRaises(DatabaseUrlError, msg=bad):
                parse_database_url(bad)

    def test_build_postgres_defaults(self):
        cfg = build_databases({'DATABASE_URL': 'postgres://u:p@h:5432/db'}, '/base')['default']
        self.assertEqual(cfg['ENGINE'], 'django.db.backends.postgresql')
        self.assertEqual(cfg['CONN_MAX_AGE'], 600)
        self.assertIs(cfg['CONN_HEALTH_CHECKS'], True)
        self.assertNotIn('transaction_mode', cfg.get('OPTIONS', {}))  # SQLite sozlamalari Postgres'ga tushmaydi

    def test_build_postgres_explicit_conn_max_age_wins(self):
        cfg = build_databases({'DATABASE_URL': 'postgres://u:p@h/db?conn_max_age=0'}, '/b')['default']
        self.assertEqual(cfg['CONN_MAX_AGE'], 0)

    def test_build_sqlite_when_unset_or_blank(self):
        for env in ({}, {'DATABASE_URL': ''}, {'DATABASE_URL': '   '}):
            cfg = build_databases(env, '/base')['default']
            self.assertEqual(cfg['ENGINE'], 'django.db.backends.sqlite3')
            self.assertEqual(cfg['NAME'], Path('/base') / 'db.sqlite3')
            self.assertEqual(cfg['OPTIONS']['transaction_mode'], 'IMMEDIATE')
            self.assertEqual(cfg['OPTIONS']['timeout'], 20)
            self.assertIn('journal_mode=WAL', cfg['OPTIONS']['init_command'])

    def test_sqlite_options_not_shared_between_calls(self):
        a = build_databases({}, '/b')['default']['OPTIONS']
        a['x'] = 1
        self.assertNotIn('x', build_databases({}, '/b')['default']['OPTIONS'])

    def test_live_settings_use_sqlite_in_tests(self):
        from django.conf import settings

        self.assertIn('sqlite3', settings.DATABASES['default']['ENGINE'])


class SentryScrubTests(SimpleTestCase):
    def event(self):
        return {
            'request': {
                'url': 'http://x/api/auth/login/',
                'headers': {'Authorization': 'Bearer abc.def.ghi', 'X-Device-Id': 'dev-1', 'Accept': 'json'},
                'cookies': {'sessionid': 'zzz'},
                'data': {
                    'username': 'ali', 'password': 'P@ssw0rd', 'refresh': 'r.t', 'access': 'a.t',
                    'temporary_password': 'Tmp12345', 'new_password': 'N', 'nested': {'token': 'T', 'ok': 1},
                },
                'query_string': 'x=1',
            },
            'extra': {'api_key': 'K', 'note': 'hello'},
            'breadcrumbs': {'values': [{'data': {'Authorization': 'Bearer q', 'a': 1}}]},
            'message': 'failed with Bearer abc.def.ghi header',
        }

    def test_sensitive_values_redacted(self):
        out = sentry.scrub_event(self.event())
        r = out['request']
        self.assertEqual(r['headers']['Authorization'], sentry.REDACTED)
        self.assertEqual(r['headers']['X-Device-Id'], sentry.REDACTED)
        self.assertEqual(r['headers']['Accept'], 'json')
        for k in ('password', 'refresh', 'access', 'temporary_password', 'new_password'):
            self.assertEqual(r['data'][k], sentry.REDACTED, k)
        self.assertEqual(r['data']['nested'], {'token': sentry.REDACTED, 'ok': 1})
        self.assertEqual(r['data']['username'], 'ali')
        self.assertNotIn('cookies', r)
        self.assertEqual(out['extra'], {'api_key': sentry.REDACTED, 'note': 'hello'})
        self.assertEqual(out['breadcrumbs']['values'][0]['data'], {'Authorization': sentry.REDACTED, 'a': 1})
        self.assertNotIn('abc.def.ghi', out['message'])
        self.assertNotIn('P@ssw0rd', repr(out))
        self.assertNotIn('Tmp12345', repr(out))

    def test_header_pairs_list_form_and_raw_body(self):
        out = sentry.scrub_event({
            'request': {'headers': [['Authorization', 'Bearer x'], ['Host', 'h']], 'data': 'password=abc'}
        })
        self.assertEqual(out['request']['headers'], [['Authorization', sentry.REDACTED], ['Host', 'h']])
        self.assertEqual(out['request']['data'], sentry.REDACTED)

    def test_event_without_request_ok(self):
        self.assertEqual(sentry.scrub_event({'message': 'hi'}), {'message': 'hi'})

    def test_deep_nesting_does_not_crash(self):
        deep = cur = {}
        for _ in range(50):
            cur['n'] = {}
            cur = cur['n']
        sentry.scrub_event({'extra': deep})


class InitSentryTests(SimpleTestCase):
    def test_no_dsn_noop(self):
        self.assertFalse(sentry.init_sentry({}))
        self.assertFalse(sentry.init_sentry({'SENTRY_DSN': '  '}))

    def test_dsn_without_package_warns_not_crashes(self):
        with mock.patch.dict('sys.modules', {'sentry_sdk': None}):
            with self.assertLogs('config.sentry', level=logging.WARNING) as cm:
                self.assertFalse(sentry.init_sentry({'SENTRY_DSN': 'https://k@o.ingest.sentry.io/1'}))
        self.assertIn('sentry-sdk', cm.output[0])
