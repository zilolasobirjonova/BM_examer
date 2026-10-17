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
