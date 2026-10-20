from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'role', 'teacher_request', 'is_active', 'must_change_password', 'created_at')
    list_filter = ('role', 'teacher_request', 'is_active', 'must_change_password')
    # Parol tiklash izi faqat o'qish uchun (parolning o'zi hech qayerda ochiq saqlanmaydi)
    readonly_fields = ('password_reset_at', 'password_reset_by')
    fieldsets = UserAdmin.fieldsets + (
        ("Qo'shimcha", {'fields': (
            'role', 'teacher_request', 'avatar', 'phone', 'must_change_password',
            'password_reset_at', 'password_reset_by',
        )}),
    )
    add_fieldsets = UserAdmin.add_fieldsets + (
        ("Qo'shimcha", {'fields': ('role', 'phone')}),
    )
