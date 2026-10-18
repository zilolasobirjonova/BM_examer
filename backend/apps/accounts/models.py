from django.contrib.auth.models import AbstractUser
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower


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

    class Meta(AbstractUser.Meta):
        constraints = [
            # Katta-kichik harfsiz unikal ('ali' va 'Ali' bir xil akkaunt deb hisoblanadi)
            models.UniqueConstraint(Lower('username'), name='user_username_ci_unique'),
            models.UniqueConstraint(
                Lower('email'), condition=~Q(email=''), name='user_email_ci_unique'
            ),
        ]

    def __str__(self):
        return f'{self.username} ({self.role})'
