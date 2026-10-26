"""
Sertifikat (PDF) va ommaviy tekshiruv.

QOIDALAR
- Kod: 10 belgi, katta lotin harf + raqam, chalkash belgilarsiz (0/O/1/I/L yo'q), `secrets` bilan. Birinchi so'ralganda
  hosil bo'ladi (ensure_certificate_code), keyin o'zgarmaydi. DB'da unique.
- Daraja FOIZ bo'yicha (Decimal): >=90 I daraja diplomi, >=75 II, >=60 III, aks holda Ishtirokchi sertifikati.
  Foiz sifatida urinishda saqlangan `percentage` (allaqachon 2 belgigacha ROUND_HALF_UP) ishlatiladi, ya'ni PDF/API'da
  ko'rinadigan foiz bilan daraja har doim mos keladi (89.99 -> II, 90.00 -> I).
- Ball ko'rinishi: o'quvchi o'z BALLINI har doim ko'radi (show_results eng past darajasi `score_only` ham ballni beradi;
  `answers_locked` faqat to'g'ri javoblarni yashiradi). Shu sababli `score_visible_to_student` hozir tugallangan
  urinish uchun True. Qoida bitta joyda (shu funksiya): kelajakda ball yashirin bo'lsa PDF 403 certificate_unavailable,
  `certificate_available=false`, ommaviy tekshiruv esa ballsiz (score=null, degree=null) javob qaytaradi.
- Shrift: loyihaga qo'shilgan DejaVu Sans (backend/assets/fonts, Bitstream Vera/DejaVu litsenziyasi) — lotin (oʻ gʻ),
  kirill (Ғ Қ Ў Ҳ) qo'llaydi va OS shriftlariga bog'liq emas (Docker'da ham ishlaydi).
"""
import io
import logging
import math
import re
import secrets
from decimal import Decimal
from pathlib import Path

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.utils import timezone

from apps.tests_app.models import Question
from apps.tests_app.utils import clean_text

from .export import format_number
from .models import TestAttempt

logger = logging.getLogger(__name__)

CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'  # 0, O, 1, I, L yo'q
CODE_LENGTH = 10
_CODE_RE = re.compile(rf'^[{CODE_ALPHABET}]{{{CODE_LENGTH}}}$')

# (minimal foiz, daraja matni, diplommi) — kamayish tartibida
DEGREES = (
    (Decimal('90'), 'I daraja diplomi', True),
    (Decimal('75'), 'II daraja diplomi', True),
    (Decimal('60'), 'III daraja diplomi', True),
)
PARTICIPANT = 'Ishtirokchi sertifikati'


# ----------------------------------------------------------------- kod

def generate_code():
    return ''.join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))


def normalize_code(raw):
    """Foydalanuvchi kiritgan kodni kanonik ko'rinishga keltiradi: katta harf, bo'shliq/chiziq/boshqa belgilarsiz.
    Yaroqsiz (uzunlik/alifbo mos emas) bo'lsa None."""
    code = re.sub(r'[^A-Za-z0-9]', '', raw or '').upper()
    return code if _CODE_RE.match(code) else None


def display_code(code):
    return f'{code[:5]}-{code[5:]}'


def ensure_certificate_code(attempt):
    """Kod yo'q bo'lsa hosil qiladi (parallel so'rovlarda ham bitta kod: shartli UPDATE). Kodni qaytaradi."""
    if attempt.certificate_code:
        return attempt.certificate_code
    for _ in range(20):
        code = generate_code()
        try:
            with transaction.atomic():
                updated = TestAttempt.objects.filter(pk=attempt.pk, certificate_code__isnull=True).update(
                    certificate_code=code
                )
        except IntegrityError:  # kod to'qnashuvi (juda kam) — qayta urinamiz
            continue
        if updated:
            attempt.certificate_code = code
            return code
        attempt.refresh_from_db(fields=['certificate_code'])  # boshqa so'rov ulgurdi
        if attempt.certificate_code:
            return attempt.certificate_code
    raise RuntimeError('Sertifikat kodini hosil qilib bo\'lmadi.')


# ----------------------------------------------------------------- daraja / ko'rinish

def degree_for(percentage):
    """-> (daraja matni, diplommi). Decimal aniqligi: float shovqini yo'q (str orqali)."""
    pct = Decimal(str(percentage or 0))
    for minimum, label, _ in DEGREES:
        if pct >= minimum:
            return label, True
    return PARTICIPANT, False


