"""O'quvchilarni Excel/CSV dan ommaviy yaratish: fayl o'qish, translit, username generatsiyasi, atomik yaratish.

Parollar: har bir qator uchun vaqtinchalik parol (passwords.generate_temp_password). Hash'lash STANDART (PBKDF2,
~1 s) qoldiriladi — xavfsizlik uchun tezlashtirilmaydi; vaqt `ThreadPoolExecutor` bilan 2 yadroda ~1.6x kamayadi
(hashlib.pbkdf2_hmac GIL'ni bo'shatadi). Shu sababli MAX_ROWS = 100 (README: "Ommaviy yaratish limiti").
"""
import csv
import io
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor

from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.db.models.functions import Lower

from apps.tests_app.utils import ImportFileError, check_xlsx_safety, clean_text

from .exceptions import ApiError
from .models import GRADE_MAX, GRADE_MIN, LANGUAGE_LEVEL_ERROR, LANGUAGE_LEVELS
from .passwords import generate_temp_password
from .validators import USERNAME_RE

User = get_user_model()

MAX_ROWS = 100
MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_COLS = 20
MAX_FULL_NAME = 100
USERNAME_MAX = 30
FORMULA_START = ('=', '+', '-', '@')
HASH_WORKERS = 2

# --------------------------------------------------------------------------- translit

_UZ_APOSTROPHES = "ʻʼ'`’‘´"
_CYR = {
    'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'j', 'з': 'z', 'и': 'i', 'й': 'y',
    'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f',
    'х': 'x', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'sh', 'ъ': '', 'ь': '', 'ы': 'i', 'э': 'e', 'ю': 'yu',
    'я': 'ya', 'ў': 'o', 'қ': 'q', 'ғ': 'g', 'ҳ': 'h', 'ң': 'ng',
}


def transliterate(text):
    """Ism/familiyani ASCII (kichik harf, faqat a-z0-9) ga o'giradi.

    Oʻ/Gʻ (apostrof turlari) -> o/g; kirill (jumladan ў қ ғ ҳ) -> lotin; boshqa diakritiklar olib tashlanadi.
    Qolgan belgilar (bo'shliq, tire, nuqta) tushiriladi.
    """
    out = []
    for ch in text.lower():
        if ch in _UZ_APOSTROPHES:
            continue
        out.append(_CYR.get(ch, ch))
    folded = unicodedata.normalize('NFKD', ''.join(out)).encode('ascii', 'ignore').decode('ascii')
    return re.sub(r'[^a-z0-9]', '', folded)


def split_name(full_name, name_order):
    """(first_name, last_name). last_first: 1-token familiya, qolgani ism; first_last: oxirgi token familiya.
    Bitta token bo'lsa — first_name."""
    tokens = full_name.split()
    if len(tokens) == 1:
        return tokens[0], ''
    if name_order == 'first_last':
        return ' '.join(tokens[:-1]), tokens[-1]
    return ' '.join(tokens[1:]), tokens[0]


def base_username(first_name, last_name):
    """'familiya.ism' (har biri translit; ism ko'p so'zli bo'lsa birinchi so'zi). 3-30 belgi, a-z0-9 va nuqta."""
    last = transliterate(last_name)
    first = transliterate(first_name.split()[0]) if first_name.split() else ''
    base = '.'.join(p for p in (last, first) if p) or 'student'
    base = base[:USERNAME_MAX].strip('.')
    if len(base) < 3:
        base = (base + 'user')[:USERNAME_MAX]
    return base


def unique_username(base, taken):
    """`taken` (kichik harfli to'plam) ga qarab yagona username; `.2`, `.3`... qo'shimcha. `taken` yangilanadi."""
    candidate, n = base, 1
    while candidate in taken:
        n += 1
        suffix = f'.{n}'
        candidate = base[:USERNAME_MAX - len(suffix)].rstrip('.') + suffix
    taken.add(candidate)
    return candidate


# --------------------------------------------------------------------------- fayl o'qish

def _text(value):
    if value is None:
        return ''
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return clean_text(str(value)).strip()


def _fail(detail, code='invalid_file'):
    return ApiError(detail, code)


def _read_csv_rows(upload):
    raw = upload.read()
    try:
        text = raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        raise _fail("CSV faylni UTF-8 kodlashda saqlang (Excel: 'CSV UTF-8').") from None
    first_line = text.split('\n', 1)[0]
    delimiter = ';' if first_line.count(';') > first_line.count(',') else ','
    try:
        for row in csv.reader(io.StringIO(text), delimiter=delimiter):
            yield row[:MAX_COLS]
    except csv.Error:
        raise _fail("CSV faylni o'qib bo'lmadi.") from None


