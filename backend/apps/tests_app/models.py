from decimal import Decimal

from django.conf import settings
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models

from apps.accounts.models import GRADE_MAX, GRADE_MIN, LANGUAGE_LEVELS  # noqa: F401 (LANGUAGE_LEVELS qayta eksport)

from .utils import generate_test_code

POINTS_MIN, POINTS_MAX = Decimal('0.1'), Decimal('100')  # savol ballari chegarasi (kasr ball)

# Til testlari: Test.language ('' | en | ru); Test.language_level va User.english_level/russian_level uchun
# daraja ro'yxati (LANGUAGE_LEVELS, accounts.models'da) — tartib muhim (pastdan yuqoriga); '' = belgilanmagan.
LANGUAGES = ('en', 'ru')


class Difficulty(models.TextChoices):
    EASY = 'easy', 'Easy'
    MEDIUM = 'medium', 'Medium'
    HARD = 'hard', 'Hard'


class Test(models.Model):
    class Status(models.TextChoices):
        DRAFT = 'draft', 'Draft'
        ACTIVE = 'active', 'Active'
        COMPLETED = 'completed', 'Completed'

    class ShowResults(models.TextChoices):
        SCORE_ONLY = 'score_only', 'Score only'
        CORRECT_ANSWERS = 'correct_answers', 'Correct answers'
        DETAILED = 'detailed', 'Detailed'

    class Access(models.TextChoices):
        CODE = 'code', 'Code'  # hammaga (test kodi bilan)
        CLASSES = 'classes', 'Classes'  # faqat tayinlangan sinflar o'quvchilariga

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    subject = models.ForeignKey('subjects.Subject', on_delete=models.PROTECT, related_name='tests')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='created_tests'
    )
    test_code = models.CharField(max_length=12, unique=True, editable=False)
    duration_minutes = models.PositiveIntegerField(default=30)
    difficulty = models.CharField(max_length=10, choices=Difficulty.choices, default=Difficulty.MEDIUM)
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.DRAFT)
    # Standart YOQILGAN: har bir urinishga o'z tartibi (urinish id'siga bog'liq, davom ettirganda o'zgarmaydi) —
    # o'quvchilar bir-biridan ko'chira olmasligi uchun (results.services.attempt_questions).
    shuffle_questions = models.BooleanField(default=True)
    shuffle_choices = models.BooleanField(default=True)
    max_attempts = models.PositiveIntegerField(default=1, help_text='0 = cheksiz')
    show_results = models.CharField(
        max_length=20, choices=ShowResults.choices, default=ShowResults.SCORE_ONLY
    )
    # To'liq ekran HAR DOIM majburiy (UI da; serializerda read-only). Maydon API kontrakti uchun saqlangan.
    require_fullscreen = models.BooleanField(default=True)
    # Til testi: language ('' | en | ru) va language_level ('' | A1..C1). language_level berilsa language shart.
    # Daraja bo'lsa test faqat shu tildagi darajasi TENG o'quvchiga ko'rinadi (views.student_visible_q).
    language = models.CharField(
        max_length=2, blank=True, default='', choices=[('', "Yo'q"), ('en', 'English'), ('ru', 'Russian')],
    )
    language_level = models.CharField(
        max_length=3, blank=True, default='', choices=[('', "Yo'q"), *[(lv, lv) for lv in LANGUAGE_LEVELS]],
    )
    # Explicit maydon: sinf o'chirilsa/ajratilsa test tasodifan hammaga ochilib qolmasligi uchun
    access = models.CharField(max_length=10, choices=Access.choices, default=Access.CODE)
    assigned_classes = models.ManyToManyField('classes.SchoolClass', blank=True, related_name='tests')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.CheckConstraint(condition=models.Q(duration_minutes__gte=1), name='test_duration_gte_1'),
            # language_level berilsa language ham shart
            models.CheckConstraint(
                condition=models.Q(language_level='') | ~models.Q(language=''),
                name='test_language_level_needs_language',
            ),
        ]

    def save(self, *args, **kwargs):
        if not self.test_code:
            self.test_code = generate_test_code()
        super().save(*args, **kwargs)

    def grade_level_list(self):
        """Belgilangan sinf darajalari (saralangan). `grade_rows` prefetch qilingan bo'lsa qo'shimcha so'rov yo'q."""
        return sorted(r.level for r in self.grade_rows.all())

    def __str__(self):
        return f'{self.title} [{self.test_code}]'


