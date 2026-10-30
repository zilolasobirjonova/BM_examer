"""
"Qisqa javob" (short_answer) savollarini avtomatik tekshirish — toza modul (Django'ga bog'liq emas).

QOIDA: o'quvchi yozgan matn va o'qituvchi kiritgan qabul qilinadigan javoblar (accepted_answers) bir xil
`normalize` dan o'tkaziladi va aniq tenglik tekshiriladi. Sonli javoblar uchun qo'shimcha: ikkala tomon son bo'lsa
`Fraction` bilan qiyoslanadi (1,5 = 1.5 = 3/2 = 150/100). Hech qachon "taxminiy" moslik yo'q: noto'g'ri ijobiy
(xato javob to'g'ri hisoblanishi) yaroqsiz, noto'g'ri salbiy esa o'qituvchi javob variantini qo'shib tuzatadi.

Normallashtirish (matn):
- NFC, nol kenglikdagi belgilar va boshqaruv belgilari olib tashlanadi, kichik harfga o'tkaziladi (registr yo'q);
- minus variantlari (− – — ‑) -> "-", ko'paytma belgilari (· × ⋅ ∙) -> "*", "÷" -> "/", "≤ ≥ ≠" -> "<= >= !=",
  "²" "³" -> "^2" "^3", "π" -> "pi", "sqrt" -> "√", "√(5)" -> "√5";
- ketma-ket bo'shliqlar bittaga, operator/qavs/tinish belgilari yonidagi bo'shliqlar olib tashlanadi
  ("[-3; 5]" = "[-3;5]", "x = 2" = "x=2", "-3 ≤ x ≤ 5" = "-3<=x<=5"); lekin "1 2" != "12";
- harf/raqam/qavs orasidagi "*" tushiriladi ("3*a" = "3a"), lekin "2*3" != "23";
- oxiridagi nuqta olib tashlanadi ("25." = "25").
Birlik qo'shimchasi (sm², kg ...) ixtiyoriy EMAS: "25 sm" faqat "25 sm" ga (yoki sonli "25" ga EMAS) mos keladi.

Sonli taqqoslash (`parse_number`): "-3", "1,5", "1.5", "3/2", "-3/4", "87,5%" (oxiridagi % ixtiyoriy: "87,5%" = "87.5";
"50%" != "0.5"), kasr maxraji 0 emas, uzunligi cheklangan. Aralash son ("1 1/2"), ildiz va ifodalar sonli deb
hisoblanmaydi (matn sifatida taqqoslanadi).
To'liq ball yoki 0: qisman ball yo'q.
"""
import re
import unicodedata
from fractions import Fraction

MAX_ANSWER_LENGTH = 200  # o'quvchi javobi (Answer.text_answer) va bitta qabul qilinadigan javob uzunligi
MAX_ACCEPTED_ANSWERS = 10
MAX_NUMBER_CHARS = 40  # sonli deb o'qiladigan matn uzunligi (juda uzun sonlar Fraction'ni sekinlashtirmasin)

_INVISIBLE = re.compile('[​‌‍⁠﻿­]')
_CONTROL = re.compile(r'[\x00-\x1f\x7f]')
_SPACES = re.compile(r'\s+')
_MINUS = str.maketrans({'−': '-', '–': '-', '—': '-', '‑': '-', '‒': '-', '‐': '-'})
_TIMES = str.maketrans({'·': '*', '×': '*', '⋅': '*', '∙': '*', '•': '*'})
_REPLACEMENTS = (
    ('÷', '/'), ('≤', '<='), ('≥', '>='), ('≠', '!='), ('⩽', '<='), ('⩾', '>='),
    ('²', '^2'), ('³', '^3'), ('π', 'pi'), ('sqrt', '√'),
)
# operator/qavs/tinish belgilari: ularning yonidagi bo'shliq ahamiyatsiz
_PUNCT_SPACE = re.compile(r'\s*([+\-*/^=<>()\[\]{};:,%√!|])\s*')
_SQRT_PAREN = re.compile(r'√\(([0-9a-z]+)\)')
_IMPLICIT_TIMES = re.compile(r'(?<=[0-9a-z)])\*(?=[a-z(√])')
_NUMBER = re.compile(r'^[+-]?\d+(?:[.,]\d+)?(?:/\d+(?:[.,]\d+)?)?$', re.ASCII)


def clean_input(value):
    """Foydalanuvchi matnini saqlash uchun tozalash: boshqaruv/ko'rinmas belgilarsiz, NFC, bosh/oxiri bo'shliqsiz."""
    text = unicodedata.normalize('NFC', str(value or ''))
    text = _INVISIBLE.sub('', text)
    text = _CONTROL.sub(' ', text)
    return _SPACES.sub(' ', text).strip()


def normalize(value):
    """Taqqoslash uchun kanonik shakl (yuqoridagi qoidalar)."""
    text = clean_input(value).lower().translate(_MINUS).translate(_TIMES)
    for old, new in _REPLACEMENTS:
        text = text.replace(old, new)
    text = _PUNCT_SPACE.sub(r'\1', text)
    text = _SQRT_PAREN.sub('√\\1', text)
    text = _IMPLICIT_TIMES.sub('', text)
    text = text.rstrip('.').rstrip()
    return text


def parse_number(value):
    """Matn -> Fraction | None. Faqat oddiy son yoki "a/b" kasr (oxirida ixtiyoriy %)."""
    text = normalize(value)
    if text.endswith('%'):
        text = text[:-1].rstrip()
    if not text or len(text) > MAX_NUMBER_CHARS or not _NUMBER.match(text):
        return None
    try:
        num, _, den = text.partition('/')
        result = Fraction(num.replace(',', '.'))
        if den:
            result /= Fraction(den.replace(',', '.'))
    except (ValueError, ZeroDivisionError):
        return None
    return result


def is_correct(answer, accepted_answers):
    """O'quvchi javobi qabul qilinadigan javoblardan biriga mosmi. Bo'sh/juda uzun javob = noto'g'ri."""
    if not isinstance(answer, str):
        return False
    cleaned = clean_input(answer)
    if not cleaned or len(cleaned) > MAX_ANSWER_LENGTH:
        return False
    norm = normalize(cleaned)
    if not norm:
        return False
    number = parse_number(cleaned)
    for accepted in accepted_answers or []:
        if not isinstance(accepted, str):
            continue
        acc_norm = normalize(accepted)
        if not acc_norm:
            continue
        if norm == acc_norm:
            return True
        if number is not None:
            acc_number = parse_number(accepted)
            if acc_number is not None and acc_number == number:
                return True
    return False


def clean_accepted_answers(values):
    """Qabul qilinadigan javoblar ro'yxatini tozalaydi: tozalangan matn, bo'shlari tashlanadi, normallashgan takrorlar
    olib tashlanadi (tartib saqlanadi). Uzunlik/soni tekshiruvi serializerda."""
    out, seen = [], set()
    for value in values or []:
        cleaned = clean_input(value)
        key = normalize(cleaned)
        if not cleaned or not key or key in seen:
            continue
        seen.add(key)
        out.append(cleaned)
    return out
