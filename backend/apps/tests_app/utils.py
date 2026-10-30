"""
Test kodi generatori + savollarni Excel import/export va Word export.

EXCEL IMPORT FORMATI (1-qator sarlavha, .xlsx, ustun tartibi muhim emas):
    text         (majburiy)  savol matni
    type         single | multiple | true_false | short_answer   (bo'sh = single; short_answer uchun "short" va
                 "qisqa" ham qabul qilinadi)
    option_a ... option_f    variantlar (kamida 2 ta; ko'pi bilan 6 ta); short_answer da BO'SH bo'lishi shart
    correct      (majburiy)  to'g'ri variant harf(lar)i: "B"  yoki  "A,C" (multiple)
                             true_false da variantlar bo'sh bo'lsa avtomatik "Rost"/"Yolg'on"
                             yaratiladi va correct = A | B | true | false
                             short_answer da: qabul qilinadigan javob(lar) matni, "|" bilan ajratiladi:
                             "25" yoki "[-3;5] | -3<=x<=5" (javob ichidagi "|" ni "\\|" deb yozing)
    points       ball: 0.1 .. 100, ko'pi bilan 2 ta kasr belgi; "0.9" ham, "0,9" ham qabul qilinadi (bo'sh = 1)
    difficulty   easy | medium | hard (bo'sh = medium)
    has_formula  true/false/1/0/yes/no (bo'sh = false)
"""
import io
import re
import secrets
import string
import zipfile
from decimal import Decimal, InvalidOperation

CODE_ALPHABET = string.ascii_uppercase + string.digits
CODE_LENGTH = 6
CODE_PREFIX = 'BM-'

MAX_IMPORT_BYTES = 5 * 1024 * 1024
MAX_IMPORT_ROWS = 1000
# sarlavha ustunlari 12 ta (type, text, option_a..f, correct, points, difficulty, has_formula) + zaxira
MAX_IMPORT_COLS = 20
MIN_POINTS, MAX_POINTS = Decimal('0.1'), Decimal('100')

# --- .xlsx = zip: "zip-bomb" / DoS himoyasi (parse_questions_workbook ochishdan OLDIN tekshiradi)
MAX_ZIP_ENTRIES = 200
MAX_UNCOMPRESSED_TOTAL = 20 * 1024 * 1024  # barcha ichki fayllar dekompressiyasi yig'indisi
MAX_SHEET_XML_BYTES = 15 * 1024 * 1024  # bitta worksheet XML
MAX_COMPRESSION_RATIO = 200  # (file_size > 1 MB bo'lgan) ichki fayl uchun
# openpyxl katakni ~17 mks da o'qiydi: 16384 ustun x 1001 qator bo'sh `<c/>` 286 s ishlatgan. Hajm (bayt) limiti
# yetmaydi (bo'sh katak 4 bayt) -> katak va qator SONI ham cheklanadi (legit fayl: 1000 qator x ~12 ustun).
MAX_SHEET_CELLS = 100_000
MAX_SHEET_ROWS = 20_000
_CELL_TAG = re.compile(rb'<c[ />]')
_ROW_TAG = re.compile(rb'<row[ />]')
_POINTS_RE = re.compile(r'[0-9]{1,3}([.,][0-9]{1,6})?')  # faqat ASCII raqamlar (\d Unicode raqamlarni ham o'tkazadi)
OPTION_LETTERS = 'ABCDEF'
QUESTION_TYPES = ('single', 'multiple', 'true_false', 'short_answer')
SHORT_TYPE_ALIASES = {name: 'short_answer' for name in ('short', 'qisqa', 'open', 'qisqa javob')}
ANSWER_SEPARATOR = '|'
DIFFICULTIES = ('easy', 'medium', 'hard')
# Word eksportidagi savol rasmlari: tezlik/hajm cheklovlari
DOCX_MAX_IMAGES = 50  # bitta hujjatga ko'pi bilan N ta rasm (qolganlari jimgina o'tkaziladi)
DOCX_MAX_IMAGE_BYTES = 5 * 1024 * 1024  # bitta rasm fayli
DOCX_MAX_IMAGE_PIXELS = 25_000_000  # bomba himoyasi
DOCX_MAX_IMAGE_WIDTH_CM = 12
EXPORT_HEADERS = ['type', 'text'] + [f'option_{c.lower()}' for c in OPTION_LETTERS] + [
    'correct', 'points', 'difficulty', 'has_formula',
]