def _read_xlsx_rows(upload):
    from openpyxl import load_workbook

    try:
        check_xlsx_safety(upload)
    except ImportFileError as exc:
        raise _fail(str(exc)) from None
    try:
        # data_only=False: formula katagi '=...' matni sifatida o'qiladi va rad etiladi (aks holda kesh qiymati
        # bo'sh chiqib, qator jimgina o'tkazib yuborilar edi)
        wb = load_workbook(upload, read_only=True, data_only=False)
        try:
            yield from wb.active.iter_rows(values_only=True, max_col=MAX_COLS)
        finally:
            wb.close()
    except ApiError:
        raise
    except Exception:
        raise _fail("Excel faylni o'qib bo'lmadi (yaroqsiz .xlsx).") from None


def read_student_rows(upload):
    """Faylni o'qiydi -> [{'row': N, 'full_name': str, 'username': str, 'grade': str}] (bo'sh qatorlar o'tkaziladi;
    `grade`, `english_level`, `russian_level` — ixtiyoriy ustunlar, xom matn: validate_rows tekshiradi).
    Fayl darajasidagi muammo — ApiError (400); qator xatolari validate_rows'da."""
    if upload.size > MAX_FILE_BYTES:
        raise _fail('Fayl hajmi 2 MB dan oshmasligi kerak.', 'file_too_large')
    name = (upload.name or '').lower()
    if name.endswith('.xlsx'):
        rows = _read_xlsx_rows(upload)
    elif name.endswith('.csv'):
        rows = _read_csv_rows(upload)
    else:
        raise _fail('Faqat .xlsx yoki .csv fayl qabul qilinadi.', 'invalid_file_type')

    header, items = None, []
    for number, row in enumerate(rows, start=1):
        cells = [_text(c) for c in row]
        if header is None:
            header = {c.lower(): i for i, c in enumerate(cells) if c}
            if 'full_name' not in header:
                raise _fail('"full_name" ustuni topilmadi (1-qatorda sarlavha: full_name, username).', 'missing_column')
            continue
        if not any(cells):
            continue
        if len(items) >= MAX_ROWS:
            raise ApiError(
                f"Bir martada ko'pi bilan {MAX_ROWS} ta o'quvchi yaratiladi: faylni bo'lib yuklang.", 'too_many_rows',
            )

        def cell(col, cells=cells):
            i = header.get(col)
            return cells[i] if i is not None and i < len(cells) else ''

        items.append({
            'row': number, 'full_name': cell('full_name'), 'username': cell('username'), 'grade': cell('grade'),
            'english_level': cell('english_level'), 'russian_level': cell('russian_level'),
        })
    if header is None:
        raise _fail("Fayl bo'sh.", 'empty_file')
    if not items:
        raise _fail("Faylda o'quvchi qatorlari topilmadi.", 'empty_file')
    return items


# --------------------------------------------------------------------------- tekshirish + yaratish

