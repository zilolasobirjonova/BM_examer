"""
API xato javoblari.

- ApiError: {"detail": ..., "code": ...} (xabari allaqachon o'zbekcha — tegilmaydi).
- api_exception_handler: DRF/Django/simplejwt'ning INGLIZCHA standart xabarlarini o'zbekchaga o'giradi.

Nima uchun alohida xarita: DRF 3.18 da 'uz' locale yo'q, LANGUAGE_CODE esa 'en-us'. Frontend (extractApiError)
xabarni o'zi tarjima qilmaydi, shuning uchun backend o'zbekcha qaytaradi.

Qanday ishlaydi: har bir ErrorDetail (matn + `code`) uchun avval (code, inglizcha shablon regex) qoidalari
tekshiriladi (limit qiymatlari — {max_length} va h.k. — regex bilan matndan ajratib olinadi). Mos kelmasa va
`code` "maxsus" ro'yxatda bo'lsa (required, blank, unique, ...) umumiy o'zbekcha matn beriladi. Qolgan hamma
narsa (masalan serializer'lardagi o'zimizning o'zbekcha xabarlar, code='invalid') O'ZGARMAY qoladi.
"""
# ruff: noqa: E501  (xabar jadvali: uzun satrlar ataylab)
import re

from rest_framework.exceptions import APIException, ErrorDetail, Throttled
from rest_framework.views import exception_handler


class ApiError(APIException):
    """Aniq status va mashina o'qiydigan `code` bilan xato: {"detail": ..., "code": ...}."""

    status_code = 400

    def __init__(self, detail, code='error', status=400, extra=None):
        self.status_code = status
        super().__init__(detail={'detail': str(detail), 'code': code})
        if extra:  # xom (int/list/dict) qiymatlar: APIException ularni ErrorDetail satrlariga aylantirib yubormasin
            self.detail = {**self.detail, **extra}


