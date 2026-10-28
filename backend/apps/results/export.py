"""
Natijalar eksporti. `rows` — dict ro'yxati:
rank, student, username, classes, grade_level, language_level (test tiliga mos o'quvchi darajasi), attempt_number,
score, max_score, percentage, correct_answers,
total_questions, duration_seconds, tab_switches, device_switches, submit_reason (xom kod), finished_at
"""
import io
import logging
import os
from decimal import Decimal
from pathlib import Path
from xml.sax.saxutils import escape

from django.utils import timezone

from apps.tests_app.utils import clean_text, safe_cell

logger = logging.getLogger(__name__)

COLUMNS = [
    ('rank', '#'), ('student', 'O\'quvchi'), ('username', 'Username'), ('classes', 'Sinf'),
    ('grade_level', 'Sinf darajasi'), ('language_level', 'Til darajasi'),
    ('attempt_number', 'Urinish'),
    ('score', 'Ball'), ('max_score', 'Maks. ball'), ('percentage', 'Foiz (%)'),
    ('correct_answers', 'To\'g\'ri'), ('total_questions', 'Savollar'),
    ('duration_seconds', 'Vaqt (s)'), ('tab_switches', 'Tab almashtirish'),
    ('device_switches', 'Qurilma almashtirish'), ('submit_reason', 'Yakunlanish sababi'),
    ('finished_at', 'Tugatilgan'),
]

# Xom `submit_reason` kodi -> hisobot matni (modeldagi SubmitReason bilan bir xil qiymatlar)
SUBMIT_REASON_LABELS = {
    'manual': "Qo'lda", 'timeout': 'Vaqt tugadi', 'leave_limit': 'Oynadan chiqdi (avto)',
    'test_closed': 'Test yakunlandi',
}


NUMERIC_KEYS = ('score', 'max_score', 'percentage')  # kasr bo'lishi mumkin: xlsx'da SON hujayra, pdf'da toza matn
XLSX_NUMBER_FORMAT = '0.0#'  # 5 -> 5.0, 0.9 -> 0.9, 10.65 -> 10.65


def format_number(value):
    """Ball/foiz matni (PDF): ortiqcha nollarsiz — 50.00 -> '50', 5.30 -> '5.3', 0.9 -> '0.9'."""
    d = Decimal(str(value))
    text = format(d.quantize(Decimal('0.01')).normalize(), 'f')
    return text


def _fmt(key, value):
    if value is None:
        return ''
    if key == 'submit_reason':
        return SUBMIT_REASON_LABELS.get(value, '')
    if key == 'finished_at':
        # DB'da UTC saqlanadi; hisobotda foydalanuvchi mahalliy vaqti (settings.TIME_ZONE = Asia/Tashkent)
        if timezone.is_aware(value):
            value = timezone.localtime(value)
        return value.strftime('%Y-%m-%d %H:%M')
    if key in NUMERIC_KEYS:
        return float(Decimal(str(value)))  # Decimal -> float str orqali: 0.9 aynan 0.9 (float shovqini yo'q)
    return value


def build_results_xlsx(test, rows):
    from openpyxl import Workbook
    from openpyxl.styles import Font

    wb = Workbook()
    ws = wb.active
    ws.title = 'Natijalar'
    ws.append([safe_cell(f'{test.title} ({test.test_code})')])
    ws['A1'].font = Font(bold=True, size=13)
    ws.append([label for _, label in COLUMNS])
    for cell in ws[2]:
        cell.font = Font(bold=True)
    numeric_cols = [i for i, (key, _) in enumerate(COLUMNS, start=1) if key in NUMERIC_KEYS]
    for row in rows:
        ws.append([safe_cell(_fmt(key, row.get(key))) for key, _ in COLUMNS])
        for i in numeric_cols:
            ws.cell(row=ws.max_row, column=i).number_format = XLSX_NUMBER_FORMAT
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


_FONT_CACHE = {}

# Tartib muhim: birinchi mavjud (va yuklanadigan) shrift ishlatiladi.
PDF_FONT_CANDIDATES = [
    # Windows
    r'C:\Windows\Fonts\arial.ttf',
    r'C:\Windows\Fonts\segoeui.ttf',
    r'C:\Windows\Fonts\calibri.ttf',
    r'C:\Windows\Fonts\tahoma.ttf',
    # Boshqa OS: loyiha ichidagi DejaVu (backend/assets/fonts) - tizimga o'rnatish shart emas
    str(Path(__file__).resolve().parents[2] / 'assets' / 'fonts' / 'DejaVuSans.ttf'),
    # Linux
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/TTF/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
    '/usr/share/fonts/liberation/LiberationSans-Regular.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSans.ttf',
    # macOS
    '/Library/Fonts/Arial.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
]


def _pdf_font():
    """Unicode (lotin kengaytmalari/kirill) qo'llaydigan TTF shrift; topilmasa Helvetica."""
    if 'name' in _FONT_CACHE:
        return _FONT_CACHE['name']
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    name = 'Helvetica'
    for path in PDF_FONT_CANDIDATES:
        if os.path.exists(path):
            try:
                pdfmetrics.registerFont(TTFont('ExportFont', path))
                name = 'ExportFont'
                _FONT_CACHE['path'] = path
                break
            except Exception:
                logger.warning('PDF shrifti yuklanmadi: %s', path, exc_info=True)
    if name == 'Helvetica':
        logger.warning(
            "Unicode TTF shrift topilmadi (%s). PDF Helvetica bilan chiziladi: oʻ/gʻ va kirill harflar "
            "to'g'ri chiqmaydi. DejaVuSans o'rnating (Linux: fonts-dejavu-core) yoki PDF_FONT_CANDIDATES ga "
            "yo'l qo'shing.",
            ', '.join(PDF_FONT_CANDIDATES[:3]) + ', ...',
        )
    _FONT_CACHE['name'] = name
    return name


def pdf_missing_glyphs(text):
    """Tanlangan PDF shriftida bo'lmagan belgilar to'plami (Helvetica bo'lsa: Latin-1 dan tashqari belgilar)."""
    if _pdf_font() == 'ExportFont':
        from reportlab.pdfbase import pdfmetrics

        face = pdfmetrics.getFont('ExportFont').face
        return {ch for ch in text if not ch.isspace() and ord(ch) not in face.charToGlyph}
    return {ch for ch in text if ord(ch) > 255}


def build_results_pdf(test, rows):
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    font = _pdf_font()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=landscape(A4), leftMargin=24, rightMargin=24, topMargin=24, bottomMargin=24)
    title_style = ParagraphStyle('t', parent=getSampleStyleSheet()['Title'], fontName=font)
    cell_style = ParagraphStyle('c', fontName=font, fontSize=8, leading=10)

    def p(text):
        return Paragraph(escape(clean_text(text)), cell_style)

    data = [[p(label) for _, label in COLUMNS]]
    for row in rows:
        data.append([
            p(
                format_number(row[key]) if key in NUMERIC_KEYS and row.get(key) is not None
                else str(_fmt(key, row.get(key)))
            )
            for key, _ in COLUMNS
        ])
    table = Table(data, repeatRows=1)
    table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#e5e7f5')),
        ('GRID', (0, 0), (-1, -1), 0.4, colors.grey),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
    ]))
    doc.build([
        Paragraph(escape(clean_text(f'{test.title} ({test.test_code})')), title_style),
        Spacer(1, 8),
        table,
    ])
    return buf.getvalue()