_FORMULA_PREFIXES = ('=', '+', '-', '@', '\t', '\r')
_CONTROL_CHARS = re.compile(r'[\x00-\x08\x0b\x0c\x0e-\x1f]')


def generate_test_code():
    """Unikal test kodi, masalan: BM-A1B2C3."""
    from .models import Test

    while True:
        code = CODE_PREFIX + ''.join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))
        if not Test.objects.filter(test_code=code).exists():
            return code


# --------------------------------------------------------------------------- helpers

def clean_text(value):
    """XML/Office uchun yaroqsiz boshqaruv belgilarini olib tashlaydi."""
    return _CONTROL_CHARS.sub('', str(value))


def safe_cell(value):
    """Excel formula-injection: =, +, -, @ bilan boshlanadigan matn oldiga ' qo'yiladi."""
    if isinstance(value, str):
        value = clean_text(value)
        if value.startswith(_FORMULA_PREFIXES):
            return "'" + value
    return value


def _unescape_cell(text):
    """safe_cell ning teskarisi (export -> import aylanishi toza bo'lishi uchun)."""
    if len(text) > 1 and text[0] == "'" and text[1] in '=+-@':
        return text[1:]
    return text


def _cell_text(value):
    if value is None:
        return ''
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, float) and value.is_integer():
        value = int(value)
    return _unescape_cell(str(value).strip())


def split_accepted(raw):
    """"a | b\\|c" -> ['a', 'b|c']: javoblar "|" bilan ajratiladi, "\\|" — javob ichidagi "|" belgisi."""
    parts, cur, i = [], [], 0
    raw = str(raw)
    while i < len(raw):
        ch = raw[i]
        if ch == '\\' and raw[i + 1:i + 2] == ANSWER_SEPARATOR:
            cur.append(ANSWER_SEPARATOR)
            i += 2
            continue
        if ch == ANSWER_SEPARATOR:
            parts.append(''.join(cur))
            cur = []
        else:
            cur.append(ch)
        i += 1
    parts.append(''.join(cur))
    return [p.strip() for p in parts if p.strip()]


def join_accepted(values):
    """split_accepted ning teskarisi (eksport): javoblar " | " bilan, ichidagi "|" -> "\\|"."""
    return f' {ANSWER_SEPARATOR} '.join(str(v).replace(ANSWER_SEPARATOR, '\\' + ANSWER_SEPARATOR) for v in values)


def _to_bool(text):
    return text.strip().lower() in ('1', 'true', 'yes', 'y', 'ha', 'x')


# --------------------------------------------------------------------------- import

class ImportFileError(Exception):
    pass


def _is_sheet(filename):
    return filename.startswith('xl/worksheets/') and filename.endswith('.xml')


def check_xlsx_safety(file_obj):
    """.xlsx (zip) ni ochishdan oldin zip-bomb belgilarini tekshiradi; xavfli bo'lsa ImportFileError.

    1) e'lon qilingan o'lchamlar (infolist) bo'yicha tez rad etish; 2) e'longa ISHONMASDAN, ichki fayllarni
    bo'laklab (chunk) dekompressiya qilib haqiqiy hajm/katak/qator sonini sanash: limitdan oshishi bilan to'xtaydi,
    shuning uchun yolg'on sarlavhali bomba ham ko'p resurs ishlata olmaydi.
    """
    too_big = ImportFileError(
        'Excel fayl juda katta yoki murakkab (xavfsizlik cheklovi). Faqat savollar jadvalini saqlang.'
    )
    try:
        zf = zipfile.ZipFile(file_obj)
    except zipfile.BadZipFile:
        raise ImportFileError("Excel faylni o'qib bo'lmadi (yaroqsiz .xlsx).") from None
    with zf:
        infos = zf.infolist()
        if len(infos) > MAX_ZIP_ENTRIES:
            raise too_big
        if sum(i.file_size for i in infos) > MAX_UNCOMPRESSED_TOTAL:
            raise too_big
        for i in infos:
            if i.file_size > 1024 * 1024 and i.file_size / max(i.compress_size, 1) > MAX_COMPRESSION_RATIO:
                raise too_big
            if _is_sheet(i.filename) and i.file_size > MAX_SHEET_XML_BYTES:
                raise too_big
        total = 0
        try:
            for i in infos:
                is_sheet = _is_sheet(i.filename)
                size = cells = rows = 0
                tail = b''
                with zf.open(i) as f:
                    while chunk := f.read(64 * 1024):
                        size += len(chunk)
                        total += len(chunk)
                        if total > MAX_UNCOMPRESSED_TOTAL or (is_sheet and size > MAX_SHEET_XML_BYTES):
                            raise too_big
                        if is_sheet:
                            data = tail + chunk
                            cells += len(_CELL_TAG.findall(data))
                            rows += len(_ROW_TAG.findall(data))
                            tail = data[-6:]  # teg chunk chegarasida bo'linib ketsa ham topiladi
                            if cells > MAX_SHEET_CELLS or rows > MAX_SHEET_ROWS:
                                raise too_big
        except (zipfile.BadZipFile, EOFError, OSError, RuntimeError, NotImplementedError):
            raise ImportFileError("Excel faylni o'qib bo'lmadi (yaroqsiz .xlsx).") from None
    file_obj.seek(0)


