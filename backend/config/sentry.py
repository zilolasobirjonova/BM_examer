"""Ixtiyoriy Sentry integratsiyasi: faqat SENTRY_DSN berilsa va sentry-sdk o'rnatilgan bo'lsa ishlaydi.

Sentry'ga parol/token/Authorization/cookie va shu kabi maxfiy qiymatlar KETMASLIGI uchun before_send
(`scrub_event`) butun hodisani (request, extra, breadcrumbs, stacktrace vars) kalit nomi bo'yicha tozalaydi.
scrub_event sentry-sdk'ga bog'liq emas -> paketsiz ham unit test qilinadi.
"""
import logging
import re

logger = logging.getLogger(__name__)

REDACTED = '[Filtered]'

# Kalit nomida shu bo'laklardan biri bo'lsa (kichik harfda) qiymat yashiriladi.
_SENSITIVE_PARTS = (
    'password', 'passwd', 'pwd', 'secret', 'token', 'access', 'refresh', 'authorization', 'cookie',
    'csrf', 'api_key', 'apikey', 'dsn', 'temporary_password', 'device_id', 'credential', 'session',
)
_MAX_DEPTH = 12
_AUTH_IN_TEXT = re.compile(r'(?i)\b(bearer|basic)\s+[A-Za-z0-9._~+/=-]+')


def _is_sensitive(key):
    k = str(key).lower().replace('-', '_')
    return any(part in k for part in _SENSITIVE_PARTS)


def _scrub(value, depth=0):
    if depth > _MAX_DEPTH:
        return REDACTED
    if isinstance(value, dict):
        return {k: (REDACTED if _is_sensitive(k) else _scrub(v, depth + 1)) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        items = list(value)
        # headers [["Authorization", "..."], ...] ko'rinishi
        if (
            len(items) == 2 and isinstance(items[0], str) and _is_sensitive(items[0])
            and not isinstance(items[1], (dict, list, tuple))
        ):
            return [items[0], REDACTED]
        return [_scrub(v, depth + 1) for v in items]
    if isinstance(value, str):
        return _AUTH_IN_TEXT.sub(r'\1 ' + REDACTED, value)
    return value


def scrub_event(event, hint=None):
    """Sentry before_send: maxfiy maydonlarni tozalaydi, request body'sini esa kalitlarigina saqlab qoldiradi."""
    request = event.get('request')
    if isinstance(request, dict):
        # tana o'zi (JSON/form) — kalit bo'yicha tozalanadi; satr bo'lsa (xom tana) butunlay olib tashlanadi
        if isinstance(request.get('data'), str):
            request['data'] = REDACTED
        request.pop('cookies', None)
    return _scrub(event)


def init_sentry(environ):
    """SENTRY_DSN bo'lsa sentry_sdk.init. Qaytaradi: True (yoqildi) / False. Hech qachon yiqilmaydi."""
    dsn = (environ.get('SENTRY_DSN') or '').strip()
    if not dsn:
        return False
    try:
        import sentry_sdk
        from sentry_sdk.integrations.django import DjangoIntegration
    except ImportError:
        logger.warning(
            "SENTRY_DSN berilgan, lekin sentry-sdk o'rnatilmagan: Sentry O'CHIQ. "
            "O'rnating: pip install -r requirements-prod.txt"
        )
        return False
    try:
        rate = float(environ.get('SENTRY_TRACES_SAMPLE_RATE') or 0)
    except ValueError:
        logger.warning("SENTRY_TRACES_SAMPLE_RATE noto'g'ri (son emas) -> 0 ishlatiladi.")
        rate = 0.0
    rate = min(max(rate, 0.0), 1.0)
    try:
        sentry_sdk.init(
            dsn=dsn,
            integrations=[DjangoIntegration()],
            send_default_pii=False,
            traces_sample_rate=rate,
            environment=(environ.get('SENTRY_ENVIRONMENT') or 'production'),
            before_send=scrub_event,
        )
    except Exception:  # noto'g'ri DSN va h.k.: ilova Sentry sababli yiqilmasin
        logger.exception("Sentry init muvaffaqiyatsiz (DSN noto'g'rimi?) -> Sentry o'chiq.")
        return False
    return True
