"""Olimpiada testlari ma'lumotini tekshirish (`manage.py seed_olympiad_tests` yaratishdan OLDIN ishlatadi).

Ma'lumot modullari (faqat ma'lumot, toza Python): apps/tests_app/olympiad_data/{math,english,russian}.py
    MATH    = {1: [item]*30, ..., 11: [...]}                      (sinf 1..11)
    ENGLISH = {'A1': [...], 'A1+': ..., 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1'}
    RUSSIAN = {xuddi shu kalitlar}
Til testlari HAR SINFGA (1..11) bittadan; sinf -> daraja xaritasi: GRADE_LANGUAGE_LEVEL.
Har item: {'text': str, 'choices': [4 ta str], 'answer': int 0..3 (to'g'ri variant indeksi),
'formula': bool (ixtiyoriy)}.
Tartib: 1-10 oson (0.9 ball), 11-20 o'rta (1.5), 21-30 qiyin (2.6) -> jami 50.00.

Xatolar (errors) seed'ni to'xtatadi; ogohlantirishlar (warnings) to'xtatmaydi: to'g'ri javob indekslari taqsimoti
(har to'plamda har indeks kamida MIN_PER_ANSWER_INDEX marta) buzilsa ogohlantiradi.
"""
import importlib
from decimal import Decimal

from apps.accounts.models import GRADE_MAX, GRADE_MIN, LANGUAGE_LEVELS

ITEMS_PER_SET = 30
CHOICES_PER_ITEM = 4
MIN_PER_ANSWER_INDEX = 4
CHOICE_MAX_LEN = 500  # Choice.text max_length
# (item oralig'ining yuqori chegarasi, ball): 1-10 oson, 11-20 o'rta, 21-30 qiyin
POINT_TIERS = ((10, Decimal('0.9')), (20, Decimal('1.5')), (30, Decimal('2.6')))
TOTAL_POINTS = Decimal('50.00')

# Til fanlari: sinf -> CEFR darajasi (bir daraja ikki sinfga bir xil savol to'plamini beradi: 1-2 va 10-11)
GRADE_LANGUAGE_LEVEL = {
    1: 'A1', 2: 'A1', 3: 'A1+', 4: 'A2', 5: 'A2+', 6: 'B1', 7: 'B1+', 8: 'B2', 9: 'B2+', 10: 'C1', 11: 'C1',
}

# nom -> (modul, o'zgaruvchi, kutiladigan kalitlar, fan nomi)
DATASETS = {
    'math': ('apps.tests_app.olympiad_data.math', 'MATH', tuple(range(GRADE_MIN, GRADE_MAX + 1)), 'Matematika'),
    'english': ('apps.tests_app.olympiad_data.english', 'ENGLISH', LANGUAGE_LEVELS, 'Ingliz tili'),
    'russian': ('apps.tests_app.olympiad_data.russian', 'RUSSIAN', LANGUAGE_LEVELS, 'Rus tili'),
}


class OlympiadDataError(Exception):
    """Ma'lumot moduli yo'q / o'qib bo'lmaydi."""


def point_for(index):
    """0-asosli savol indeksi (0..29) -> ball: 0.9 / 1.5 / 2.6."""
    for limit, points in POINT_TIERS:
        if index < limit:
            return points
    raise IndexError(index)


def total_points():
    return sum((point_for(i) for i in range(ITEMS_PER_SET)), Decimal('0')).quantize(Decimal('0.01'))


def _norm(text):
    return ' '.join(text.split()).casefold()


