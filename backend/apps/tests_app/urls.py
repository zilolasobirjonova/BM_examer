from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    QuestionDetailView,
    QuestionExportView,
    QuestionImageView,
    QuestionImportTemplateView,
    QuestionImportView,
    TestQuestionListCreateView,
    TestViewSet,
)

router = DefaultRouter()
router.include_root_view = False
router.register('tests', TestViewSet, basename='test')

urlpatterns = [
    path('tests/<int:test_pk>/questions/', TestQuestionListCreateView.as_view(), name='test-questions'),
    path('questions/import/', QuestionImportView.as_view(), name='question-import'),
    path('questions/import/template/', QuestionImportTemplateView.as_view(), name='question-import-template'),
    path('questions/export/<int:test_id>/', QuestionExportView.as_view(), name='question-export'),
    path('questions/<int:pk>/', QuestionDetailView.as_view(), name='question-detail'),
    path('questions/<int:pk>/image/', QuestionImageView.as_view(), name='question-image'),
] + router.urls
