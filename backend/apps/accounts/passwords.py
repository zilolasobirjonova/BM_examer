"""Vaqtinchalik parollar: generatsiya, tiklash va sessiyalarni uzish.

Xavfsizlik: ochiq parol FAQAT shu funksiyalarning qaytarish qiymatida bo'ladi — hech qayerda log qilinmaydi,
DB/admin/bildirishnomada saqlanmaydi (DB'da faqat hash).
"""
import secrets

from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken

TEMP_PASSWORD_LENGTH = 10
# Chalkash belgilarsiz: 0/O, 1/l/I yo'q
UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
LOWER = 'abcdefghijkmnpqrstuvwxyz'
DIGITS = '23456789'
ALPHABET = UPPER + LOWER + DIGITS
_RNG = secrets.SystemRandom()


def _candidate():
    chars = [secrets.choice(UPPER), secrets.choice(LOWER), secrets.choice(DIGITS)]
    chars += [secrets.choice(ALPHABET) for _ in range(TEMP_PASSWORD_LENGTH - 3)]
    _RNG.shuffle(chars)
    return ''.join(chars)


def generate_temp_password(user=None):
    """Kriptografik xavfsiz (secrets) 10 belgili parol: kamida 1 katta, 1 kichik harf, 1 raqam;
    Django parol validatorlaridan o'tmaguncha qayta generatsiya qilinadi (amalda deyarli hech qachon kerak emas)."""
    for _ in range(50):
        password = _candidate()
        try:
            validate_password(password, user=user)
        except DjangoValidationError:
            continue
        return password
    raise RuntimeError('Vaqtinchalik parol generatsiya qilib bo\'lmadi.')  # amalda yetib bo'lmaydi


def revoke_user_tokens(user):
    """Foydalanuvchining BARCHA refresh tokenlarini blacklist qiladi (bitta bulk so'rov)."""
    already = BlacklistedToken.objects.filter(token__user=user).values('token_id')
    BlacklistedToken.objects.bulk_create(
        [BlacklistedToken(token=t) for t in OutstandingToken.objects.filter(user=user).exclude(pk__in=already)],
        ignore_conflicts=True,
    )


def reset_user_password(user, actor):
    """Vaqtinchalik parol beradi, majburiy almashtirishni yoqadi, eski sessiyalarni uzadi. Ochiq parolni qaytaradi."""
    temp = generate_temp_password(user)
    hashed = make_password(temp)  # qimmat hash tranzaksiyadan (yozish qulfidan) TASHQARIDA
    with transaction.atomic():
        user.password = hashed
        user.must_change_password = True
        user.password_reset_at = timezone.now()
        user.password_reset_by = actor
        user.save(update_fields=['password', 'must_change_password', 'password_reset_at', 'password_reset_by'])
        revoke_user_tokens(user)
    return temp
