from django.contrib import admin

from .models import QuestionBank


@admin.register(QuestionBank)
class QuestionBankAdmin(admin.ModelAdmin):
    list_display = ('name', 'subject', 'created_by', 'created_at')
    list_filter = ('subject',)
    search_fields = ('name',)
