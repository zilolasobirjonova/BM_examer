from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

MAX_PER_USER = 200  # har foydalanuvchida saqlanadigan bildirishnomalar soni (ortiqchasi eng eskilaridan o'chadi)


def validate_internal_link(value):
    """Faqat frontend ichki yo'li: '/' bilan boshlanadi; '//' (protokolsiz tashqi havola), '\\' va '://' yo'q."""
    if value and (not value.startswith('/') or value.startswith('//') or '\\' in value or '://' in value):
        raise ValidationError("Havola faqat '/' bilan boshlanuvchi ichki yo'l bo'lishi kerak.", code='invalid_link')


class Notification(models.Model):
    class Kind(models.TextChoices):
        TEACHER_REQUEST_APPROVED = 'teacher_request_approved', 'Teacher request approved'
        TEACHER_REQUEST_REJECTED = 'teacher_request_rejected', 'Teacher request rejected'
        TEACHER_REQUEST_NEW = 'teacher_request_new', 'New teacher request (for admins)'
        ANSWERS_REVEALED = 'answers_revealed', 'Answers revealed'
        TEST_ASSIGNED = 'test_assigned', 'Test assigned'
        CLASS_ADDED = 'class_added', 'Added to class'

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='notifications'
    )
    kind = models.CharField(max_length=40, choices=Kind.choices)
    title = models.CharField(max_length=200)
    body = models.CharField(max_length=500, blank=True)
    link = models.CharField(max_length=200, blank=True, validators=[validate_internal_link])
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [
            models.Index(fields=['user', 'is_read', '-created_at'], name='notif_user_read_created_idx'),
        ]

    def __str__(self):
        return f'{self.user_id}: {self.title}'
