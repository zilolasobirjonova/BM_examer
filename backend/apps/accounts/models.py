from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

GRADE_MIN, GRADE_MAX = 1, 11  # maktab sinf darajalari (1-11)
# Til darajalari (tartib bilan; pastdan yuqoriga). '' = tanlanmagan.
LANGUAGE_LEVELS = ('A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1')
LANGUAGE_LEVEL_CHOICES = [('', 'Tanlanmagan'), *[(lv, lv) for lv in LANGUAGE_LEVELS]]
LANGUAGE_LEVEL_ERROR = f"Til darajasi quyidagilardan biri bo'lishi kerak: {', '.join(LANGUAGE_LEVELS)} (yoki bo'sh)."
GRADE_ERROR = "Sinf darajasi 1 dan 11 gacha butun son bo'lishi kerak."


class User(AbstractUser):
    class Role(models.TextChoices):
        ADMIN = 'admin', 'Admin'
        TEACHER = 'teacher', 'Teacher'
        STUDENT = 'student', 'Student'

    class TeacherRequest(models.TextChoices):
        NONE = '', "Yo'q"
        PENDING = 'pending', 'Kutilmoqda'
        REJECTED = 'rejected', 'Rad etilgan'

    role = models.CharField(max_length=10, choices=Role.choices, default=Role.STUDENT)
    # O'qituvchi bo'lish so'rovi: ommaviy ro'yxatdan o'tishda 'teacher' tanlansa student + pending; admin tasdiqlaydi
    teacher_request = models.CharField(
        max_length=10, choices=TeacherRequest.choices, default=TeacherRequest.NONE, blank=True
    )
    avatar = models.ImageField(upload_to='avatars/', blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    # Vaqtinchalik parol bilan kirgan foydalanuvchi keyingi so'rovlarda yangi parol qo'yishga MAJBUR
    # (autentifikatsiya qatlamida: apps/accounts/authentication.py). Mavjud foydalanuvchilar uchun False.
    must_change_password = models.BooleanField(default=False)
    # Parolni kim va qachon tiklagani izi (parolning o'zi hech qayerda saqlanmaydi)
    password_reset_at = models.DateTimeField(null=True, blank=True)
    password_reset_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name='+'
    )
    # Sinf darajasi (1-11): faqat role='student' uchun ma'noli (save() boshqa rolda None qiladi);
    # o'quvchi o'zi tanlaydi. Darajali testlar (Test.grade_levels) faqat mos darajadagi o'quvchiga ko'rinadi;
    # None -> darajali testlar ko'rinmaydi.
    grade_level = models.PositiveSmallIntegerField(
        null=True, blank=True, validators=[MinValueValidator(GRADE_MIN), MaxValueValidator(GRADE_MAX)],
    )
    # Til darajalari (A1..C1; '' = tanlanmagan): faqat role='student' uchun ma'noli (save() boshqa rolda tozalaydi).
    # Til darajali testlar (Test.language_level) faqat shu tildagi darajasi testnikiga TENG o'quvchiga ko'rinadi.
    english_level = models.CharField(max_length=3, blank=True, default='', choices=LANGUAGE_LEVEL_CHOICES)
    russian_level = models.CharField(max_length=3, blank=True, default='', choices=LANGUAGE_LEVEL_CHOICES)

    class Meta(AbstractUser.Meta):
        constraints = [
            # Katta-kichik harfsiz unikal ('ali' va 'Ali' bir xil akkaunt deb hisoblanadi)
            models.UniqueConstraint(Lower('username'), name='user_username_ci_unique'),
            models.UniqueConstraint(
                Lower('email'), condition=~Q(email=''), name='user_email_ci_unique'
            ),
            models.CheckConstraint(
                condition=Q(grade_level__isnull=True) | Q(grade_level__gte=GRADE_MIN, grade_level__lte=GRADE_MAX),
                name='user_grade_level_1_11',
            ),
        ]

    def save(self, *args, **kwargs):
        # Daraja faqat o'quvchiga tegishli: admin/o'qituvchi (yoki rol o'zgarganda) None bo'ladi
        if self.role != self.Role.STUDENT and self.grade_level is not None:
            self.grade_level = None
            fields = kwargs.get('update_fields')
            if fields is not None and 'grade_level' not in fields:
                kwargs['update_fields'] = [*fields, 'grade_level']
        if self.role != self.Role.STUDENT:  # til darajalari ham faqat o'quvchiga tegishli
            cleared = [f for f in ('english_level', 'russian_level') if getattr(self, f)]
            for f in cleared:
                setattr(self, f, '')
            fields = kwargs.get('update_fields')
            if cleared and fields is not None:
                kwargs['update_fields'] = [*fields, *(f for f in cleared if f not in fields)]
        super().save(*args, **kwargs)

    def __str__(self):
        return f'{self.username} ({self.role})'
