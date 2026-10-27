from django.urls import path

from .views import (
    AttemptDetailView,
    CertificateVerifyView,
    CertificateView,
    ClassSummaryCertificateView,
    ClassSummaryView,
    LeaderboardView,
    MyResultsView,
    QuestionsStatsView,
    StatsView,
    TestResultsExportView,
    TestResultsView,
)

urlpatterns = [
    path('results/my/', MyResultsView.as_view(), name='results-my'),
    path('results/test/<int:test_id>/', TestResultsView.as_view(), name='results-test'),
    path('results/test/<int:test_id>/export/', TestResultsExportView.as_view(), name='results-test-export'),
    path('results/test/<int:test_id>/questions-stats/', QuestionsStatsView.as_view(), name='results-questions-stats'),
    path('results/attempt/<int:pk>/', AttemptDetailView.as_view(), name='results-attempt'),
    path('results/attempt/<int:pk>/certificate/', CertificateView.as_view(), name='results-certificate'),
    path('certificates/verify/<str:code>/', CertificateVerifyView.as_view(), name='certificate-verify'),
    path('classes/<int:pk>/summary/', ClassSummaryView.as_view(), name='class-summary'),
    path(
        'classes/<int:pk>/summary/certificate/', ClassSummaryCertificateView.as_view(),
        name='class-summary-certificate',
    ),
    path('results/stats/', StatsView.as_view(), name='results-stats'),
    path('results/leaderboard/<int:test_id>/', LeaderboardView.as_view(), name='results-leaderboard'),
]