def validate_set(label, items):
    """Bitta to'plam (30 item) -> (errors, warnings): ikkalasi ham satrlar ro'yxati (`label` bilan boshlanadi)."""
    errors, warnings = [], []
    if not isinstance(items, (list, tuple)):
        return [f"{label}: savollar ro'yxat bo'lishi kerak."], warnings
    if len(items) != ITEMS_PER_SET:
        errors.append(f'{label}: {ITEMS_PER_SET} ta savol kerak, {len(items)} ta berilgan.')
    seen_texts = {}
    answer_counts = [0] * CHOICES_PER_ITEM
    for n, item in enumerate(items, start=1):
        where = f'{label}, {n}-savol'
        if not isinstance(item, dict):
            errors.append(f"{where}: item lug'at (dict) bo'lishi kerak.")
            continue
        text = item.get('text')
        if not isinstance(text, str) or not text.strip():
            errors.append(f"{where}: text bo'sh yoki satr emas.")
        else:
            key = _norm(text)
            if key in seen_texts:
                errors.append(f'{where}: matn {seen_texts[key]}-savol bilan takrorlangan.')
            else:
                seen_texts[key] = n
        choices = item.get('choices')
        if not isinstance(choices, (list, tuple)) or len(choices) != CHOICES_PER_ITEM:
            errors.append(f'{where}: aynan {CHOICES_PER_ITEM} ta variant (choices) kerak.')
        elif any(not isinstance(c, str) or not c.strip() for c in choices):
            errors.append(f"{where}: variantlar bo'sh bo'lmagan satr bo'lishi kerak.")
        else:
            # Variantlar katta-kichik harfga sezgir solishtiriladi: ударение savollarida variantlar faqat
            # katta harf (ударный слог) bilan farqlanadi (крАсивее / красИвее).
            if len({' '.join(c.split()) for c in choices}) != len(choices):
                errors.append(f'{where}: variantlar takrorlanmasligi kerak.')
            if any(len(c.strip()) > CHOICE_MAX_LEN for c in choices):
                errors.append(f'{where}: variant {CHOICE_MAX_LEN} belgidan oshmasligi kerak.')
        answer = item.get('answer')
        if isinstance(answer, bool) or not isinstance(answer, int) or not 0 <= answer < CHOICES_PER_ITEM:
            errors.append(f"{where}: answer 0..{CHOICES_PER_ITEM - 1} butun son bo'lishi kerak (hozir: {answer!r}).")
        else:
            answer_counts[answer] += 1
        if 'formula' in item and not isinstance(item['formula'], bool):
            errors.append(f"{where}: formula True/False bo'lishi kerak.")
    if not errors:
        low = [i for i, c in enumerate(answer_counts) if c < MIN_PER_ANSWER_INDEX]
        if low:
            warnings.append(
                f"{label}: to'g'ri javob indekslari notekis taqsimlangan {answer_counts} "
                f'(har indeks kamida {MIN_PER_ANSWER_INDEX} marta kerak; kam: {low}).'
            )
    return errors, warnings


def validate_dataset(name, data):
    """To'liq dataset (kalitlar + har to'plam) -> (errors, warnings)."""
    expected = DATASETS[name][2]
    errors, warnings = [], []
    if not isinstance(data, dict):
        return [f"{name}: dataset lug'at (dict) bo'lishi kerak."], warnings
    missing = [k for k in expected if k not in data]
    if missing:
        errors.append(f'{name}: yetishmayotgan kalitlar: {", ".join(map(str, missing))}.')
    extra = [k for k in data if k not in expected]
    if extra:
        errors.append(f"{name}: ortiqcha (noma'lum) kalitlar: {', '.join(map(str, extra))}.")
    for key in expected:
        if key in data:
            e, w = validate_set(f'{name}[{key}]', data[key])
            errors += e
            warnings += w
    return errors, warnings


def load_dataset(name):
    """Ma'lumot modulini import qiladi va o'zgaruvchisini qaytaradi. Yo'q bo'lsa OlympiadDataError."""
    module_name, var = DATASETS[name][:2]
    try:
        module = importlib.import_module(module_name)
    except ImportError as exc:
        raise OlympiadDataError(f"{name}: ma'lumot moduli topilmadi ({module_name}): {exc}") from None
    if not hasattr(module, var):
        raise OlympiadDataError(f"{name}: {module_name} ichida {var} o'zgaruvchisi yo'q.")
    return getattr(module, var)