class TestGradeLevel(models.Model):
    """Testga belgilangan sinf darajasi (1-11). Testda qatorlar BO'SH bo'lsa — darajaga cheklanmagan."""

    test = models.ForeignKey(Test, on_delete=models.CASCADE, related_name='grade_rows')
    level = models.PositiveSmallIntegerField(validators=[MinValueValidator(GRADE_MIN), MaxValueValidator(GRADE_MAX)])

    class Meta:
        ordering = ['level']
        constraints = [
            models.UniqueConstraint(fields=['test', 'level'], name='unique_test_grade_level'),
            models.CheckConstraint(
                condition=models.Q(level__gte=GRADE_MIN, level__lte=GRADE_MAX), name='test_grade_level_1_11'
            ),
        ]

    def __str__(self):
        return f'{self.test_id}: {self.level}-sinf'


class Question(models.Model):
    class QuestionType(models.TextChoices):
        SINGLE = 'single', 'Single choice'
        MULTIPLE = 'multiple', 'Multiple choice'
        TRUE_FALSE = 'true_false', 'True/False'
        # Qisqa javob (ochiq): o'quvchi variant tanlamaydi, javobni o'zi yozadi; `accepted_answers` bilan tekshiriladi.
        SHORT_ANSWER = 'short_answer', 'Short answer'

    test = models.ForeignKey(
        Test, on_delete=models.CASCADE, related_name='questions', null=True, blank=True
    )
    bank = models.ForeignKey(
        'question_bank.QuestionBank',
        on_delete=models.CASCADE,
        related_name='questions',
        null=True,
        blank=True,
    )
    question_type = models.CharField(
        max_length=12, choices=QuestionType.choices, default=QuestionType.SINGLE
    )
    text = models.TextField()
    image = models.ImageField(upload_to='questions/', blank=True, null=True)
    has_formula = models.BooleanField(default=False)
    difficulty = models.CharField(max_length=10, choices=Difficulty.choices, default=Difficulty.MEDIUM)
    # KASR BALL: Decimal (float EMAS) — 0.9 / 1.5 / 2.6 kabi ballar yig'indisi aniq chiqishi uchun.
    # Diapazon: 0.1 .. 100, 2 ta kasr belgigacha. JSON'da RAQAM (REST_FRAMEWORK COERCE_DECIMAL_TO_STRING=False).
    points = models.DecimalField(
        max_digits=6, decimal_places=2, default=Decimal('1'),
        validators=[MinValueValidator(POINTS_MIN), MaxValueValidator(POINTS_MAX)],
    )
    # Faqat short_answer uchun: qabul qilinadigan javoblar (1..10 ta, har biri <= 200 belgi). Boshqa turlarda [].
    # O'quvchiga HECH QACHON test jarayonida ochilmaydi (StudentQuestionSerializer'da yo'q).
    accepted_answers = models.JSONField(default=list, blank=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['order', 'id']
        constraints = [
            # Savol aynan bitta egaga tegishli: YOKI test, YOKI bank
            models.CheckConstraint(
                condition=(
                    models.Q(test__isnull=False, bank__isnull=True)
                    | models.Q(test__isnull=True, bank__isnull=False)
                ),
                name='question_test_xor_bank',
            ),
            models.CheckConstraint(condition=models.Q(points__gte=POINTS_MIN), name='question_points_gte_0_1'),
        ]

    def __str__(self):
        return self.text[:50]


class Choice(models.Model):
    question = models.ForeignKey(Question, on_delete=models.CASCADE, related_name='choices')
    text = models.CharField(max_length=500)
    is_correct = models.BooleanField(default=False)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ['order', 'id']

    def __str__(self):
        return self.text[:50]
