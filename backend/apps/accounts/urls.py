from django.urls import path
from rest_framework.routers import DefaultRouter

from .bulk_views import BulkStudentsTemplateView, BulkStudentsView
from .views import (
    ChangePasswordView,
    LoginView,
    LogoutView,
    ProfileView,
    RefreshView,
    RegisterView,
    RequestTeacherView,
    UserViewSet,
)

router = DefaultRouter()
router.include_root_view = False
router.register('users', UserViewSet, basename='user')

urlpatterns = [
    path('auth/register/', RegisterView.as_view(), name='auth-register'),
    path('auth/login/', LoginView.as_view(), name='auth-login'),
    path('auth/logout/', LogoutView.as_view(), name='auth-logout'),
    path('auth/refresh/', RefreshView.as_view(), name='auth-refresh'),
    path('auth/profile/', ProfileView.as_view(), name='auth-profile'),
    path('auth/request-teacher/', RequestTeacherView.as_view(), name='auth-request-teacher'),
    path('auth/change-password/', ChangePasswordView.as_view(), name='auth-change-password'),
    # router'dagi `users/{id}/` (faqat raqam) bilan to'qnashmaydi
    path('users/bulk-students/', BulkStudentsView.as_view(), name='users-bulk-students'),
    path('users/bulk-students/template/', BulkStudentsTemplateView.as_view(), name='users-bulk-students-template'),
] + router.urls
