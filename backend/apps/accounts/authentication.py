"""JWT autentifikatsiyasi + "parolni almashtirish majburiy" qoidasi.

Nima uchun autentifikatsiya qatlamida (permission/middleware emas): har bir DRF endpoint (hozirgi va kelajakdagi)
shu sinfdan o'tadi, shuning uchun alohida view'larga dekorator qo'yishni unutib bo'lmaydi. Ruxsat ro'yxati
`request.resolver_match.url_name` bo'yicha (yo'l matni emas: trailing slash, `//`, query va prefikslar
normalizatsiyasi bilan bog'liq aylanib o'tish yo'q) va HTTP metodi bilan birga tekshiriladi.
"""
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import AuthenticationFailed

# url_name -> ruxsat etilgan metodlar (OPTIONS har doim). Qolgan HAMMA endpointlar bloklanadi.
PASSWORD_CHANGE_ALLOWED = {
    'auth-change-password': {'POST'},
    'auth-profile': {'GET', 'HEAD'},
    'auth-logout': {'POST'},
}


def password_change_required_error():
    # Lazy import: DRF sozlamalari bu modulni rest_framework.views yuklanayotganda import qiladi (aylanma import)
    from .exceptions import ApiError

    return ApiError('Davom etishdan oldin parolni almashtiring.', 'password_change_required', status=403)


class MustChangePasswordJWTAuthentication(JWTAuthentication):
    def get_user(self, validated_token):
        # Parol tiklangach (password_reset_at) oldin berilgan ACCESS tokenlar ham yaroqsiz: iat < reset vaqti.
        user = super().get_user(validated_token)
        reset_at = user.password_reset_at
        if reset_at is not None:
            iat = validated_token.get('iat')
            if iat is None or int(iat) < int(reset_at.timestamp()):
                raise AuthenticationFailed('Token bekor qilingan.', 'token_not_valid')
        return user

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None
        user, _token = result
        if getattr(user, 'must_change_password', False):
            match = getattr(request, 'resolver_match', None)
            allowed = PASSWORD_CHANGE_ALLOWED.get(match.url_name if match else None)
            if allowed is None or (request.method not in allowed and request.method != 'OPTIONS'):
                raise password_change_required_error()
        return result


