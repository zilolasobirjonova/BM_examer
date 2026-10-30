from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import (
    QuestionDetailView,
    QuestionDuplicateView,
    QuestionExportView,
    QuestionImageView,
    QuestionImportTemplateView,
    QuestionImportView,
    QuestionImportWordTemplateView,
    QuestionImportWordView,
    TestQuestionListCreateView,
    TestQuestionReorderView,
    TestViewSet,
)

router = DefaultRouter()
router.include_root_view = False
router.register('tests', TestViewSet, basename='test')

urlpatterns = [
    path('tests/<int:test_pk>/questions/', TestQuestionListCreateView.as_view(), name='test-questions'),
    path('tests/<int:test_pk>/questions/reorder/', TestQuestionReorderView.as_view(), name='test-questions-reorder'),
    path(
        'tests/<int:test_pk>/questions/import-word/',
        QuestionImportWordView.as_view(),
        name='test-questions-import-word',
    ),
    path('questions/import-word/', QuestionImportWordView.as_view(), name='question-import-word'),
    path(
        'questions/import-word/template/',
        QuestionImportWordTemplateView.as_view(),
        name='question-import-word-template',
    ),
    path('questions/import/', QuestionImportView.as_view(), name='question-import'),
    path('questions/import/template/', QuestionImportTemplateView.as_view(), name='question-import-template'),
    path('questions/export/<int:test_id>/', QuestionExportView.as_view(), name='question-export'),
    path('questions/<int:pk>/', QuestionDetailView.as_view(), name='question-detail'),
    path('questions/<int:pk>/duplicate/', QuestionDuplicateView.as_view(), name='question-duplicate'),
    path('questions/<int:pk>/image/', QuestionImageView.as_view(), name='question-image'),
] + router.urls
