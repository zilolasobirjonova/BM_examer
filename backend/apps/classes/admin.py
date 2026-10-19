from django.contrib import admin

from .models import ClassMembership, SchoolClass


class MembershipInline(admin.TabularInline):
    model = ClassMembership
    extra = 0
    raw_id_fields = ('student',)


@admin.register(SchoolClass)
class SchoolClassAdmin(admin.ModelAdmin):
    # DIQQAT: admin orqali o'chirish API'dagi himoyani (409 class_in_use) aylanib o'tadi.
    list_display = ('name', 'owner', 'created_at')
    search_fields = ('name', 'owner__username')
    raw_id_fields = ('owner',)
    inlines = [MembershipInline]


@admin.register(ClassMembership)
class ClassMembershipAdmin(admin.ModelAdmin):
    list_display = ('school_class', 'student', 'joined_at')
    search_fields = ('school_class__name', 'student__username')
    raw_id_fields = ('school_class', 'student')
