from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import generics, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .exceptions import ApiError
from .permissions import IsAdmin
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
    filterset_fields = ['role', 'is_active']
    search_fields = ['username', 'email', 'first_name', 'last_name']
    ordering_fields = ['username', 'created_at', 'role', 'last_login']

    def update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        user = self.get_object()
        if user.pk == request.user.pk:
            raise ApiError('O\'zingizni o\'chira olmaysiz.', 'cannot_delete_self')
        user.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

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
        )
        return Response({
            'total': agg['total'],
            'active': agg['active'],
            'inactive': agg['total'] - agg['active'],
            'by_role': {
                'admin': agg['admins'], 'teacher': agg['teachers'], 'student': agg['students'],
            },
            'new_last_30_days': agg['new_last_30_days'],
        })
