from django.contrib import admin

from .models import Choice, Question, Test, TestGradeLevel


class ChoiceInline(admin.TabularInline):
    model = Choice
    extra = 2


class TestGradeLevelInline(admin.TabularInline):
    model = TestGradeLevel
    extra = 1


@admin.register(Question)
class QuestionAdmin(admin.ModelAdmin):
    list_display = ('text', 'question_type', 'test', 'bank', 'points')
    list_filter = ('question_type', 'difficulty')
    search_fields = ('text',)
    inlines = [ChoiceInline]


@admin.register(Test)
class TestAdmin(admin.ModelAdmin):
    list_display = ('title', 'test_code', 'subject', 'created_by', 'status', 'created_at')
    list_filter = ('status', 'access', 'subject', 'difficulty')
    filter_horizontal = ('assigned_classes',)
    search_fields = ('title', 'test_code')
    readonly_fields = ('test_code',)
    inlines = [TestGradeLevelInline]
