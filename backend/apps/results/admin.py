from django.contrib import admin

from .models import Answer, TestAttempt


class AnswerInline(admin.TabularInline):
    model = Answer
    extra = 0


@admin.register(TestAttempt)
class TestAttemptAdmin(admin.ModelAdmin):
    list_display = (
        'student', 'test', 'attempt_number', 'percentage', 'is_completed', 'submit_reason', 'tab_switches',
        'device_switches',
    )
    list_filter = ('is_completed', 'submit_reason', 'test')
    readonly_fields = ('device_id', 'device_switches')
    inlines = [AnswerInline]