def score_visible_to_student(attempt):
    """O'quvchi shu urinishning ballini ko'ra oladimi (qoida: modul docstring'i)."""
    return bool(attempt.is_completed)


def certificate_available(attempt):
    return bool(attempt.is_completed) and score_visible_to_student(attempt)


def max_score_of(test):
    return Question.objects.filter(test=test).aggregate(s=Sum('points'))['s'] or Decimal('0.00')


def student_display_name(student):
    return student.get_full_name() or student.username


def verify_url(code):
    return f'{settings.SITE_URL}/verify/{code}'


def public_payload(attempt):
    """Ommaviy tekshiruv javobi. Maxfiylik: faqat ism, test, ball (login/email/sinf/id YO'Q)."""
    from rest_framework import serializers

    test = attempt.test
    visible = score_visible_to_student(attempt)
    data = {
        'valid': True,
        'student_name': student_display_name(attempt.student),
        'test_title': test.title,
        'subject': test.subject.name,
        'score': None, 'max_score': None, 'percentage': None, 'degree': None,
        'issued_at': serializers.DateTimeField().to_representation(attempt.finished_at),
    }
    if visible:
        data.update(
            score=float(attempt.score), max_score=float(max_score_of(test)),
            percentage=float(attempt.percentage), degree=degree_for(attempt.percentage)[0],
        )
    return data


# ----------------------------------------------------------------- PDF

FONT_DIR = Path(settings.BASE_DIR) / 'assets' / 'fonts'
FONT_FILES = {'CertFont': 'DejaVuSans.ttf', 'CertFontBold': 'DejaVuSans-Bold.ttf'}
_fonts = {}

PLUM = '#3b1030'  # asosiy matn
ROSE = '#b04a7a'  # ramka / urg'u (pushti-olxo'ri)
ROSE_LIGHT = '#e8a9c4'
PETAL = '#f4b6cf'
PETAL_DARK = '#e48fb4'
CREAM = '#fff7ec'
LEAF = '#b5cfa5'
GOLD = '#f2c46d'


def _register_fonts():
    """(oddiy, qalin) shrift nomlari. Bundle'dagi DejaVu; topilmasa export.py shrifti (Arial/DejaVu tizim)."""
    if _fonts:
        return _fonts['regular'], _fonts['bold']
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    try:
        for name, fname in FONT_FILES.items():
            pdfmetrics.registerFont(TTFont(name, str(FONT_DIR / fname)))
        _fonts.update(regular='CertFont', bold='CertFontBold')
    except Exception:
        logger.warning('Sertifikat shrifti (%s) yuklanmadi, tizim shriftiga o\'tildi.', FONT_DIR, exc_info=True)
        from .export import _pdf_font

        f = _pdf_font()
        _fonts.update(regular=f, bold=f)
    return _fonts['regular'], _fonts['bold']


def font_missing_glyphs(text, font_name):
    from reportlab.pdfbase import pdfmetrics

    face = getattr(pdfmetrics.getFont(font_name), 'face', None)
    table = getattr(face, 'charToGlyph', None)
    if table is None:
        return {ch for ch in text if ord(ch) > 255}
    return {ch for ch in text if not ch.isspace() and ord(ch) not in table}


def _safe(text, font_name):
    """Boshqaruv belgilari olib tashlanadi, shriftda yo'q belgi '?' ga almashtiriladi (kvadrat chiqmasin)."""
    text = ' '.join(clean_text(text).split())
    missing = font_missing_glyphs(text, font_name)
    return ''.join('?' if ch in missing else ch for ch in text)


def fit_lines(text, font, max_size, min_size, max_width, max_lines):
    """Matnni kenglikka sig'dirish: avval shrift kichraytiriladi (1 qator), keyin so'zlar bo'yicha o'raladi
    (max_lines gacha), baribir sig'masa oxiri '…' bilan qisqartiriladi. -> (qatorlar, shrift o'lchami)."""
    from reportlab.pdfbase.pdfmetrics import stringWidth

    def width(s, size):
        return stringWidth(s, font, size)

    size = max_size
    while size > min_size and width(text, size) > max_width:
        size -= 1
    if width(text, size) <= max_width:
        return [text], size
    for size in range(int(max_size), int(min_size) - 1, -1):
        lines, cur = [], ''
        for word in text.split(' '):
            trial = f'{cur} {word}'.strip()
            if width(trial, size) <= max_width:
                cur = trial
                continue
            if cur:
                lines.append(cur)
            cur = word
            while width(cur, size) > max_width and len(cur) > 1:  # bo'sh joysiz juda uzun so'z
                cut = len(cur)
                while cut > 1 and width(cur[:cut], size) > max_width:
                    cut -= 1
                lines.append(cur[:cut])
                cur = cur[cut:]
        if cur:
            lines.append(cur)
        if len(lines) <= max_lines:
            return lines, size
    size = int(min_size)
    lines = lines[:max_lines]
    last = lines[-1]
    while last and width(last + '…', size) > max_width:
        last = last[:-1]
    lines[-1] = last.rstrip() + '…'
    return lines, size


