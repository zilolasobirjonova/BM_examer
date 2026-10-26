from django.conf import settings
from django.db import models


class SubmitReason(models.TextChoices):
    """Urinish qanday yakunlangani (shaffoflik: o'quvchi ham, o'qituvchi ham ko'radi). '' = eski/noma'lum."""

    MANUAL = 'manual', "Qo'lda topshirildi"
    TIMEOUT = 'timeout', 'Vaqt tugadi'
    LEAVE_LIMIT = 'leave_limit', 'Oynadan chiqdi (avto)'
    TEST_CLOSED = 'test_closed', "Test yakunlandi (o'qituvchi)"


class TestAttempt(models.Model):
    test = models.ForeignKey('tests_app.Test', on_delete=models.CASCADE, related_name='attempts')
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='attempts'
    )
    attempt_number = models.PositiveIntegerField(default=1)
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)
    # Decimal (2 ta kasr belgi): kasr ballar (0.9/1.5/2.6) yig'indisi aniq. JSON'da raqam.
    score = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    total_questions = models.PositiveIntegerField(default=0)
    correct_answers = models.PositiveIntegerField(default=0)
    percentage = models.FloatField(default=0)
    is_completed = models.BooleanField(default=False)
    tab_switches = models.PositiveIntegerField(default=0)
    # Bitta urinish — bitta qurilma: mijoz yuboradigan X-Device-Id (bo'sh = eski/bog'lanmagan urinish)
    device_id = models.CharField(max_length=64, blank=True, default='')
    # urinish boshqa qurilmaga "ko'chirilgan" (takeover) marta soni (teacher/admin uchun signal)
    device_switches = models.PositiveIntegerField(default=0)
    # Yakunlanish sababi: '' (eski urinishlar / hali ochiq) | manual | timeout | leave_limit | test_closed
    submit_reason = models.CharField(max_length=12, choices=SubmitReason.choices, blank=True, default='')
    # Sertifikat tekshiruv kodi (10 belgi, chalkash belgilarsiz): birinchi so'ralganda hosil bo'ladi
    certificate_code = models.CharField(max_length=12, unique=True, null=True, blank=True)

    class Meta:
        ordering = ['-started_at']
        constraints = [
            models.UniqueConstraint(
                fields=['test', 'student', 'attempt_number'], name='unique_attempt_number'
            )
        ]

    def __str__(self):
        return f'{self.student} — {self.test} #{self.attempt_number}'


class Answer(models.Model):
    attempt = models.ForeignKey(TestAttempt, on_delete=models.CASCADE, related_name='answers')
    question = models.ForeignKey('tests_app.Question', on_delete=models.CASCADE, related_name='answers')
    selected_choices = models.ManyToManyField(
        'tests_app.Choice', through='AnswerChoice', related_name='answers', blank=True
    )
    is_correct = models.BooleanField(default=False)
    points_earned = models.DecimalField(max_digits=10, decimal_places=2, default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['attempt', 'question'], name='unique_answer_per_question')
        ]


class AnswerChoice(models.Model):
    answer = models.ForeignKey(Answer, on_delete=models.CASCADE)
    choice = models.ForeignKey('tests_app.Choice', on_delete=models.CASCADE)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['answer', 'choice'], name='unique_answer_choice')
        ]