def parse_questions_workbook(file_obj):
    """
    .xlsx dan savollarni o'qiydi.
    Qaytaradi: (items, errors)
      items  = [{'row': 2, 'data': {question_type, text, points, difficulty, has_formula, choices:[...]}}]
      errors = [{'row': 3, 'errors': ['...']}]
    ImportFileError — fayl yaroqsiz bo'lsa.
    """
    from openpyxl import load_workbook

    if getattr(file_obj, 'size', 0) > MAX_IMPORT_BYTES:
        raise ImportFileError('Fayl hajmi 5 MB dan oshmasligi kerak.')
    name = getattr(file_obj, 'name', '') or ''
    if not name.lower().endswith('.xlsx'):
        raise ImportFileError('Faqat .xlsx fayl qabul qilinadi.')
    check_xlsx_safety(file_obj)
    try:
        wb = load_workbook(file_obj, read_only=True, data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True, max_row=MAX_IMPORT_ROWS + 1, max_col=MAX_IMPORT_COLS))
        wb.close()
    except Exception:
        raise ImportFileError('Excel faylni o\'qib bo\'lmadi (yaroqsiz .xlsx).')
    if not rows:
        raise ImportFileError('Fayl bo\'sh.')

    header = [_cell_text(h).lower() for h in rows[0]]
    col = {name: i for i, name in enumerate(header) if name}
    for required in ('text', 'correct'):
        if required not in col:
            raise ImportFileError(f'"{required}" ustuni topilmadi (1-qatorda sarlavha bo\'lishi kerak).')
    if len(rows) - 1 > MAX_IMPORT_ROWS:
        raise ImportFileError(f'Bir martada ko\'pi bilan {MAX_IMPORT_ROWS} ta savol import qilinadi.')

    def get(row, name):
        i = col.get(name)
        return _cell_text(row[i]) if i is not None and i < len(row) else ''

    items, errors = [], []
    for idx, row in enumerate(rows[1:], start=2):
        if all(_cell_text(v) == '' for v in row):
            continue
        errs = []
        text = get(row, 'text')
        qtype = (get(row, 'type') or 'single').lower()
        qtype = SHORT_TYPE_ALIASES.get(qtype, qtype)
        if not text:
            errs.append('Savol matni bo\'sh.')
        if qtype not in QUESTION_TYPES:
            errs.append(f'Noma\'lum savol turi: "{qtype}".')

        options = {}
        for letter in OPTION_LETTERS:
            val = get(row, f'option_{letter.lower()}')
            if val:
                options[letter] = val
        if qtype == 'true_false' and not options:
            options = {'A': 'Rost', 'B': "Yolg'on"}  # frontend savol muharriri bilan bir xil matnlar

        correct = set()
        accepted = []
        if qtype == 'short_answer':
            # Qisqa javob: variantlar yo'q, "correct" — qabul qilinadigan javob(lar) matni ("|" bilan ajratilgan)
            if options:
                errs.append("Qisqa javob savolida variantlar (option_a...) bo'sh bo'lishi kerak.")
            accepted = split_accepted(get(row, 'correct'))
            if not accepted:
                errs.append('"correct" ustuni bo\'sh (qisqa javob uchun to\'g\'ri javobni yozing).')
            options = {}
        else:
            tokens = [t for t in re.split(r'[\s,;]+', get(row, 'correct')) if t]
            for t in tokens:
                up = t.upper()
                if qtype == 'true_false' and t.lower() in ('true', 'false'):
                    up = 'A' if t.lower() == 'true' else 'B'
                if up in options:
                    correct.add(up)
                else:
                    errs.append(f'"correct" dagi "{t}" mavjud variantga mos emas.')
            if not tokens:
                errs.append('"correct" ustuni bo\'sh.')

        points_raw = get(row, 'points')
        points = Decimal('1')
        if points_raw:
            points = parse_points(points_raw)
            if points is None:
                errs.append(
                    f"Ball {MIN_POINTS} dan {MAX_POINTS} gacha son bo'lishi kerak (ko'pi bilan 2 ta kasr belgi, "
                    f"masalan 0.9 yoki 0,9): \"{points_raw[:30]}\"."
                )
        difficulty = (get(row, 'difficulty') or 'medium').lower()
        if difficulty not in DIFFICULTIES:
            errs.append(f'Qiyinlik noto\'g\'ri: "{difficulty}".')

        if errs:
            errors.append({'row': idx, 'errors': errs})
            continue
        data = {
            'question_type': qtype,
            'text': text,
            'points': points,
            'difficulty': difficulty,
            'has_formula': _to_bool(get(row, 'has_formula')),
            'choices': [
                {'text': t, 'is_correct': letter in correct, 'order': i}
                for i, (letter, t) in enumerate(sorted(options.items()))
            ],
        }
        if qtype == 'short_answer':
            data['accepted_answers'] = accepted
        items.append({'row': idx, 'data': data})
    if not items and not errors:
        raise ImportFileError('Faylda savollar topilmadi.')
    return items, errors


