import hashlib

from rest_framework.throttling import SimpleRateThrottle


class LoginUserThrottle(SimpleRateThrottle):
    """Login urinishlarini (IP + username) juftligi bo'yicha cheklaydi.

    Nima uchun: sinfxonada o'nlab o'quvchi bitta tashqi IP (NAT) dan kiradi, shuning uchun faqat IP bo'yicha qattiq
    limit imtihon boshida haqiqiy foydalanuvchilarni bloklaydi. Brute-force esa odatda BITTA akkauntga qaratiladi,
    shu sabab asosiy himoya shu juftlikka qo'yiladi (IP uchun alohida, kengroq 'login' limiti ham bor).
    Trade-off: taqsimlangan (ko'p IP) hujumni bu limit to'xtatmaydi; username bo'yicha global limit esa begona
    odamga boshqaning akkauntini bloklash imkonini berar edi.
    """

    scope = 'login_user'

    def get_cache_key(self, request, view):
        data = request.data
        username = data.get('username') if hasattr(data, 'get') else None
        if not isinstance(username, str) or not username.strip():
            return None
        ident = hashlib.sha256(f'{self.get_ident(request)}:{username.strip().lower()[:150]}'.encode()).hexdigest()
        return self.cache_format % {'scope': self.scope, 'ident': ident}
