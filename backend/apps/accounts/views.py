from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.notifications import services as notif
from apps.notifications.models import Notification

from .exceptions import ApiError
from .permissions import IsAdmin, IsStudent
from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    ProfileSerializer,
    RegisterSerializer,
    SafeTokenRefreshSerializer,
    UserAdminSerializer,
)
from .throttles import LoginUserThrottle

User = get_user_model()


class RegisterView(generics.CreateAPIView):
    serializer_class = RegisterSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'register'

    def create(self, request, *args, **kwargs):
        # Ikki parallel register bir xil login/email bilan serializer tekshiruvidan o'tib, DB cheklovida to'qnashishi
        # mumkin (katta-kichik harfsiz unikal constraint) — 500 emas, aniq 400.
        try:
            return super().create(request, *args, **kwargs)
        except IntegrityError:
            raise ValidationError({'username': ['Bu login yoki email allaqachon band.']}) from None


class LoginView(TokenObtainPairView):
    serializer_class = LoginSerializer
    throttle_classes = [ScopedRateThrottle, LoginUserThrottle]
    throttle_scope = 'login'


class RefreshView(TokenRefreshView):
    serializer_class = SafeTokenRefreshSerializer


class LogoutView(generics.GenericAPIView):
    """POST {refresh}: refresh tokenni blacklist qiladi.

    AllowAny + authentication_classes=[]: access muddati o'tgan bo'lsa ham logout ishlaydi; refresh tokenning o'zi
    (imzo + muddat) egalik isboti. Eskirgan/noto'g'ri Authorization header 401 bermaydi.
    Muvaffaqiyat: 205 (bo'sh tana). Yaroqsiz/yo'q/allaqachon blacklist qilingan: 400 {detail, code: invalid_token}.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'logout'

    def post(self, request):
        raw = request.data.get('refresh') if hasattr(request.data, 'get') else None
        if not raw or not isinstance(raw, str):
            raise ApiError('Refresh token talab qilinadi.', 'invalid_token')
        try:
            RefreshToken(raw).blacklist()
        except TokenError:
            raise ApiError('Token yaroqsiz yoki allaqachon bekor qilingan.', 'invalid_token') from None
        return Response(status=status.HTTP_205_RESET_CONTENT)


class ProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = ProfileSerializer
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def get_object(self):
        return self.request.user

    def update(self, request, *args, **kwargs):
        kwargs['partial'] = True  # PUT ham qisman yangilashga ruxsat beradi
        return super().update(request, *args, **kwargs)


class ChangePasswordView(generics.GenericAPIView):
    serializer_class = ChangePasswordSerializer
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'password'

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data['new_password'])
        request.user.save(update_fields=['password'])
        # Eski refreshlarning hammasi bekor; joriy sessiya uzilmasligi uchun yangi juftlik qaytariladi.
        # (Eski ACCESS tokenlar muddati tugaguncha ishlaydi — stateless JWT; max 60 daqiqa.)
        for token in OutstandingToken.objects.filter(user=request.user):
            BlacklistedToken.objects.get_or_create(token=token)
        refresh = RefreshToken.for_user(request.user)
        return Response({
            'detail': 'Parol o\'zgartirildi.',
            'access': str(refresh.access_token),
            'refresh': str(refresh),
        })


class RequestTeacherView(generics.GenericAPIView):
    """POST: o'quvchi o'qituvchi bo'lish so'rovini yuboradi (admin tasdiqlaydi).

    Faqat role=student va teacher_request '' yoki 'rejected' bo'lsa. Allaqachon pending bo'lsa 409 already_requested.
    Holat o'zgarishi bitta shartli UPDATE bilan (parallel so'rovlarda ham bitta marta).
    """

    serializer_class = ProfileSerializer
    permission_classes = [IsStudent]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'teacher_request'

    def post(self, request):
        updated = (
            User.objects.filter(pk=request.user.pk, role=User.Role.STUDENT)
            .exclude(teacher_request=User.TeacherRequest.PENDING)
            .update(teacher_request=User.TeacherRequest.PENDING)
        )
        if not updated:
            raise ApiError(
                "O'qituvchi bo'lish so'rovi allaqachon yuborilgan, admin javobini kuting.",
                'already_requested', status=409,
            )
        request.user.refresh_from_db()
        return Response(ProfileSerializer(request.user, context={'request': request}).data)


def _other_active_admins(user):
    return User.objects.filter(role=User.Role.ADMIN, is_active=True).exclude(pk=user.pk).exists()


def _last_admin_error():
    return ApiError(
        "Bu oxirgi faol admin: uni o'chirish, nofaol qilish yoki rolini o'zgartirish mumkin emas.",
        'last_admin', status=409,
    )


def _notify_teacher_approved(user):
    notif.safe_notify(
        user, Notification.Kind.TEACHER_REQUEST_APPROVED, "O'qituvchi so'rovingiz tasdiqlandi",
        'Endi test yarata olasiz.', '/teacher',
    )


class UserViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """Faqat admin: foydalanuvchilarni boshqarish."""

    serializer_class = UserAdminSerializer
    permission_classes = [IsAdmin]
    queryset = User.objects.all().order_by('-created_at', '-id')
    filterset_fields = ['role', 'is_active', 'teacher_request']
    lookup_value_regex = r'\d{1,18}'
    search_fields = ['username', 'email', 'first_name', 'last_name']
    ordering_fields = ['username', 'created_at', 'role', 'last_login']

    def update(self, request, *args, **kwargs):
        # Atomic: ikki admin bir vaqtda bir-birini tushirib, adminsiz qolish poygasi (SQLite IMMEDIATE ketma-ketlaydi)
        with transaction.atomic():
            user = self.get_object()
            serializer = self.get_serializer(user, data=request.data, partial=True)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            if user.role == User.Role.ADMIN and user.is_active:
                stays_admin = data.get('role', user.role) == User.Role.ADMIN and data.get('is_active', True)
                if not stays_admin and not _other_active_admins(user):
                    raise _last_admin_error()
            promoted = (
                user.role == User.Role.STUDENT and user.teacher_request == User.TeacherRequest.PENDING
                and data.get('role') == User.Role.TEACHER
            )
            serializer.save()
            if promoted:
                _notify_teacher_approved(user)
        return Response(serializer.data)

    def destroy(self, request, *args, **kwargs):
        with transaction.atomic():
            user = self.get_object()
            if user.pk == request.user.pk:
                raise ApiError("O'zingizni o'chira olmaysiz.", 'cannot_delete_self')
            if user.role == User.Role.ADMIN and user.is_active and not _other_active_admins(user):
                raise _last_admin_error()
            # CASCADE testlar, savol banklari va natijalarni yo'qotadi -> ma'lumoti bor foydalanuvchi o'chirilmaydi
            if (
                user.created_tests.exists() or user.attempts.exists() or user.question_banks.exists()
                or user.owned_classes.exists()
            ):
                raise ApiError(
                    "Bu foydalanuvchining testlari, savol banklari, sinflari yoki natijalari bor, o'chirib bo'lmaydi. "
                    "Uni nofaol qiling (is_active=false).", 'user_has_data', status=409,
                )
            user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _resolve_teacher_request(self, **changes):
        user = self.get_object()
        updated = User.objects.filter(
            pk=user.pk, role=User.Role.STUDENT, teacher_request=User.TeacherRequest.PENDING
        ).update(**changes)
        if not updated:
            raise ApiError(
                "Bu foydalanuvchida kutilayotgan o'qituvchi so'rovi yo'q.", 'no_pending_request', status=409
            )
        user.refresh_from_db()
        if changes.get('role') == User.Role.TEACHER:
            _notify_teacher_approved(user)
        else:
            notif.safe_notify(
                user, Notification.Kind.TEACHER_REQUEST_REJECTED, "So'rovingiz rad etildi",
                "O'qituvchi bo'lish so'rovingiz rad etildi.", '/profile',
            )
        return Response(self.get_serializer(user).data)

    @action(detail=True, methods=['post'], url_path='approve-teacher')
    def approve_teacher(self, request, pk=None):
        return self._resolve_teacher_request(role=User.Role.TEACHER, teacher_request=User.TeacherRequest.NONE)

    @action(detail=True, methods=['post'], url_path='reject-teacher')
    def reject_teacher(self, request, pk=None):
        return self._resolve_teacher_request(teacher_request=User.TeacherRequest.REJECTED)

    @action(detail=False, methods=['get'])
    def stats(self, request):
        month_ago = timezone.now() - timedelta(days=30)
        agg = User.objects.aggregate(
            total=Count('id'),
            active=Count('id', filter=Q(is_active=True)),
            admins=Count('id', filter=Q(role='admin')),
            teachers=Count('id', filter=Q(role='teacher')),
            students=Count('id', filter=Q(role='student')),
            new_last_30_days=Count('id', filter=Q(created_at__gte=month_ago)),
            pending_teacher_requests=Count('id', filter=Q(teacher_request=User.TeacherRequest.PENDING)),
        )
        return Response({
            'total': agg['total'],
            'active': agg['active'],
            'inactive': agg['total'] - agg['active'],
            'by_role': {
                'admin': agg['admins'], 'teacher': agg['teachers'], 'student': agg['students'],
            },
            'new_last_30_days': agg['new_last_30_days'],
            'pending_teacher_requests': agg['pending_teacher_requests'],
        })