def _hex(c, value):
    from reportlab.lib.colors import HexColor

    return HexColor(value)


def _flower(c, cx, cy, r, petals=8, color=PETAL, edge=PETAL_DARK, center=GOLD):
    """Oddiy gul: doira-lepestkalar + markaz."""
    c.setFillColor(_hex(c, color))
    c.setStrokeColor(_hex(c, edge))
    c.setLineWidth(0.6)
    pr = r * 0.42
    for i in range(petals):
        a = 2 * math.pi * i / petals
        c.circle(cx + math.cos(a) * r * 0.62, cy + math.sin(a) * r * 0.62, pr, stroke=1, fill=1)
    c.setFillColor(_hex(c, center))
    c.setStrokeColor(_hex(c, '#d9a441'))
    c.circle(cx, cy, r * 0.32, stroke=1, fill=1)


def _leaf(c, cx, cy, length, angle_deg, color=LEAF):
    """Barg: burilgan ellips."""
    c.saveState()
    c.translate(cx, cy)
    c.rotate(angle_deg)
    c.setFillColor(_hex(c, color))
    c.setStrokeColor(_hex(c, '#8fb184'))
    c.setLineWidth(0.5)
    c.ellipse(0, -length * 0.22, length, length * 0.22, stroke=1, fill=1)
    c.restoreState()


def _corner(c, x, y, sx, sy):
    """Burchak bezagi. (x, y) — burchak nuqtasi, sx/sy = +1/-1 yo'nalish (ichkariga)."""
    def pt(dx, dy):
        return x + sx * dx, y + sy * dy

    leaves = ((58, 30, 44, 20), (30, 62, 44, 70), (82, 52, 32, 5), (50, 90, 32, 82), (96, 22, 30, 355))
    for dx, dy, length, ang in leaves:
        px, py = pt(dx, dy)
        # burchak yo'nalishiga moslab burish (x ni ko'zgulaganda burchak 180-ang, y uchun -ang)
        a = {(1, 1): ang, (-1, 1): 180 - ang, (1, -1): -ang, (-1, -1): ang + 180}[(sx, sy)]
        _leaf(c, px, py, length, a)
    for dx, dy, r, n, col, edge in (
        (40, 40, 26, 8, PETAL, PETAL_DARK), (84, 30, 15, 6, '#f9cfe0', PETAL_DARK),
        (30, 86, 15, 6, '#f9cfe0', PETAL_DARK), (72, 70, 11, 5, ROSE_LIGHT, ROSE),
    ):
        px, py = pt(dx, dy)
        _flower(c, px, py, r, petals=n, color=col, edge=edge)


