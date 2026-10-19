from django.urls import re_path
from rest_framework.routers import DefaultRouter

from .views import ClassStudentDetailView, ClassStudentsRemoveView, ClassStudentsView, SchoolClassViewSet

router = DefaultRouter()
router.include_root_view = False
router.register('classes', SchoolClassViewSet, basename='class')

urlpatterns = [
    re_path(r'^classes/(?P<pk>\d{1,18})/students/$', ClassStudentsView.as_view(), name='class-students'),
    re_path(
        r'^classes/(?P<pk>\d{1,18})/students/remove/$', ClassStudentsRemoveView.as_view(),
        name='class-students-remove',
    ),
    re_path(
        r'^classes/(?P<pk>\d{1,18})/students/(?P<student_id>\d{1,18})/$', ClassStudentDetailView.as_view(),
        name='class-student-detail',
    ),
] + router.urls
