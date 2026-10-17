"""
Natijalar eksporti. `rows` — dict ro'yxati:
rank, student, username, attempt_number, score, max_score, percentage, correct_answers,
total_questions, duration_seconds, tab_switches, finished_at
"""
import io
import os
from xml.sax.saxutils import escape

from apps.tests_app.utils import clean_text, safe_cell

COLUMNS = [
    ('rank', '#'), ('student', 'O\'quvchi'), ('username', 'Username'), ('attempt_number', 'Urinish'),
    ('score', 'Ball'), ('max_score', 'Maks. ball'), ('percentage', 'Foiz (%)'),
    ('correct_answers', 'To\'g\'ri'), ('total_questions', 'Savollar'),
    ('duration_seconds', 'Vaqt (s)'), ('tab_switches', 'Tab almashtirish'), ('finished_at', 'Tugatilgan'),
]


def _fmt(key, value):
    if value is None:
        return ''
    if key == 'finished_at':
        return value.strftime('%Y-%m-%d %H:%M')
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
    for row in rows:
        ws.append([safe_cell(_fmt(key, row.get(key))) for key, _ in COLUMNS])
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


_FONT_CACHE = {}


def _pdf_font():
    """Unicode (lotin kengaytmalari/kirill) qo'llaydigan TTF shrift; topilmasa Helvetica."""
    if 'name' in _FONT_CACHE:
        return _FONT_CACHE['name']
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    candidates = [
        r'C:\Windows\Fonts\arial.ttf',
        '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
        '/Library/Fonts/Arial.ttf',
    ]
    name = 'Helvetica'
    for path in candidates:
        if os.path.exists(path):
            try:
                pdfmetrics.registerFont(TTFont('ExportFont', path))
                name = 'ExportFont'
                break
            except Exception:
                continue
    _FONT_CACHE['name'] = name
    return name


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
        data.append([p(str(_fmt(key, row.get(key)))) for key, _ in COLUMNS])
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
