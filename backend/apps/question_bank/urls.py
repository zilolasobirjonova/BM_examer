from rest_framework.routers import DefaultRouter

from .views import QuestionBankViewSet

router = DefaultRouter()
router.include_root_view = False
router.register('question-banks', QuestionBankViewSet, basename='question-bank')

urlpatterns = router.urls