def parse_points(raw):
    """Ball matni -> Decimal | None. "0.9" va "0,9" (vergul), "2", "2.0". 0.1..100, <= 2 ta kasr belgi; aks holda None.
    "1e999", "inf", "nan", "-1" kabilar None (regex faqat raqam/nuqta/vergul)."""
    raw = raw.strip()
    if len(raw) > 12 or not _POINTS_RE.fullmatch(raw):
        return None
    try:
        value = Decimal(raw.replace(',', '.'))
    except InvalidOperation:
        return None
    if value != value.quantize(Decimal('0.01')) or not (MIN_POINTS <= value <= MAX_POINTS):
        return None
    return value.quantize(Decimal('0.01'))


def format_points(value):
    """Ball matni (eksport/hujjat): ortiqcha nollarsiz — Decimal('1.00') -> '1', Decimal('0.90') -> '0.9'."""
    return format(Decimal(value).quantize(Decimal('0.01')).normalize(), 'f')


def build_template_xlsx():
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.title = 'questions'
    ws.append(EXPORT_HEADERS)
    ws.append(['single', '2+2 nechiga teng?', '3', '4', '5', '', '', '', 'B', 1, 'easy', 'false'])
    ws.append(['multiple', 'Tub sonlarni tanlang', '2', '4', '7', '9', '', '', 'A,C', 2, 'medium', 'false'])
    ws.append(['true_false', 'Yer yumaloq.', '', '', '', '', '', '', 'true', 1, 'easy', 'false'])
    # Qisqa javob: variantlar bo'sh, "correct" — qabul qilinadigan javob(lar), "|" bilan ajratiladi
    ws.append(['short_answer', '12 va 13 ning ko\'paytmasi?', '', '', '', '', '', '', '156', 1, 'easy', 'false'])
    ws.append([
        'short_answer', '2x-4=0 tenglamani yeching.', '', '', '', '', '', '', 'x=2 | 2', 1, 'medium', 'false',
    ])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# --------------------------------------------------------------------------- export

