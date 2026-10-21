"""backup_db va cleanup_media buyruqlari (SQLite; tmp papkalarda, dev bazaga tegmaydi)."""
import io
import os
import sqlite3
import tempfile
import time
from pathlib import Path
from unittest import mock

from django.core.files.base import ContentFile
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection
from django.test import SimpleTestCase, TestCase, override_settings

from apps.accounts.management.commands import backup_db
from apps.accounts.management.commands.cleanup_media import find_orphans
from apps.accounts.testing import add_question, make_test, make_user

PG = {
    'HOST': 'h', 'PORT': '5432', 'USER': 'u', 'PASSWORD': 'sup3r-secret', 'NAME': 'db',
    'OPTIONS': {'sslmode': 'require'},
}


def run(cmd, *args):
    out = io.StringIO()
    call_command(cmd, *args, stdout=out, stderr=io.StringIO())
    return out.getvalue()


class BackupSqliteTests(SimpleTestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.src = Path(self.tmp.name) / 'src.sqlite3'
        con = sqlite3.connect(self.src)
        con.execute('PRAGMA journal_mode=WAL')
        con.execute('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)')
        con.executemany('INSERT INTO t (v) VALUES (?)', [(f'row{i}',) for i in range(25)])
        con.commit()
        con.close()
        self.out = Path(self.tmp.name) / 'bk'
        patcher = mock.patch.dict(connection.settings_dict, {'NAME': str(self.src)})
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_creates_openable_copy_with_same_rows(self):
        text = run('backup_db', '--output-dir', str(self.out))
        files = list(self.out.glob('db-*.sqlite3'))
        self.assertEqual(len(files), 1)
        self.assertRegex(files[0].name, r'^db-\d{8}-\d{6}\.sqlite3$')
        self.assertIn(str(files[0]), text)
        con = sqlite3.connect(files[0])
        self.assertEqual(con.execute('SELECT COUNT(*) FROM t').fetchone()[0], 25)
        self.assertEqual(con.execute('PRAGMA integrity_check').fetchone()[0], 'ok')
        con.close()

    def test_keep_removes_oldest_only_matching_pattern(self):
        self.out.mkdir()
        for stamp in ('20200101-000001', '20200101-000002', '20200101-000003'):
            (self.out / f'db-{stamp}.sqlite3').write_bytes(b'x')
        (self.out / 'notes.txt').write_text('keep me')
        (self.out / 'db-manual.sqlite3').write_bytes(b'x')  # naqshga mos emas -> tegilmaydi
        run('backup_db', '--output-dir', str(self.out), '--keep', '2')
        names = sorted(p.name for p in self.out.iterdir())
        self.assertNotIn('db-20200101-000001.sqlite3', names)
        self.assertNotIn('db-20200101-000002.sqlite3', names)
        self.assertIn('db-20200101-000003.sqlite3', names)
        self.assertIn('notes.txt', names)
        self.assertIn('db-manual.sqlite3', names)
        self.assertEqual(len([n for n in names if backup_db.SQLITE_PATTERN.match(n)]), 2)

    def test_invalid_keep(self):
        for bad in ('0', '-3'):
            with self.assertRaises(CommandError):
                run('backup_db', '--output-dir', str(self.out), '--keep', bad)
        self.assertFalse(self.out.exists())

    def test_non_integer_keep(self):
        with self.assertRaises(CommandError):
            run('backup_db', '--keep', 'abc')


class BackupPostgresTests(SimpleTestCase):
    def test_password_only_in_env(self):
        cmd, env = backup_db._pg_dump_cmd_env(PG)
        self.assertNotIn('sup3r-secret', ' '.join(cmd))
        self.assertEqual(env['PGPASSWORD'], 'sup3r-secret')
        self.assertEqual(env['PGSSLMODE'], 'require')
        self.assertEqual(cmd[:2], ['pg_dump', '-Fc'])

    def test_missing_pg_dump_clear_error(self):
        with tempfile.TemporaryDirectory() as tmp, \
                mock.patch.object(connection, 'vendor', 'postgresql'), \
                mock.patch.dict(connection.settings_dict, PG), \
                mock.patch.object(backup_db.shutil, 'which', return_value=None):
            with self.assertRaisesMessage(CommandError, 'pg_dump topilmadi'):
                run('backup_db', '--output-dir', tmp)

    def test_pg_dump_failure_reported_and_nothing_left(self):
        failed = mock.Mock(returncode=1, stderr='boom')
        with tempfile.TemporaryDirectory() as tmp, \
                mock.patch.object(connection, 'vendor', 'postgresql'), \
                mock.patch.dict(connection.settings_dict, PG), \
                mock.patch.object(backup_db.shutil, 'which', return_value='/usr/bin/pg_dump'), \
                mock.patch.object(backup_db.subprocess, 'run', return_value=failed) as m:
            with self.assertRaisesMessage(CommandError, 'boom'):
                run('backup_db', '--output-dir', tmp)
            self.assertEqual(list(Path(tmp).iterdir()), [])
            self.assertNotIn('sup3r-secret', ' '.join(m.call_args.args[0]))

    def test_pg_dump_success_creates_pgdump_name(self):
        def fake_run(cmd, **kw):
            Path(cmd[cmd.index('-f') + 1]).write_bytes(b'PGDMP')
            return mock.Mock(returncode=0, stderr='')

        with tempfile.TemporaryDirectory() as tmp, \
                mock.patch.object(connection, 'vendor', 'postgresql'), \
                mock.patch.dict(connection.settings_dict, PG), \
                mock.patch.object(backup_db.shutil, 'which', return_value='/usr/bin/pg_dump'), \
                mock.patch.object(backup_db.subprocess, 'run', side_effect=fake_run):
            run('backup_db', '--output-dir', tmp)
            self.assertEqual(len(list(Path(tmp).glob('db-*.pgdump'))), 1)


class CleanupMediaTests(TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        p = override_settings(MEDIA_ROOT=str(self.root))
        p.enable()
        self.addCleanup(p.disable)

    def make(self, rel, age_hours=48, data=b'img'):
        f = self.root / rel
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(data)
        ts = time.time() - age_hours * 3600
        os.utime(f, (ts, ts))
        return f

    def age(self, path, hours=99):
        ts = time.time() - hours * 3600
        os.utime(path, (ts, ts))

    def test_orphans_deleted_referenced_and_young_kept(self):
        teacher = make_user('t', role='teacher')
        q = add_question(make_test(teacher))
        q.image.save('used.png', ContentFile(b'used'), save=True)
        used = self.root / q.image.name
        self.age(used)
        user = make_user('s')
        user.avatar.save('av.png', ContentFile(b'av'), save=True)
        self.age(self.root / user.avatar.name)
        orphan = self.make('questions/orphan.png', data=b'12345')
        young = self.make('avatars/new.png', age_hours=1)
        text = run('cleanup_media')
        self.assertFalse(orphan.exists())
        self.assertTrue(young.exists())
        self.assertTrue(used.exists())
        self.assertTrue((self.root / user.avatar.name).exists())
        self.assertIn('1 ta fayl, 5 bayt', text)

    def test_dry_run_deletes_nothing(self):
        orphan = self.make('questions/o.png')
        text = run('cleanup_media', '--dry-run')
        self.assertTrue(orphan.exists())
        self.assertIn('Dry-run: 1', text)
        self.assertIn('questions/o.png', text)

    def test_min_age_zero_removes_young(self):
        young = self.make('avatars/y.png', age_hours=0)
        run('cleanup_media', '--min-age-hours', '0')
        self.assertFalse(young.exists())

    def test_negative_age_rejected(self):
        with self.assertRaises(CommandError):
            run('cleanup_media', '--min-age-hours', '-1')

    def test_missing_media_root_ok(self):
        with override_settings(MEDIA_ROOT=str(self.root / 'nope')):
            self.assertIn('0 ta fayl', run('cleanup_media'))

    def test_symlink_and_outside_untouched(self):
        outside_dir = tempfile.TemporaryDirectory()
        self.addCleanup(outside_dir.cleanup)
        target = Path(outside_dir.name) / 'secret.txt'
        target.write_text('do not delete')
        self.age(target)
        try:
            os.symlink(target, self.root / 'link.txt')
            os.symlink(outside_dir.name, self.root / 'dirlink', target_is_directory=True)
        except (OSError, NotImplementedError):
            self.skipTest("Symlink yaratib bo'lmadi (Windows ruxsati)")
        run('cleanup_media', '--min-age-hours', '0')
        self.assertTrue(target.exists())
        self.assertTrue((self.root / 'link.txt').is_symlink())
        self.assertEqual(find_orphans(self.root, set(), 0), [])
