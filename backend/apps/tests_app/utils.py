"""
Test kodi generatori + savollarni Excel import/export va Word export.

EXCEL IMPORT FORMATI (1-qator sarlavha, .xlsx, ustun tartibi muhim emas):
    text         (majburiy)  savol matni
    type         single | multiple | true_false   (bo'sh = single)
    option_a ... option_f    variantlar (kamida 2 ta; ko'pi bilan 6 ta)
    correct      (majburiy)  to'g'ri variant harf(lar)i: "B"  yoki  "A,C" (multiple)
                             true_false da variantlar bo'sh bo'lsa avtomatik "True"/"False"
                             yaratiladi va correct = A | B | true | false
    points       ball (bo'sh = 1)
    difficulty   easy | medium | hard (bo'sh = medium)
    has_formula  true/false/1/0/yes/no (bo'sh = false)
"""
import io
import re
import secrets
import string

CODE_ALPHABET = string.ascii_uppercase + string.digits
CODE_LENGTH = 6
CODE_PREFIX = 'BM-'

MAX_IMPORT_BYTES = 5 * 1024 * 1024
MAX_IMPORT_ROWS = 1000
OPTION_LETTERS = 'ABCDEF'
QUESTION_TYPES = ('single', 'multiple', 'true_false')
DIFFICULTIES = ('easy', 'medium', 'hard')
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


def _to_bool(text):
    return text.strip().lower() in ('1', 'true', 'yes', 'y', 'ha', 'x')


# --------------------------------------------------------------------------- import

class ImportFileError(Exception):
    pass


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
    try:
        wb = load_workbook(file_obj, read_only=True, data_only=True)
        ws = wb.active
        rows = list(ws.iter_rows(values_only=True, max_row=MAX_IMPORT_ROWS + 1))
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
            options = {'A': 'True', 'B': 'False'}

        tokens = [t for t in re.split(r'[\s,;]+', get(row, 'correct')) if t]
        correct = set()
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
        try:
            points = int(float(points_raw)) if points_raw else 1
        except ValueError:
            points = 1
            errs.append(f'Ball noto\'g\'ri: "{points_raw}".')
        difficulty = (get(row, 'difficulty') or 'medium').lower()
        if difficulty not in DIFFICULTIES:
            errs.append(f'Qiyinlik noto\'g\'ri: "{difficulty}".')

        if errs:
            errors.append({'row': idx, 'errors': errs})
            continue
        items.append({
            'row': idx,
            'data': {
                'question_type': qtype,
                'text': text,
                'points': points,
                'difficulty': difficulty,
                'has_formula': _to_bool(get(row, 'has_formula')),
                'choices': [
                    {'text': t, 'is_correct': letter in correct, 'order': i}
                    for i, (letter, t) in enumerate(sorted(options.items()))
                ],
            },
        })
    if not items and not errors:
        raise ImportFileError('Faylda savollar topilmadi.')
    return items, errors


def build_template_xlsx():
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.title = 'questions'
    ws.append(EXPORT_HEADERS)
    ws.append(['single', '2+2 nechiga teng?', '3', '4', '5', '', '', '', 'B', 1, 'easy', 'false'])
    ws.append(['multiple', 'Tub sonlarni tanlang', '2', '4', '7', '9', '', '', 'A,C', 2, 'medium', 'false'])
    ws.append(['true_false', 'Yer yumaloq.', '', '', '', '', '', '', 'true', 1, 'easy', 'false'])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


# --------------------------------------------------------------------------- export

def _question_row(q):
    choices = list(q.choices.all())
    letters = OPTION_LETTERS[: len(choices)]
    correct = ','.join(ch for ch, c in zip(letters, choices) if c.is_correct)
    opts = [c.text for c in choices] + [''] * (len(OPTION_LETTERS) - len(choices))
    return [
        q.question_type, q.text, *opts[: len(OPTION_LETTERS)], correct, q.points, q.difficulty,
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


def export_questions_docx(test, questions):
    from docx import Document

    doc = Document()
    doc.add_heading(clean_text(test.title), level=1)
    doc.add_paragraph(f'Kod: {test.test_code}  |  Davomiyligi: {test.duration_minutes} daqiqa')
    key = []
    for n, q in enumerate(questions, start=1):
        doc.add_paragraph(clean_text(f'{n}. {q.text} ({q.points} ball)'))
        choices = list(q.choices.all())
        for letter, c in zip(OPTION_LETTERS, choices):
            doc.add_paragraph(clean_text(f'{letter}) {c.text}'), style='List Bullet')
        key.append(f'{n}-' + ','.join(ch for ch, c in zip(OPTION_LETTERS, choices) if c.is_correct))
    doc.add_heading('Javoblar kaliti', level=2)
    doc.add_paragraph(clean_text('; '.join(key)))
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
    )
    Choice.objects.bulk_create([
        Choice(question=new_q, text=c.text, is_correct=c.is_correct, order=c.order)
        for c in question.choices.all()
    ])
    return new_q
