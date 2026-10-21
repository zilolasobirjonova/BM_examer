"""DATABASE_URL parseri (stdlib, qo'shimcha paketsiz) va DATABASES sozlamasini qurish.

Nima uchun dj-database-url emas: bog'liqlik kamroq; bizga faqat postgres:// kerak. Parser sof funksiya —
settings.py'dan alohida (config/tests.py da real Postgres'siz sinaladi).

Format: postgres://user:pass@host:port/dbname?sslmode=require&conn_max_age=600&conn_health_checks=1
Maxsus belgilar (@ : / # %) parolda foizli kodlanadi (masalan p@ss -> p%40ss) va unquote qilinadi.
"""
from pathlib import Path
from urllib.parse import parse_qsl, unquote, urlsplit

_PG_SCHEMES = ('postgres', 'postgresql', 'pgsql')
_TRUE = ('1', 'true', 'yes', 'on')

SQLITE_OPTIONS = {
    # Parallel so'rovlarda (start/submit, select_for_update) SQLite "database is locked" (500) bermasligi uchun:
    # IMMEDIATE — tranzaksiya boshida yozish qulfi olinadi va timeout davomida KUTILADI (o'qishdan yozishga
    # "ko'tarilish" deadlock'i yo'q); WAL — o'quvchilar o'qishi yozuvni bloklamaydi.
    'transaction_mode': 'IMMEDIATE',
    'timeout': 20,
    'init_command': 'PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;',
}


class DatabaseUrlError(ValueError):
    pass


def parse_database_url(url):
    """postgres:// URL -> Django DATABASES['default'] lug'ati. Noto'g'ri bo'lsa DatabaseUrlError."""
    parts = urlsplit(url.strip())
    if parts.scheme.lower() not in _PG_SCHEMES:
        raise DatabaseUrlError(
            f"DATABASE_URL faqat postgres:// yoki postgresql:// sxemasini qo'llaydi (berilgan: '{parts.scheme}')."
        )
    name = unquote(parts.path[1:]) if parts.path.startswith('/') else ''
    if not name or '/' in name:
        raise DatabaseUrlError("DATABASE_URL da baza nomi yo'q (postgres://user:pass@host:5432/dbname).")
    try:
        port = parts.port  # noto'g'ri port (masalan 'abc') ValueError beradi
    except ValueError:
        raise DatabaseUrlError("DATABASE_URL dagi port noto'g'ri.") from None

    cfg = {
        'ENGINE': 'django.db.backends.postgresql',
        'NAME': name,
        'USER': unquote(parts.username or ''),
        'PASSWORD': unquote(parts.password or ''),
        'HOST': unquote(parts.hostname or ''),
        'PORT': str(port) if port else '',
    }
    options = {}
    for key, value in parse_qsl(parts.query, keep_blank_values=False):
        key_l = key.lower()
        if key_l == 'conn_max_age':
            try:
                cfg['CONN_MAX_AGE'] = int(value)
            except ValueError:
                raise DatabaseUrlError('conn_max_age butun son bo\'lishi kerak.') from None
        elif key_l == 'conn_health_checks':
            cfg['CONN_HEALTH_CHECKS'] = value.lower() in _TRUE
        else:
            options[key] = value  # sslmode, connect_timeout, sslrootcert, ... -> libpq parametrlari
    if options:
        cfg['OPTIONS'] = options
    return cfg


def build_databases(environ, base_dir):
    """DATABASE_URL bo'lsa Postgres, bo'lmasa SQLite (mavjud IMMEDIATE/WAL sozlamasi bilan)."""
    url = (environ.get('DATABASE_URL') or '').strip()
    if url:
        cfg = parse_database_url(url)
        # Postgres'da ulanishni qayta ishlatish default (600 s): har so'rovda yangi ulanish ochilmasin.
        cfg.setdefault('CONN_MAX_AGE', 600)
        cfg.setdefault('CONN_HEALTH_CHECKS', True)
        return {'default': cfg}
    return {
        'default': {
            'ENGINE': 'django.db.backends.sqlite3',
            'NAME': Path(base_dir) / 'db.sqlite3',
            'OPTIONS': dict(SQLITE_OPTIONS),
        }
    }
