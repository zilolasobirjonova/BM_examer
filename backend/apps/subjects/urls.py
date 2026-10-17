from rest_framework.routers import DefaultRouter

from .views import SubjectViewSet

router = DefaultRouter()
router.include_root_view = False
router.register('subjects', SubjectViewSet, basename='subject')

urlpatterns = router.urls