def validate_rows(items, name_order):
    """Qator xatolarini yig'adi va har bir qatorga first_name/last_name/username qo'shadi.
    Qaytaradi: errors = [{'row': N, 'errors': [...]}] (bo'sh bo'lsa hammasi to'g'ri)."""
    errors = {}

    def err(item, message):
        errors.setdefault(item['row'], []).append(message)

    # 1) ism
    for item in items:
        full = ' '.join(item['full_name'].split())
        item['full_name'] = full
        if not full:
            err(item, 'full_name majburiy.')
        elif full.startswith(FORMULA_START):
            err(item, "full_name '=', '+', '-' yoki '@' bilan boshlanmasligi kerak.")
        elif len(full) > MAX_FULL_NAME:
            err(item, f'full_name {MAX_FULL_NAME} belgidan oshmasligi kerak.')
        elif not any(c.isalpha() for c in full):
            err(item, "full_name harflardan iborat bo'lishi kerak.")
        else:
            item['first_name'], item['last_name'] = split_name(full, name_order)
        if item['username'].startswith(FORMULA_START):
            err(item, "username '=', '+', '-' yoki '@' bilan boshlanmasligi kerak.")
        # ixtiyoriy `grade` ustuni: bo'sh = form-maydondagi default; aks holda 1-11 butun son
        raw_grade = (item.get('grade') or '').strip()
        if raw_grade:
            if raw_grade.isascii() and raw_grade.isdigit() and GRADE_MIN <= int(raw_grade) <= GRADE_MAX:
                item['grade_level'] = int(raw_grade)
            else:
                err(item, f"grade {GRADE_MIN} dan {GRADE_MAX} gacha butun son bo'lishi kerak.")
        # ixtiyoriy `english_level` / `russian_level` ustunlari: bo'sh = tanlanmagan; aks holda A1..C1
        for col in ('english_level', 'russian_level'):
            raw_level = (item.get(col) or '').strip().upper()
            if not raw_level:
                continue
            if raw_level in LANGUAGE_LEVELS:
                item[col] = raw_level
            else:
                err(item, f"{col}: {LANGUAGE_LEVEL_ERROR}")

    # 2) berilgan username'lar: format, fayl ichida takror, DB'da band
    explicit = [i for i in items if i['username'] and not i['username'].startswith(FORMULA_START)]
    for item in explicit:
        if not USERNAME_RE.fullmatch(item['username']):
            err(item, "username 3-30 belgi, faqat lotin harf, raqam, nuqta, pastki chiziq va chiziqcha bo'lishi kerak.")
    seen = {}
    for item in explicit:
        key = item['username'].lower()
        if key in seen:
            err(item, f'username faylda takrorlangan (qator {seen[key]}).')
        else:
            seen[key] = item['row']
    db_taken = set(
        User.objects.annotate(lower_username=Lower('username'))
        .filter(lower_username__in=list(seen)).values_list('lower_username', flat=True)
    )
    for item in explicit:
        if item['username'].lower() in db_taken:
            err(item, f'"{item["username"]}" username band.')

    # 3) avto-generatsiya (berilganlar band qilingandan keyin)
    if not errors:
        auto = [i for i in items if not i['username']]
        taken = set(seen)
        bases = {i['row']: base_username(i['first_name'], i['last_name']) for i in auto}
        if bases:
            cond = Q()
            for prefix in {b[:24] for b in bases.values()}:
                cond |= Q(username__istartswith=prefix)
            taken |= set(
                User.objects.filter(cond).annotate(lower_username=Lower('username'))
                .values_list('lower_username', flat=True)
            )
        for item in auto:
            item['username'] = unique_username(bases[item['row']], taken)
    return [{'row': r, 'errors': e} for r, e in sorted(errors.items())]


def _hash_all(passwords):
    with ThreadPoolExecutor(max_workers=HASH_WORKERS) as pool:
        return list(pool.map(make_password, passwords))


@transaction.atomic
def _create(items, hashes, school_class, default_grade=None, actor=None):
    from apps.classes import services

    users = [
        User(
            username=i['username'], first_name=i['first_name'], last_name=i['last_name'], role=User.Role.STUDENT,
            must_change_password=True, password=h, grade_level=i.get('grade_level') or default_grade,
            english_level=i.get('english_level', ''), russian_level=i.get('russian_level', ''),
        )
        for i, h in zip(items, hashes, strict=True)
    ]
    User.objects.bulk_create(users)
    if not all(u.pk for u in users):  # RETURNING qo'llab-quvvatlanmasa
        by_name = {u.username.lower(): u.pk for u in User.objects.filter(username__in=[i['username'] for i in items])}
        for u in users:
            u.pk = by_name[u.username.lower()]
    services.sync_students_grade_classes([u for u in users if u.grade_level is not None])  # avto "{N}-sinf" guruhi
    added = 0
    if school_class is not None:
        added = services.add_students(school_class, student_ids=[u.pk for u in users], actor=actor)['added']
    return users, added


def create_students(items, school_class=None, default_grade=None, actor=None):
    """Tekshirilgan qatorlardan o'quvchilarni ATOMIK yaratadi (+ ixtiyoriy sinfga qo'shadi).
    Sinf darajasi: qatordagi `grade` ustuni (item['grade_level']) ustun, bo'sh bo'lsa `default_grade`.
    Qaytaradi: (accounts, class_added); accounts = [{'row','full_name','username','temporary_password'}]."""
    passwords = [
        generate_temp_password(User(username=i['username'], first_name=i['first_name'], last_name=i['last_name']))
        for i in items
    ]
    hashes = _hash_all(passwords)  # tranzaksiyadan TASHQARIDA: yozish qulfi hash vaqtida ushlanmaydi
    try:
        _users, added = _create(items, hashes, school_class, default_grade, actor)
    except IntegrityError:  # parallel so'rov username'ni band qilib qo'ydi
        raise ApiError("Username to'qnashuvi: parallel amal. Qayta urinib ko'ring.", 'conflict', status=409) from None
    accounts = [
        {'row': i['row'], 'full_name': i['full_name'], 'username': i['username'], 'temporary_password': p}
        for i, p in zip(items, passwords, strict=True)
    ]
    return accounts, added