# (code, inglizcha xabar regex'i, o'zbekcha shablon; {0}, {1} — regex guruhlari)
_RULES = [
    ('required', r'This field is required\.', "Bu maydon to'ldirilishi shart."),
    ('required', r'No file was submitted\.', 'Fayl yuborilmadi.'),
    ('null', r'This field may not be null\.', "Bu maydon bo'sh (null) bo'lishi mumkin emas."),
    ('blank', r'This field may not be blank\.', "Bu maydon bo'sh bo'lishi mumkin emas."),
    ('invalid', r'Not a valid string\.', 'Matn kiriting.'),
    ('invalid', r'A valid integer is required\.', 'Butun son kiriting.'),
    ('invalid', r'A valid number is required\.', 'Son kiriting.'),
    ('invalid', r'Must be a valid boolean\.', "Ha yoki yo'q qiymati bo'lishi kerak."),
    ('invalid', r'Enter a valid email address\.', "To'g'ri email manzil kiriting."),
    ('invalid', r'Enter a valid URL\.', "To'g'ri havola (URL) kiriting."),
    ('invalid', r'Enter a valid value\.', "Qiymat noto'g'ri formatda."),
    ('invalid', r'Enter a valid username\..*', "Username faqat harf, raqam va @ . + - _ belgilaridan iborat bo'lishi mumkin."),
    ('invalid', r'Invalid data\. Expected a dictionary.*', "Ma'lumot formati noto'g'ri."),
    ('invalid', r'(Datetime|Date|Time) has wrong format.*', "Sana/vaqt formati noto'g'ri."),
    ('invalid', r'The submitted data was not a file.*', 'Yuborilgan ma\'lumot fayl emas.'),
    ('invalid', r'Value must be valid JSON\.', "Qiymat to'g'ri JSON bo'lishi kerak."),
    ('invalid_image', r'Upload a valid image\..*', "Yaroqli rasm yuklang (fayl rasm emas yoki buzilgan)."),
    ('not_a_list', r'Expected a list of items.*', "Ro'yxat (massiv) yuborilishi kerak."),
    ('empty', r'This list may not be empty\.', "Ro'yxat bo'sh bo'lishi mumkin emas."),
    ('empty', r'The submitted file is empty\.', "Yuborilgan fayl bo'sh."),
    ('max_length', r'Ensure this field has no more than (\d+) characters\.', "Ko'pi bilan {0} ta belgi kiriting."),
    ('max_length', r'Ensure this field has no more than (\d+) elements\.', "Ko'pi bilan {0} ta element bo'lishi mumkin."),
    ('max_length', r'Ensure this filename has at most (\d+) characters.*', "Fayl nomi ko'pi bilan {0} ta belgi bo'lishi mumkin."),
    ('min_length', r'Ensure this field has at least (\d+) characters\.', 'Kamida {0} ta belgi kiriting.'),
    ('min_length', r'Ensure this field has at least (\d+) elements\.', 'Kamida {0} ta element bo\'lishi kerak.'),
    ('max_value', r'Ensure this value is less than or equal to (.+)\.', 'Qiymat {0} dan oshmasligi kerak.'),
    ('min_value', r'Ensure this value is greater than or equal to (.+)\.', "Qiymat kamida {0} bo'lishi kerak."),
    ('max_string_length', r'String value too large\.', 'Matn juda uzun.'),
    ('invalid_choice', r'".*" is not a valid choice\.', "Noto'g'ri tanlov: ruxsat etilgan qiymatlardan birini tanlang."),
    ('does_not_exist', r'Invalid pk ".*" - object does not exist\.', 'Bunday obyekt topilmadi.'),
    ('incorrect_type', r'Incorrect type\..*', "Qiymat turi noto'g'ri."),
    ('unique', r'.*(must be unique|already exists)\.?', 'Bu qiymat allaqachon band.'),
    # Django parol validatorlari
    ('password_too_short', r'This password is too short\. It must contain at least (\d+) characters?\.',
     "Parol juda qisqa: kamida {0} ta belgi bo'lishi kerak."),
    ('password_too_common', r'This password is too common\.', "Bu parol juda oddiy (keng tarqalgan). Murakkabroq tanlang."),
    ('password_entirely_numeric', r'This password is entirely numeric\.', "Parol faqat raqamlardan iborat bo'lmasligi kerak."),
    ('password_too_similar', r'The password is too similar to .*', "Parol shaxsiy ma'lumotlaringizga (username, ism, email) juda o'xshash."),
    # 401/403/404/405 va boshqa `detail` xabarlari
    ('not_authenticated', r'Authentication credentials were not provided\.', 'Avtorizatsiya talab qilinadi: tizimga kiring.'),
    ('authentication_failed', r'Incorrect authentication credentials\.', "Avtorizatsiya ma'lumotlari noto'g'ri."),
    ('permission_denied', r'You do not have permission to perform this action\.', "Bu amalni bajarishga ruxsatingiz yo'q."),
    ('not_found', r'Not found\.', 'Topilmadi.'),
    ('not_found', r'No .* matches the given query\.', 'Topilmadi.'),
    ('not_found', r'Invalid page\.', 'Sahifa topilmadi.'),
    ('method_not_allowed', r'Method ".*" not allowed\.', "Bu usul (HTTP method) ruxsat etilmagan."),
    ('not_acceptable', r'Could not satisfy the request Accept header\.', "So'ralgan javob formati qo'llab-quvvatlanmaydi."),
    ('unsupported_media_type', r'Unsupported media type ".*" in request\.', "So'rov formati (Content-Type) qo'llab-quvvatlanmaydi."),
    ('parse_error', r'(JSON parse error|Multipart form parse error).*', "So'rov ma'lumotlarini o'qib bo'lmadi: format noto'g'ri."),
    ('token_not_valid', r'Given token not valid for any token type', "Token yaroqsiz yoki muddati tugagan. Qayta kiring."),
    ('no_active_account', r'No active account found with the given credentials', "Username yoki parol noto'g'ri."),
    ('user_inactive', r'User is inactive', 'Foydalanuvchi faol emas.'),
    ('user_not_found', r'User not found', 'Foydalanuvchi topilmadi.'),
    ('bad_authorization_header', r'Authorization header must contain two space-delimited values', "Authorization sarlavhasi noto'g'ri."),
]
_COMPILED = [(code, re.compile(rx, re.DOTALL), tpl) for code, rx, tpl in _RULES]

