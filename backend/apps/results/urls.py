from django.urls import path

from .views import (
    AttemptDetailView,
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
    path('results/stats/', StatsView.as_view(), name='results-stats'),
    path('results/leaderboard/<int:test_id>/', LeaderboardView.as_view(), name='results-leaderboard'),
]
