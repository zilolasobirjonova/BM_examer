"""manage.py ensure_admin: prodda BIRINCHI admin'ni env orqali yaratadi (shell kerak emas).

Nima uchun createsuperuser emas: u role='student' (default) bilan superuser yaratadi, ilova esa
role='admin' ni tekshiradi; Render'ning bepul rejasida shell ham yo'q.
Env: BM_ADMIN_USERNAME, BM_ADMIN_PASSWORD (ixtiyoriy BM_ADMIN_EMAIL).
Xavfsizlik: env yo'q bo'lsa jim o'tadi (start buyrug'ida har safar chaqirish xavfsiz); mavjud
foydalanuvchi PAROLI HECH QACHON o'zgartirilmaydi; parol Django validatorlaridan o'tadi; kirgach
parolni almashtirish majburiy (must_change_password). Admin yaratilgach BM_ADMIN_PASSWORD ni muhitdan o'chiring.
"""
import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "BM_ADMIN_USERNAME/BM_ADMIN_PASSWORD env bo'lsa va shu nomli foydalanuvchi yo'q bo'lsa admin yaratadi."

    def handle(self, *args, **options):
        username = os.environ.get('BM_ADMIN_USERNAME', '').strip()
        password = os.environ.get('BM_ADMIN_PASSWORD', '')
        if not username or not password:
            self.stdout.write('ensure_admin: BM_ADMIN_USERNAME/BM_ADMIN_PASSWORD berilmagan — o\'tkazildi.')
            return
        User = get_user_model()
        existing = User.objects.filter(username__iexact=username).first()
        if existing is not None:
            if existing.role != User.Role.ADMIN:
                raise CommandError(f'"{username}" foydalanuvchisi mavjud, lekin admin emas — tegilmadi.')
            self.stdout.write(f'ensure_admin: "{username}" allaqachon mavjud — o\'zgartirilmadi.')
            return
        email = os.environ.get('BM_ADMIN_EMAIL', '').strip()
        user = User(username=username, email=email, role=User.Role.ADMIN, is_staff=True, is_superuser=True,
                    must_change_password=True)
        try:
            validate_password(password, user)
        except ValidationError as exc:
            raise CommandError('BM_ADMIN_PASSWORD yaroqsiz: ' + ' '.join(exc.messages)) from None
        user.set_password(password)
        user.save()
        self.stdout.write(self.style.SUCCESS(
            f'ensure_admin: admin "{username}" yaratildi (birinchi kirishda parolni almashtiring).'
        ))
