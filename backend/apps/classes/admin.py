from django.contrib import admin, messages

from . import services
from .models import ClassMembership, SchoolClass


class MembershipInline(admin.TabularInline):
    model = ClassMembership
    extra = 0
    raw_id_fields = ('student',)


@admin.register(SchoolClass)
class SchoolClassAdmin(admin.ModelAdmin):
    list_display = ('name', 'owner', 'created_at')
    search_fields = ('name', 'owner__username')
    raw_id_fields = ('owner',)
    inlines = [MembershipInline]

    def has_delete_permission(self, request, obj=None):
        # API dagi himoya (409 class_in_use) bilan bir xil: tugallanmagan testning yagona sinfi o'chirilmaydi.
        if obj is not None and services.is_sole_class_of_open_test(obj):
            return False
        return super().has_delete_permission(request, obj)

    def delete_queryset(self, request, queryset):
        # Ommaviy o'chirish has_delete_permission(obj) ni chaqirmaydi: xavfli sinflar o'tkazib yuboriladi.
        blocked = [c.name for c in queryset if services.is_sole_class_of_open_test(c)]
        if blocked:
            self.message_user(
                request, "Tugallanmagan testning yagona sinfi o'chirilmadi: " + ', '.join(blocked),
                level=messages.WARNING,
            )
            queryset = queryset.exclude(pk__in=[c.pk for c in queryset if c.name in blocked])
        super().delete_queryset(request, queryset)


@admin.register(ClassMembership)
class ClassMembershipAdmin(admin.ModelAdmin):
    list_display = ('school_class', 'student', 'joined_at')
    search_fields = ('school_class__name', 'student__username')
    raw_id_fields = ('school_class', 'student')
