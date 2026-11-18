"""manage.py reset_passwords: BIR MARTALIK parol tiklash (shell kerak emas, masalan Render free'da).

Env: BM_RESET_USERS="user1,user2" va BM_RESET_PASSWORD (vaqtinchalik parol).
Ro'yxatdagi MAVJUD foydalanuvchilarning paroli shu vaqtinchalik parolga almashtiriladi, must_change_password=True
(kirgach yangi parol qo'yish majburiy). Mavjud bo'lmagan username'lar o'tkazib yuboriladi (ogohlantirish bilan).
Env bo'lmasa jim o'tadi. XAVFLI: env qoldirilsa har ishga tushishda parol qayta tiklanadi - ishlatgach
start buyrug'idan va env'dan OLIB TASHLANG.
"""
import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError


class Command(BaseCommand):
    help = "BM_RESET_USERS ro'yxatidagi foydalanuvchilar parolini BM_RESET_PASSWORD ga almashtiradi (bir martalik)."

    def handle(self, *args, **options):
        raw = os.environ.get('BM_RESET_USERS', '')
        password = os.environ.get('BM_RESET_PASSWORD', '')
        usernames = [u.strip() for u in raw.split(',') if u.strip()]
        if not usernames or not password:
            self.stdout.write("reset_passwords: BM_RESET_USERS/BM_RESET_PASSWORD berilmagan: o'tkazildi.")
            return
        User = get_user_model()
        reset = []
        for username in usernames:
            user = User.objects.filter(username__iexact=username).first()
            if user is None:
                self.stderr.write(self.style.WARNING(f'reset_passwords: "{username}" topilmadi: o\'tkazildi.'))
                continue
            try:
                validate_password(password, user)
            except ValidationError as exc:
                raise CommandError('BM_RESET_PASSWORD yaroqsiz: ' + ' '.join(exc.messages)) from None
            user.set_password(password)
            user.must_change_password = True
            user.save(update_fields=['password', 'must_change_password'])
            reset.append(user.username)
        self.stdout.write(self.style.SUCCESS(
            f"reset_passwords: parol tiklandi: {', '.join(reset) or 'hech kim'} (kirgach yangi parol so'raladi)."
        ))