def build_certificate_pdf(attempt):
    """A4 landscape sertifikat PDF baytlari. `attempt` — tugallangan (select_related: test.subject, student)."""
    from reportlab.graphics import renderPDF
    from reportlab.graphics.barcode.qr import QrCodeWidget
    from reportlab.graphics.shapes import Drawing
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.pdfgen import canvas

    regular, bold = _register_fonts()
    W, H = landscape(A4)
    code = attempt.certificate_code
    test = attempt.test
    degree, is_diploma = degree_for(attempt.percentage)
    title = 'DIPLOM' if is_diploma else 'SERTIFIKAT'
    name = _safe(student_display_name(attempt.student), bold)
    test_title = _safe(test.title, regular)
    subject = _safe(test.subject.name, regular)
    finished = attempt.finished_at or timezone.now()
    date_text = timezone.localtime(finished).strftime('%d.%m.%Y') if timezone.is_aware(finished) \
        else finished.strftime('%d.%m.%Y')
    result = (
        f'Natija: {format_number(attempt.score)} / {format_number(max_score_of(test))} ball '
        f'({format_number(attempt.percentage)}%)'
    )
    url = verify_url(code)

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(W, H))
    c.setTitle(f'{title.capitalize()} — {display_code(code)}')
    c.setAuthor(settings.SITE_NAME)

    # fon va ramka
    c.setFillColor(_hex(c, CREAM))
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setStrokeColor(_hex(c, ROSE))
    c.setLineWidth(3)
    c.roundRect(18, 18, W - 36, H - 36, 14, stroke=1, fill=0)
    c.setStrokeColor(_hex(c, ROSE_LIGHT))
    c.setLineWidth(1)
    c.roundRect(27, 27, W - 54, H - 54, 10, stroke=1, fill=0)
    for (x, y, sx, sy) in ((27, 27, 1, 1), (W - 27, 27, -1, 1), (27, H - 27, 1, -1), (W - 27, H - 27, -1, -1)):
        _corner(c, x, y, sx, sy)

    cx = W / 2
    text_w = W - 2 * 135  # burchak gullariga tegmaydi

    c.setFillColor(_hex(c, PLUM))
    c.setFont(bold, 44)
    c.drawCentredString(cx, H - 100, ' '.join(title))  # harf oralig'i
    c.setFillColor(_hex(c, ROSE))
    c.setLineWidth(1.5)
    c.setStrokeColor(_hex(c, ROSE))
    c.line(cx - 90, H - 114, cx + 90, H - 114)
    _flower(c, cx, H - 114, 7, petals=6)

    c.setFillColor(_hex(c, PLUM))
    c.setFont(regular, 14)
    c.drawCentredString(cx, H - 140, 'Ushbu hujjat quyidagi ishtirokchiga taqdim etiladi')

    name_lines, name_size = fit_lines(name, bold, 38, 22, text_w, 2)
    y = H - 185
    c.setFont(bold, name_size)
    for line in name_lines:
        c.drawCentredString(cx, y, line)
        y -= name_size + 4
    y -= 4

    c.setFont(regular, 14)
    c.drawCentredString(cx, y, 'quyidagi testda ishtirok etgani uchun:')
    y -= 28
    t_lines, t_size = fit_lines(test_title, bold, 22, 13, text_w, 2)
    c.setFont(bold, t_size)
    for line in t_lines:
        c.drawCentredString(cx, y, line)
        y -= t_size + 4
    s_lines, s_size = fit_lines(f'Fan: {subject}', regular, 15, 11, text_w, 1)
    c.setFont(regular, s_size)
    c.drawCentredString(cx, y - 8, s_lines[0])
    y -= 36

    c.setFont(bold, 22)
    c.drawCentredString(cx, y, result)
    y -= 38
    c.setFillColor(_hex(c, ROSE))
    c.setFont(bold, 26)
    c.drawCentredString(cx, y, degree)

    # pastki qator: sana | kod | QR
    base = 62
    c.setFillColor(_hex(c, PLUM))
    c.setFont(regular, 13)
    c.drawString(135, base + 40, f'Sana: {date_text}')
    c.setFont(regular, 11)
    c.drawString(135, base + 22, 'Tekshiruv kodi:')
    c.setFont(bold, 15)
    c.drawString(135, base + 4, display_code(code))

    qr_size = 74
    qx, qy = W - 135 - qr_size, base - 4
    c.setFillColor(_hex(c, '#ffffff'))
    c.setStrokeColor(_hex(c, ROSE_LIGHT))
    c.roundRect(qx - 5, qy - 5, qr_size + 10, qr_size + 10, 4, stroke=1, fill=1)
    widget = QrCodeWidget(url)
    x0, y0, x1, y1 = widget.getBounds()
    d = Drawing(qr_size, qr_size, transform=[qr_size / (x1 - x0), 0, 0, qr_size / (y1 - y0), 0, 0])
    d.add(widget)
    renderPDF.draw(d, c, qx, qy)
    c.setFillColor(_hex(c, PLUM))
    c.setFont(regular, 8)
    c.drawRightString(qx - 12, base + 4, 'Haqiqiyligini tekshirish:')
    u_lines, u_size = fit_lines(_safe(url, regular), regular, 9, 6, 260, 1)
    c.setFont(regular, u_size)
    c.drawRightString(qx - 12, base - 8, u_lines[0])

    c.setFillColor(_hex(c, ROSE))
    c.setFont(bold, 12)
    c.drawCentredString(cx, 42, _safe(settings.SITE_NAME, bold))

    c.showPage()
    c.save()
    return buf.getvalue()
