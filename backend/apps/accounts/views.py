from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from apps.notifications import services as notif
from apps.notifications.models import Notification

from .exceptions import ApiError
from .passwords import generate_temp_password, reset_user_password, revoke_user_tokens
from .permissions import IsAdmin, IsAdminOrTeacher, IsStudent, is_admin
from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    ProfileSerializer,
    RegisterSerializer,
    SafeTokenRefreshSerializer,
    UserAdminSerializer,
    UserCreateSerializer,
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
            response = super().create(request, *args, **kwargs)
        except IntegrityError:
            raise ValidationError({'username': ['Bu login yoki email allaqachon band.']}) from None
        if response.status_code == status.HTTP_201_CREATED and response.data.get('teacher_request') == 'pending':
            # "O'qituvchi" tanlangan: akkaunt student bo'lib yaratiladi, adminlar xabardor qilinadi.
            notify_admins_teacher_request(User.objects.get(pk=response.data['id']))
        return response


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
        request.user.must_change_password = False  # vaqtinchalik parol almashtirildi: to'siq olinadi
        request.user.save(update_fields=['password', 'must_change_password'])
        # Eski refreshlarning hammasi bekor; joriy sessiya uzilmasligi uchun yangi juftlik qaytariladi.
        # (Eski ACCESS tokenlar muddati tugaguncha ishlaydi — stateless JWT; max 60 daqiqa.)
        revoke_user_tokens(request.user)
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
        notify_admins_teacher_request(request.user)
        return Response(ProfileSerializer(request.user, context={'request': request}).data)


def notify_admins_teacher_request(applicant):
    """Yangi o'qituvchi so'rovi: barcha FAOL adminlarga bildirishnoma (admin panelida so'rovlar filtri havolasi bilan).

    Bildirishnoma xatosi ro'yxatdan o'tish/so'rovni yiqitmaydi (safe_notify_many)."""
    admin_ids = list(User.objects.filter(role=User.Role.ADMIN, is_active=True).values_list('pk', flat=True))
    if not admin_ids:
        return []
    name = applicant.get_full_name() or applicant.username
    return notif.safe_notify_many(
        admin_ids, kind=Notification.Kind.TEACHER_REQUEST_NEW, title="Yangi o'qituvchi so'rovi",
        body=f"{name} (@{applicant.username}) o'qituvchi bo'lishni so'radi.",
        link='/admin/users?teacher_request=pending',
    )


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


def _no_store(response):
    # Parol (vaqtinchalik) bor javoblar hech qayerda (brauzer, proxy) keshlanmasin
    response['Cache-Control'] = 'no-store'
    response['Pragma'] = 'no-cache'
    return response


class UserViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    """Faqat admin: foydalanuvchilarni boshqarish."""

    serializer_class = UserAdminSerializer
    permission_classes = [IsAdmin]
    queryset = User.objects.select_related('password_reset_by').order_by('-created_at', '-id')
    filterset_fields = ['role', 'is_active', 'teacher_request']
    lookup_value_regex = r'\d{1,18}'
    search_fields = ['username', 'email', 'first_name', 'last_name']
    ordering_fields = ['username', 'created_at', 'role', 'last_login']

    def create(self, request, *args, **kwargs):
        """POST /api/users/ (faqat admin). Parol berilmasa vaqtinchalik parol generatsiya qilinadi va javobda BIR
        marta `temporary_password` qaytadi; berilgan parol qaytarilmaydi. Har ikki holatda must_change_password=True."""
        serializer = UserCreateSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        data = dict(serializer.validated_data)
        password = data.pop('password', None)
        generated = password is None
        if generated:
            password = generate_temp_password(User(username=data['username']))
        try:
            # Atomic EMAS: PBKDF2 hash (~1 s) yozish qulfini ushlab turmasin
            user = User.objects.create_user(password=password, must_change_password=True, **data)
        except IntegrityError:  # parallel so'rov: katta-kichik harfsiz unikal constraint
            raise ValidationError({'username': ['Bu username yoki email allaqachon band.']}) from None
        body = UserAdminSerializer(user, context=self.get_serializer_context()).data
        if generated:
            body['temporary_password'] = password
        return _no_store(Response(body, status=status.HTTP_201_CREATED))

    def get_throttles(self):
        if self.action == 'reset_password':
            self.throttle_scope = 'password_reset'  # actor (foydalanuvchi) bo'yicha ScopedRateThrottle
            return [ScopedRateThrottle()]
        return super().get_throttles()

    @action(detail=True, methods=['post'], url_path='reset-password', permission_classes=[IsAdminOrTeacher])
    def reset_password(self, request, pk=None):
        """Vaqtinchalik parol berish. Admin: o'zidan boshqa hamma; teacher: faqat o'z sinflaridagi o'quvchi
        (aks holda 404 — mavjudligi oshkor bo'lmasin)."""
        if is_admin(request.user):
            user = self.get_object()
            if user.pk == request.user.pk:
                raise ApiError("O'z parolingizni tiklab bo'lmaydi: Profil > Parolni o'zgartirish.", 'cannot_reset_self')
        else:
            user = get_object_or_404(
                User.objects.filter(
                    role=User.Role.STUDENT, is_superuser=False,
                    class_memberships__school_class__owner=request.user,
                ).distinct(),
                pk=pk,
            )
        if not user.is_active:
            raise ApiError('Foydalanuvchi faol emas: avval uni faollashtiring.', 'user_inactive')
        temp = reset_user_password(user, request.user)
        return _no_store(Response({
            'username': user.username, 'full_name': user.get_full_name(),
            'temporary_password': temp, 'must_change_password': True,
        }))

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
        # QuerySet.update save()'ni chaqirmaydi: o'qituvchiga aylanganda daraja shu yerda tozalanadi
        return self._resolve_teacher_request(
            role=User.Role.TEACHER, teacher_request=User.TeacherRequest.NONE, grade_level=None,
            english_level='', russian_level='',
        )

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