def _question_row(q):
    if q.question_type == 'short_answer':  # variantlar o'rniga — qabul qilinadigan javoblar ("|" bilan)
        return [
            q.question_type, q.text, *([''] * len(OPTION_LETTERS)), join_accepted(q.accepted_answers or []),
            float(q.points), q.difficulty, 'true' if q.has_formula else 'false',
        ]
    choices = list(q.choices.all())
    letters = OPTION_LETTERS[: len(choices)]
    correct = ','.join(ch for ch, c in zip(letters, choices) if c.is_correct)
    opts = [c.text for c in choices] + [''] * (len(OPTION_LETTERS) - len(choices))
    return [
        q.question_type, q.text, *opts[: len(OPTION_LETTERS)], correct, float(q.points), q.difficulty,
        'true' if q.has_formula else 'false',
    ]


def export_questions_xlsx(questions):
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.title = 'questions'
    ws.append(EXPORT_HEADERS)
    for q in questions:
        ws.append([safe_cell(v) for v in _question_row(q)])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _load_question_image(question):
    """Savol rasmini (BytesIO, docx qabul qiladigan format) qaytaradi; fayl yo'q/buzuq/katta bo'lsa None."""
    if not getattr(question, 'image', None):
        return None
    try:
        from PIL import Image

        with question.image.open('rb') as f:
            raw = f.read(DOCX_MAX_IMAGE_BYTES + 1)
        if len(raw) > DOCX_MAX_IMAGE_BYTES:
            return None
        with Image.open(io.BytesIO(raw)) as im:
            if im.width * im.height > DOCX_MAX_IMAGE_PIXELS:
                return None
            fmt = (im.format or '').upper()
            if fmt in ('PNG', 'JPEG', 'GIF', 'BMP'):
                return io.BytesIO(raw)
            out = io.BytesIO()  # WEBP va boshqalar -> PNG (python-docx ularni o'qiy olmaydi)
            im.convert('RGBA' if 'A' in im.getbands() else 'RGB').save(out, format='PNG')
            out.seek(0)
            return out
    except Exception:  # fayl yo'q, buzuq rasm, ruxsat — eksport yiqilmasin
        return None


def export_questions_docx(test, questions):
    from docx import Document
    from docx.shared import Cm

    doc = Document()
    doc.add_heading(clean_text(test.title), level=1)
    doc.add_paragraph(f'Kod: {test.test_code}  |  Davomiyligi: {test.duration_minutes} daqiqa')
    key, short_key = [], []
    images_left = DOCX_MAX_IMAGES
    for n, q in enumerate(questions, start=1):
        doc.add_paragraph(clean_text(f'{n}. {q.text} ({format_points(q.points)} ball)'))
        if images_left > 0:
            image = _load_question_image(q)
            if image is not None:
                try:
                    shape = doc.add_picture(image)
                    max_width = Cm(DOCX_MAX_IMAGE_WIDTH_CM)
                    if shape.width > max_width:  # proporsiyani saqlab kichraytiramiz (kichik rasm kattalashtirilmaydi)
                        shape.height = int(shape.height * max_width / shape.width)
                        shape.width = max_width
                    images_left -= 1
                except Exception:
                    pass
        if q.question_type == 'short_answer':
            # variantlar yo'q; javob(lar) kalitda alohida abzatsda (javob ichidagi ";" kalitni buzmasin)
            short_key.append(f'{n}-Javob: {join_accepted(q.accepted_answers or [])}')
            continue
        choices = list(q.choices.all())
        for letter, c in zip(OPTION_LETTERS, choices):
            doc.add_paragraph(clean_text(f'{letter}) {c.text}'), style='List Bullet')
        key.append(f'{n}-' + ','.join(ch for ch, c in zip(OPTION_LETTERS, choices) if c.is_correct))
    doc.add_heading('Javoblar kaliti', level=2)
    if key:
        doc.add_paragraph(clean_text('; '.join(key)))
    for line in short_key:
        doc.add_paragraph(clean_text(line))
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def clone_question_to_test(question, test, order):
    """Savol va variantlarini testga nusxalaydi (rasm fayli ulashiladi, qayta yozilmaydi)."""
    from .models import Choice, Question

    new_q = Question.objects.create(
        test=test,
        question_type=question.question_type,
        text=question.text,
        image=question.image.name if question.image else None,
        has_formula=question.has_formula,
        difficulty=question.difficulty,
        points=question.points,
        order=order,
        accepted_answers=list(question.accepted_answers or []),
    )
    Choice.objects.bulk_create([
        Choice(question=new_q, text=c.text, is_correct=c.is_correct, order=c.order)
        for c in question.choices.all()
    ])
    return new_q