# Mos regex topilmasa umumiy matn beriladigan "maxsus" kodlar. 'invalid', 'permission_denied', 'not_found' va h.k.
# bu yerda YO'Q: ular o'zimizning o'zbekcha xabarlarda ham ishlatiladi — ularni bosib yubormaslik uchun.
_CODE_FALLBACK = {
    'required': "Bu maydon to'ldirilishi shart.",
    'null': "Bu maydon bo'sh (null) bo'lishi mumkin emas.",
    'blank': "Bu maydon bo'sh bo'lishi mumkin emas.",
    'not_a_list': "Ro'yxat (massiv) yuborilishi kerak.",
    'empty': "Qiymat bo'sh bo'lishi mumkin emas.",
    'max_length': 'Qiymat juda uzun.',
    'min_length': 'Qiymat juda qisqa.',
    'max_value': 'Qiymat juda katta.',
    'min_value': 'Qiymat juda kichik.',
    'max_string_length': 'Matn juda uzun.',
    'invalid_choice': "Noto'g'ri tanlov.",
    'does_not_exist': 'Bunday obyekt topilmadi.',
    'incorrect_type': "Qiymat turi noto'g'ri.",
    'invalid_image': 'Yaroqli rasm yuklang.',
    'unique': 'Bu qiymat allaqachon band.',
    'password_too_short': 'Parol juda qisqa.',
    'password_too_common': 'Bu parol juda oddiy (keng tarqalgan).',
    'password_entirely_numeric': "Parol faqat raqamlardan iborat bo'lmasligi kerak.",
    'password_too_similar': "Parol shaxsiy ma'lumotlaringizga juda o'xshash.",
    'token_not_valid': 'Token yaroqsiz yoki muddati tugagan. Qayta kiring.',
    'no_active_account': "Username yoki parol noto'g'ri.",
    'not_authenticated': 'Avtorizatsiya talab qilinadi: tizimga kiring.',
}

_JWT_MESSAGES = {
    'Token is invalid': 'Token yaroqsiz.',
    'Token is expired': 'Token muddati tugagan.',
    'Token is blacklisted': 'Token bekor qilingan.',
}


def translate_message(text, code):
    """Inglizcha standart xabarni o'zbekchaga o'giradi; tanilmagan matn/kod bo'lsa — asl matn."""
    text = str(text)
    for rule_code, rx, template in _COMPILED:
        if rule_code == code:
            m = rx.fullmatch(text)
            if m:
                return template.format(*m.groups())
    return _CODE_FALLBACK.get(code, text)


def _translate_data(data):
    if isinstance(data, ErrorDetail):
        return ErrorDetail(translate_message(data, data.code), data.code)
    if isinstance(data, dict):
        out = {}
        for key, value in data.items():
            if key == 'code':  # mashina o'qiydigan kod (masalan simplejwt 'token_not_valid') — tarjima qilinmaydi
                out[key] = value
            elif key == 'messages' and isinstance(value, list):  # simplejwt: [{token_class, token_type, message}]
                out[key] = [
                    {**v, 'message': _JWT_MESSAGES.get(v.get('message'), v.get('message'))}
                    if isinstance(v, dict) else v
                    for v in value
                ]
            else:
                out[key] = _translate_data(value)
        return out
    if isinstance(data, (list, tuple)):
        return [_translate_data(v) for v in data]
    return data


def api_exception_handler(exc, context):
    """DRF standart handler + 429 uchun {"detail", "code": "throttled"} shakli + xabarlarni o'zbekchalashtirish."""
    response = exception_handler(exc, context)
    if response is None:
        return response
    if isinstance(exc, Throttled):
        wait = int(exc.wait) + 1 if exc.wait else None
        when = f'{wait} soniyadan keyin' if wait else 'Keyinroq'
        detail = f"Juda ko'p urinish. {when} qayta urinib ko'ring."
        response.data = {'detail': detail, 'code': 'throttled'}
        if wait:
            response['Retry-After'] = str(wait)
    elif not isinstance(exc, ApiError):  # ApiError xabarlari allaqachon o'zbekcha
        response.data = _translate_data(response.data)
    return response
