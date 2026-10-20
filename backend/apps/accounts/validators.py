import re

from rest_framework import serializers

ALLOWED_IMAGE_FORMATS = {'JPEG', 'PNG', 'GIF', 'WEBP'}
MAX_IMAGE_BYTES = 5 * 1024 * 1024


def validate_image_file(f):
    """Rasm hajmi va formatini tekshiradi (Pillow tekshiruvidan keyin)."""
    if f.size > MAX_IMAGE_BYTES:
        raise serializers.ValidationError('Rasm hajmi 5 MB dan oshmasligi kerak.')
    fmt = getattr(getattr(f, 'image', None), 'format', None)
    if fmt not in ALLOWED_IMAGE_FORMATS:
        raise serializers.ValidationError('Faqat JPEG, PNG, GIF yoki WEBP rasm yuklash mumkin.')
    return f


# Admin/ommaviy yaratishda username formati: 3-30 belgi, lotin harf/raqam/nuqta/pastki chiziq/chiziqcha.
# (Ommaviy ro'yxatdan o'tishdagi RegisterSerializer Django'ning kengroq UnicodeUsernameValidator'ini ishlatadi.)
USERNAME_RE = re.compile(r'[A-Za-z0-9._-]{3,30}')
USERNAME_FORMAT_MESSAGE = (
    "Username 3-30 belgi: faqat lotin harf, raqam, nuqta, pastki chiziq va chiziqcha bo'lishi mumkin."
)


def validate_username_format(value):
    if not USERNAME_RE.fullmatch(value or ''):
        raise serializers.ValidationError(USERNAME_FORMAT_MESSAGE, code='invalid')
    return value
