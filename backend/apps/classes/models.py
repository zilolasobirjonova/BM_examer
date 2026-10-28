from django.conf import settings
from django.db import models
from django.db.models.functions import Lower


class SchoolClass(models.Model):
    """Sinf (guruh): o'qituvchi yaratadi, o'quvchilarni qo'shadi va testni shu sinflarga tayinlaydi."""

    name = models.CharField(max_length=100)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='owned_classes'
    )
    description = models.CharField(max_length=300, blank=True)
    students = models.ManyToManyField(
        settings.AUTH_USER_MODEL, through='ClassMembership', related_name='school_classes', blank=True
    )
    # Avtomatik sinf guruhi belgisi: 1..11 bo'lsa bu guruh shu daraja o'quvchilari uchun tizim yaratgan
    # ("{N}-sinf"); None -> qo'lda yaratilgan sinf (masalan "9-A"), avto-sinxronlash unga TEGMAYDI.
    auto_grade = models.PositiveSmallIntegerField(null=True, blank=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']
        verbose_name_plural = 'school classes'
        constraints = [
            # Bir o'qituvchida nomlar katta-kichik harfsiz takrorlanmaydi
            models.UniqueConstraint(Lower('name'), 'owner', name='class_owner_name_ci_unique'),
            # Har bir daraja uchun BITTA avto-guruh (parallel yaratishda ham dublikat bo'lmaydi)
            models.UniqueConstraint(
                fields=['auto_grade'], condition=models.Q(auto_grade__isnull=False),
                name='class_auto_grade_unique',
            ),
        ]

    def __str__(self):
        return self.name


class ClassMembership(models.Model):
    """Sinf a'zoligi. Faqat role='student' foydalanuvchi qo'shiladi (services.add_students da tekshiriladi)."""

    school_class = models.ForeignKey(SchoolClass, on_delete=models.CASCADE, related_name='memberships')
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='class_memberships'
    )
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['school_class', 'student'], name='unique_class_membership'),
        ]

    def __str__(self):
        return f'{self.student_id} -> {self.school_class_id}'
