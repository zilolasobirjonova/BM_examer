"""manage.py backup_db [--output-dir backups] [--keep 14]

SQLite: sqlite3.Connection.backup() — onlayn va WAL-xavfsiz (oddiy fayl nusxalash
WAL rejimida buzuq nusxa berishi mumkin).
PostgreSQL: pg_dump (custom format, -Fc). Parol buyruq satriga YOZILMAYDI, PGPASSWORD env orqali beriladi.
"""
import os
import re
import shutil
import sqlite3
import subprocess
from datetime import datetime
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection

SQLITE_PATTERN = re.compile(r'^db-\d{8}-\d{6}\.sqlite3$')
PG_PATTERN = re.compile(r'^db-\d{8}-\d{6}\.pgdump$')


def prune_backups(directory, keep, pattern):
    """Faqat `pattern` ga mos fayllardan eng yangi `keep` tasini qoldiradi. O'chirilganlar ro'yxatini qaytaradi."""
    files = sorted(
        (p for p in Path(directory).iterdir() if p.is_file() and pattern.match(p.name)), key=lambda p: p.name
    )
    old = files[:-keep] if keep > 0 else files
    for p in old:
        p.unlink()
    return old


def _pg_dump_cmd_env(db):
    """(buyruq, env): parol faqat env'da."""
    cmd = ['pg_dump', '-Fc', '--no-owner']
    if db.get('HOST'):
        cmd += ['-h', db['HOST']]
    if db.get('PORT'):
        cmd += ['-p', str(db['PORT'])]
    if db.get('USER'):
        cmd += ['-U', db['USER']]
    env = dict(os.environ)
    if db.get('PASSWORD'):
        env['PGPASSWORD'] = db['PASSWORD']
    opts = db.get('OPTIONS') or {}
    if opts.get('sslmode'):
        env['PGSSLMODE'] = str(opts['sslmode'])
    return cmd, env


class Command(BaseCommand):
    help = "Bazaning zaxira nusxasini oladi (SQLite: onlayn backup API; PostgreSQL: pg_dump) va eskilarini tozalaydi."

    def add_arguments(self, parser):
        parser.add_argument(
            '--output-dir', default='backups', help="Zaxira papkasi (default: backups, BASE_DIR ga nisbatan)"
        )
        parser.add_argument('--keep', type=int, default=14, help="Eng yangi nechta zaxira saqlansin (default 14, >=1)")

    def handle(self, *args, **opts):
        keep = opts['keep']
        if keep < 1:
            raise CommandError('--keep kamida 1 bo\'lishi kerak.')
        out = Path(opts['output_dir'])
        if not out.is_absolute():
            out = Path(settings.BASE_DIR) / out
        out.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime('%Y%m%d-%H%M%S')
        vendor = connection.vendor
        if vendor == 'sqlite':
            target = out / f'db-{stamp}.sqlite3'
            self._backup_sqlite(target)
            pattern = SQLITE_PATTERN
        elif vendor == 'postgresql':
            target = out / f'db-{stamp}.pgdump'
            self._backup_postgres(target)
            pattern = PG_PATTERN
        else:
            raise CommandError(f"Qo'llab-quvvatlanmaydigan baza: {vendor}")
        size = target.stat().st_size
        self.stdout.write(self.style.SUCCESS(f'Zaxira yaratildi: {target} ({size} bayt)'))
        removed = prune_backups(out, keep, pattern)
        if removed:
            self.stdout.write(f'Eski zaxiralar o\'chirildi: {len(removed)} (saqlanadi: {keep})')

    def _backup_sqlite(self, target):
        src_path = connection.settings_dict['NAME']
        if str(src_path) == ':memory:':
            raise CommandError("Xotiradagi (:memory:) bazani zaxiralab bo'lmaydi.")
        src = sqlite3.connect(str(src_path), timeout=30)
        dst = sqlite3.connect(str(target))
        try:
            src.backup(dst)
        except sqlite3.Error as exc:
            dst.close()
            target.unlink(missing_ok=True)
            raise CommandError(f'SQLite zaxira xatosi: {exc}') from exc
        finally:
            src.close()
            try:
                dst.close()
            except sqlite3.Error:
                pass

    def _backup_postgres(self, target):
        if not shutil.which('pg_dump'):
            raise CommandError(
                "pg_dump topilmadi. postgresql-client o'rnating (Debian/Ubuntu: apt install postgresql-client; "
                "Docker: postgres image ichida) va PATH ga qo'shing."
            )
        db = connection.settings_dict
        cmd, env = _pg_dump_cmd_env(db)
        cmd += ['-f', str(target), db['NAME']]
        proc = subprocess.run(cmd, env=env, capture_output=True, text=True)  # noqa: S603
        if proc.returncode != 0:
            target.unlink(missing_ok=True)
            raise CommandError(f'pg_dump xatosi (kod {proc.returncode}): {proc.stderr.strip()[:500]}')
