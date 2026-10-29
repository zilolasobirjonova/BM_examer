"""
Sertifikat (PDF) va ommaviy tekshiruv.

QOIDALAR
- Kod: 10 belgi, katta lotin harf + raqam, chalkash belgilarsiz (0/O/1/I/L yo'q), `secrets` bilan. Birinchi so'ralganda
  hosil bo'ladi (ensure_certificate_code), keyin o'zgarmaydi. DB'da unique.
- Daraja FOIZ bo'yicha (Decimal): >=90 I daraja diplomi, >=75 II, >=60 III, aks holda Ishtirokchi sertifikati.
  Foiz sifatida urinishda saqlangan `percentage` (allaqachon 2 belgigacha ROUND_HALF_UP) ishlatiladi, ya'ni PDF/API'da
  ko'rinadigan foiz bilan daraja har doim mos keladi (89.99 -> II, 90.00 -> I).
- Ball ko'rinishi: o'quvchi o'z BALLINI har doim ko'radi (show_results eng past darajasi `score_only` ham ballni beradi;
  show_results rejimi faqat to'g'ri javoblarni yashiradi). Shu sababli `score_visible_to_student` hozir tugallangan
  urinish uchun True. Qoida bitta joyda (shu funksiya): kelajakda ball yashirin bo'lsa PDF 403 certificate_unavailable,
  `certificate_available=false`, ommaviy tekshiruv esa ballsiz (score=null, degree=null) javob qaytaradi.
- Dizayn: jins-neytral rasmiy diplom (krem fon, to'q ko'k/oltin ramka, guilloche burchaklar, muhr, daraja lentasi).
- Shrift: DejaVu Sans/Serif (backend/assets/fonts, Bitstream Vera/DejaVu litsenziyasi) - lotin (oʻ gʻ),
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
        'type': 'attempt',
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
FONT_FILES = {
    'CertFont': 'DejaVuSans.ttf', 'CertFontBold': 'DejaVuSans-Bold.ttf',
    'CertSerif': 'DejaVuSerif.ttf', 'CertSerifBold': 'DejaVuSerif-Bold.ttf',
}
_fonts = {}

# Jins-neytral rasmiy palitra; bosib chiqarishda (qora-oq) ham o'qiladi: matn to'q, bezak yupqa chiziq
NAVY = '#1e3a5f'
GOLD = '#b8923a'
GOLD_LIGHT = '#e3cf9c'
INK = '#1f2430'
PAPER = '#fffdf8'
WHITE = '#ffffff'
# daraja lentasi: (fon, matn, chekka) — faqat daraja bo'yicha
RIBBONS = {
    'I daraja diplomi': ('#c9a13b', '#1a2438', '#7a5c14'),
    'II daraja diplomi': ('#c3cad3', '#1a2438', '#6b7684'),
    'III daraja diplomi': ('#b8733f', '#ffffff', '#6e3f1c'),
    PARTICIPANT: (NAVY, '#ffffff', '#0f2038'),
}


def _register_fonts():
    """(oddiy, qalin) sans shrift nomlari. Bundle'dagi DejaVu; topilmasa export.py shrifti (Arial/DejaVu tizim).
    Serif juftligi `_serif_fonts()` da (bir xil paketdan, topilmasa sans)."""
    if _fonts:
        return _fonts['regular'], _fonts['bold']
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont

    try:
        for name, fname in FONT_FILES.items():
            pdfmetrics.registerFont(TTFont(name, str(FONT_DIR / fname)))
        _fonts.update(regular='CertFont', bold='CertFontBold', serif='CertSerif', serif_bold='CertSerifBold')
    except Exception:
        logger.warning('Sertifikat shrifti (%s) yuklanmadi, tizim shriftiga o\'tildi.', FONT_DIR, exc_info=True)
        from .export import _pdf_font

        f = _pdf_font()
        _fonts.update(regular=f, bold=f, serif=f, serif_bold=f)
    return _fonts['regular'], _fonts['bold']


def _serif_fonts():
    _register_fonts()
    return _fonts['serif'], _fonts['serif_bold']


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


def _hex(value):
    from reportlab.lib.colors import HexColor

    return HexColor(value)


def _polyline(c, pts, close=False):
    p = c.beginPath()
    p.moveTo(*pts[0])
    for pt in pts[1:]:
        p.lineTo(*pt)
    if close:
        p.close()
    return p


def _rosette(c, cx, cy, radius, color, width, a=13, b=5, d_ratio=1.15):
    """Guilloche rosetta: gipotroxoida (geometrik, o'simliksiz)."""
    d = b * d_ratio
    norm = (a - b) + d
    turns = b // math.gcd(a, b)
    n = 1400
    pts = []
    for i in range(n + 1):
        t = 2 * math.pi * turns * i / n
        x = (a - b) * math.cos(t) + d * math.cos((a - b) / b * t)
        y = (a - b) * math.sin(t) - d * math.sin((a - b) / b * t)
        pts.append((cx + radius * x / norm, cy + radius * y / norm))
    c.setStrokeColor(_hex(color))
    c.setLineWidth(width)
    c.drawPath(_polyline(c, pts), stroke=1, fill=0)


def _diamond(c, cx, cy, half):
    return _polyline(c, [(cx, cy + half), (cx + half, cy), (cx, cy - half), (cx - half, cy)], close=True)


def _corner(c, x, y, sx, sy):
    """Burchak bezagi (guilloche): konsentrik choraklar, ichma-ich romblar va rosetta. (x, y) — burchak nuqtasi."""
    start = {(1, 1): 0, (-1, 1): 90, (-1, -1): 180, (1, -1): 270}[(sx, sy)]
    for r, col, w in ((78, NAVY, 1.0), (72, GOLD, 0.6), (66, GOLD_LIGHT, 0.5)):
        c.setStrokeColor(_hex(col))
        c.setLineWidth(w)
        c.arc(x - r, y - r, x + r, y + r, startAng=start, extent=90)
    cx, cy = x + sx * 40, y + sy * 40
    for half, col, w in ((34, GOLD, 0.7), (27, NAVY, 0.7), (20, GOLD, 0.7)):
        c.setStrokeColor(_hex(col))
        c.setLineWidth(w)
        c.drawPath(_diamond(c, cx, cy, half), stroke=1, fill=0)
    _rosette(c, cx, cy, 25, NAVY, 0.45)
    _rosette(c, cx, cy, 25, GOLD, 0.35, a=11, b=4, d_ratio=0.9)
    c.setFillColor(_hex(GOLD))
    c.circle(cx, cy, 2.2, stroke=0, fill=1)


def _star(c, cx, cy, r_out, r_in, color):
    pts = []
    for i in range(10):
        ang = math.pi / 2 + i * math.pi / 5
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    c.setFillColor(_hex(color))
    c.drawPath(_polyline(c, pts, close=True), stroke=0, fill=1)


def _laurel(c, cx, cy, radius, color):
    """Ikki laurel novdasi (pastda tutashadi, tepasi ochiq). Klassik, jins-neytral."""
    c.setFillColor(_hex(color))
    c.setStrokeColor(_hex(color))
    c.setLineWidth(0.8)
    for side in (-1, 1):
        base = 270 + side * 12
        for i in range(8):
            a = math.radians(base + side * i * 15)
            px, py = cx + radius * math.cos(a), cy + radius * math.sin(a)
            tangent = math.degrees(a) + side * 90  # novda bo'ylab (tepaga)
            for off in (-38, 38):  # har tugunda ikki barg: ichkariga va tashqariga
                c.saveState()
                c.translate(px, py)
                c.rotate(tangent + off * (-side))
                c.ellipse(0, -1.9, 9.5 - i * 0.35, 1.9, stroke=0, fill=1)
                c.restoreState()
        # novda chizig'i
        c.arc(cx - radius, cy - radius, cx + radius, cy + radius,
              startAng=270 if side == 1 else 270 - 105, extent=105)


def _medallion(c, cx, cy):
    """Muhr: tishli chekka, konsentrik doiralar, laurel va markazda yulduz."""
    teeth = 40
    pts = []
    for i in range(teeth * 2):
        ang = math.pi * i / teeth
        r = 38 if i % 2 == 0 else 34.5
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    c.setFillColor(_hex(GOLD))
    c.setStrokeColor(_hex(NAVY))
    c.setLineWidth(0.8)
    c.drawPath(_polyline(c, pts, close=True), stroke=1, fill=1)
    c.setFillColor(_hex(PAPER))
    c.setStrokeColor(_hex(NAVY))
    c.setLineWidth(1.4)
    c.circle(cx, cy, 30, stroke=1, fill=1)
    c.setLineWidth(0.5)
    c.setStrokeColor(_hex(GOLD))
    c.circle(cx, cy, 27.5, stroke=1, fill=0)
    _laurel(c, cx, cy + 1, 19.5, NAVY)
    _star(c, cx, cy + 1, 10.5, 4.4, GOLD)
    c.setStrokeColor(_hex(NAVY))
    c.setLineWidth(0.5)
    _star_outline(c, cx, cy + 1, 10.5, 4.4)


def _star_outline(c, cx, cy, r_out, r_in):
    pts = []
    for i in range(10):
        ang = math.pi / 2 + i * math.pi / 5
        r = r_out if i % 2 == 0 else r_in
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang)))
    c.drawPath(_polyline(c, pts, close=True), stroke=1, fill=0)


def _ornament_line(c, cx, y, half, color=GOLD):
    """Gorizontal chiziq, o'rtasida romb."""
    c.setStrokeColor(_hex(color))
    c.setFillColor(_hex(color))
    c.setLineWidth(0.9)
    c.line(cx - half, y, cx - 9, y)
    c.line(cx + 9, y, cx + half, y)
    c.drawPath(_diamond(c, cx, y, 4.2), stroke=0, fill=1)


def _ribbon(c, cx, cy, width, height, fill, edge):
    """Daraja lentasi: ikki uchi kesilgan (chaqmoq) lenta."""
    x0, x1 = cx - width / 2, cx + width / 2
    y0, y1 = cy - height / 2, cy + height / 2
    notch = height * 0.32
    pts = [(x0, y1), (x1, y1), (x1 - notch, cy), (x1, y0), (x0, y0), (x0 + notch, cy)]
    c.setFillColor(_hex(fill))
    c.setStrokeColor(_hex(edge))
    c.setLineWidth(1.2)
    c.drawPath(_polyline(c, pts, close=True), stroke=1, fill=1)
    c.setStrokeColor(_hex(WHITE))
    c.setLineWidth(0.5)
    c.line(x0 + notch + 4, y1 - 3.5, x1 - 4, y1 - 3.5)
    c.line(x0 + notch + 4, y0 + 3.5, x1 - 4, y0 + 3.5)


def _draw_frame(c, W, H):
    """Fon, qo'sh ramka va burchak bezaklari (ikkala sertifikat turi uchun umumiy)."""
    c.setFillColor(_hex(PAPER))
    c.rect(0, 0, W, H, stroke=0, fill=1)
    c.setStrokeColor(_hex(NAVY))
    c.setLineWidth(3.2)
    c.rect(16, 16, W - 32, H - 32, stroke=1, fill=0)
    c.setStrokeColor(_hex(GOLD))
    c.setLineWidth(1.4)
    c.rect(23, 23, W - 46, H - 46, stroke=1, fill=0)
    c.setStrokeColor(_hex(NAVY))
    c.setLineWidth(0.6)
    c.rect(28, 28, W - 56, H - 56, stroke=1, fill=0)
    for (x, y, sx, sy) in ((28, 28, 1, 1), (W - 28, 28, -1, 1), (28, H - 28, 1, -1), (W - 28, H - 28, -1, -1)):
        _corner(c, x, y, sx, sy)


def _draw_footer(c, W, cx, code, date_text, url):
    """Pastki qator: sana + kod | QR | sayt nomi (ikkala sertifikat turi uchun umumiy)."""
    from reportlab.graphics import renderPDF
    from reportlab.graphics.barcode.qr import QrCodeWidget
    from reportlab.graphics.shapes import Drawing

    sans, sans_bold = _register_fonts()
    serif, serif_bold = _serif_fonts()
    # pastki qator: sana + kod | QR
    base = 50
    c.setFillColor(_hex(INK))
    c.setFont(sans, 9.5)
    c.drawString(125, base + 50, 'Sana')
    c.setFont(sans_bold, 14)
    c.drawString(125, base + 33, date_text)
    c.setFont(sans, 9.5)
    c.drawString(125, base + 17, 'Tekshiruv kodi')
    c.setFont(sans_bold, 14)
    c.drawString(125, base + 1, display_code(code))

    qr_size = 66
    qx, qy = W - 125 - qr_size, base - 2
    c.setFillColor(_hex(WHITE))
    c.setStrokeColor(_hex(NAVY))
    c.setLineWidth(0.9)
    c.rect(qx - 5, qy - 5, qr_size + 10, qr_size + 10, stroke=1, fill=1)
    widget = QrCodeWidget(url)
    x0, y0, x1, y1 = widget.getBounds()
    d = Drawing(qr_size, qr_size, transform=[qr_size / (x1 - x0), 0, 0, qr_size / (y1 - y0), 0, 0])
    d.add(widget)
    renderPDF.draw(d, c, qx, qy)
    c.setFillColor(_hex(INK))
    c.setFont(sans, 9)
    c.drawRightString(qx - 14, qy + qr_size - 12, 'Haqiqiyligini tekshirish:')
    u_lines, u_size = fit_lines(_safe(f'{settings.SITE_URL}/verify', sans), sans_bold, 11, 6, 210, 1)
    c.setFont(sans_bold, u_size)
    c.drawRightString(qx - 14, qy + qr_size - 27, u_lines[0])
    c.setFont(sans, 8)
    c.drawRightString(qx - 14, qy + qr_size - 40, 'yoki QR-kodni skanerlang')

    c.setFillColor(_hex(NAVY))
    c.setFont(serif_bold, 11)
    brand = _safe(settings.SITE_NAME, serif_bold)
    c.drawCentredString(cx, 40, brand)


def build_certificate_pdf(attempt):
    """A4 landscape sertifikat PDF baytlari. `attempt` — tugallangan (select_related: test.subject, student)."""
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.pdfbase.pdfmetrics import stringWidth
    from reportlab.pdfgen import canvas

    sans, sans_bold = _register_fonts()
    serif, serif_bold = _serif_fonts()
    W, H = landscape(A4)
    code = attempt.certificate_code
    test = attempt.test
    degree, is_diploma = degree_for(attempt.percentage)
    title = 'DIPLOM' if is_diploma else 'SERTIFIKAT'
    name = _safe(student_display_name(attempt.student), serif_bold)
    test_title = _safe(test.title, serif_bold)
    subject = _safe(test.subject.name, sans)
    finished = attempt.finished_at or timezone.now()
    if timezone.is_aware(finished):
        finished = timezone.localtime(finished)
    date_text = finished.strftime('%d.%m.%Y')
    result = (
        f'{format_number(attempt.score)} / {format_number(max_score_of(test))} ball '
        f'({format_number(attempt.percentage)}%)'
    )
    url = verify_url(code)

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(W, H))
    c.setTitle(f'{title.capitalize()} - {display_code(code)}')
    c.setAuthor(settings.SITE_NAME)

    _draw_frame(c, W, H)

    cx = W / 2
    text_w = W - 2 * 130  # burchak bezaklariga tegmaydi

    _medallion(c, cx, H - 82)
    c.setFillColor(_hex(NAVY))
    c.setFont(serif_bold, 40)
    c.drawCentredString(cx, H - 160, ' '.join(title))
    _ornament_line(c, cx, H - 174, 120)
    c.setFillColor(_hex(INK))
    c.setFont(sans, 13)
    c.drawCentredString(cx, H - 198, 'Ushbu hujjat tasdiqlaydi')

    # markaziy blok: ism / test / matn — balandligi o'lchab, bo'sh joyga markazlanadi
    name_lines, name_size = fit_lines(name, serif_bold, 40, 22, text_w, 2)
    t_lines, t_size = fit_lines(test_title, serif_bold, 19, 12, text_w, 2)
    body = f"{subject} fani bo'yicha ishtirok etgani va {result} natija ko'rsatgani uchun"
    # natija ("20 / 50 ball (40%)") qatorga bo'linib ketmasin: ichidagi bo'shliqlar qattiq bo'shliq (NBSP)
    b_safe = _safe(body, sans).replace(result, result.replace(' ', ' '))
    b_lines, b_size = fit_lines(b_safe, sans, 14, 10, text_w, 2)
    tail = 'quyidagi daraja bilan taqdirlanadi:'
    name_h = len(name_lines) * (name_size + 4)
    t_h = len(t_lines) * (t_size + 4)
    b_h = len(b_lines) * (b_size + 5)
    gaps = 16 + 14 + 8 + 10  # ism ostidagi chiziq, test, matn, yakun oralig'i
    total = name_h + gaps + t_h + b_h + 16
    top, bottom = H - 212, 186
    y = top - max(0, (top - bottom - total) / 2) - name_size

    c.setFillColor(_hex(NAVY))
    c.setFont(serif_bold, name_size)
    widest = 0
    for line in name_lines:
        c.drawCentredString(cx, y, line)
        widest = max(widest, stringWidth(line, serif_bold, name_size))
        y -= name_size + 4
    y += name_size + 4 - 9
    c.setStrokeColor(_hex(GOLD))
    c.setLineWidth(1.6)
    half = min(max(widest, 220) / 2 + 24, text_w / 2)
    c.line(cx - half, y, cx + half, y)
    y -= 14 + t_size
    c.setFillColor(_hex(INK))
    c.setFont(serif_bold, t_size)
    for line in t_lines:
        c.drawCentredString(cx, y, line)
        y -= t_size + 4
    y -= 4 + (b_size - 4)
    c.setFont(sans, b_size)
    for line in b_lines:
        c.drawCentredString(cx, y, line)
        y -= b_size + 5
    c.setFont(sans, b_size)
    c.drawCentredString(cx, y - 2, tail)

    # daraja lentasi (rang faqat daraja bo'yicha)
    fill, text_col, edge = RIBBONS[degree]
    rib_size = 21
    rib_w = max(250, stringWidth(degree, serif_bold, rib_size) + 90)
    rib_cy = 146
    _ribbon(c, cx, rib_cy, rib_w, 42, fill, edge)
    c.setFillColor(_hex(text_col))
    c.setFont(serif_bold, rib_size)
    c.drawCentredString(cx, rib_cy - rib_size * 0.33, degree)

    _draw_footer(c, W, cx, code, date_text, url)

    c.showPage()
    c.save()
    return buf.getvalue()


# ----------------------------------------------------------------- sinf bo'yicha 1-o'rin

CLASS_FIRST_LABEL = "Sinf bo'yicha 1-o'rin"


def class_public_payload(cert):
    """Ommaviy tekshiruv (type='class_first'). Maxfiylik: faqat ism, sinf nomi, ballar (login/email/id YO'Q)."""
    from rest_framework import serializers

    return {
        'valid': True,
        'type': 'class_first',
        'student_name': cert.student_name,
        'class_name': cert.class_name,
        'title': cert.title,
        'rank': 1,
        'score': float(cert.total),
        'max_score': float(cert.max_total),
        'percentage': cert.percent,
        'subjects': [
            {'subject': s['subject'], 'score': s['score'], 'max_points': s['max_points']} for s in cert.subjects
        ],
        'issued_at': serializers.DateTimeField().to_representation(cert.issued_at),
    }


def build_class_first_pdf(cert):
    """A4 landscape: "Sinf bo'yicha 1-o'rin" diplomi. `cert` - ClassFirstCertificate (snapshot)."""
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.pdfbase.pdfmetrics import stringWidth
    from reportlab.pdfgen import canvas

    sans, sans_bold = _register_fonts()
    serif, serif_bold = _serif_fonts()
    W, H = landscape(A4)
    code = cert.code
    name = _safe(cert.student_name, serif_bold)
    class_name = _safe(cert.class_name, serif_bold)
    issued = cert.issued_at or timezone.now()
    if timezone.is_aware(issued):
        issued = timezone.localtime(issued)
    date_text = issued.strftime('%d.%m.%Y')

    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=(W, H))
    c.setTitle(f'Diplom - {display_code(code)}')
    c.setAuthor(settings.SITE_NAME)
    _draw_frame(c, W, H)

    cx = W / 2
    text_w = W - 2 * 130
    _medallion(c, cx, H - 82)
    c.setFillColor(_hex(NAVY))
    c.setFont(serif_bold, 40)
    c.drawCentredString(cx, H - 160, ' '.join('DIPLOM'))
    _ornament_line(c, cx, H - 174, 120)
    c.setFillColor(_hex(INK))
    c.setFont(sans, 13)
    c.drawCentredString(cx, H - 198, 'Ushbu hujjat tasdiqlaydi')

    y = H - 212
    name_lines, name_size = fit_lines(name, serif_bold, 36, 20, text_w, 2)
    y -= name_size
    c.setFillColor(_hex(NAVY))
    c.setFont(serif_bold, name_size)
    widest = 0
    for line in name_lines:
        c.drawCentredString(cx, y, line)
        widest = max(widest, stringWidth(line, serif_bold, name_size))
        y -= name_size + 4
    y += name_size + 4 - 9
    c.setStrokeColor(_hex(GOLD))
    c.setLineWidth(1.6)
    half = min(max(widest, 220) / 2 + 24, text_w / 2)
    c.line(cx - half, y, cx + half, y)

    # sinf (va jadval sarlavhasi) bo'yicha qator
    head = f"{class_name} sinfi" + (f' - {_safe(cert.title, serif_bold)}' if cert.title else '')
    h_lines, h_size = fit_lines(head, serif_bold, 17, 11, text_w, 2)
    y -= 12 + h_size
    c.setFillColor(_hex(INK))
    c.setFont(serif_bold, h_size)
    for line in h_lines:
        c.drawCentredString(cx, y, line)
        y -= h_size + 4

    result = (
        f'Umumiy natija: {format_number(cert.total)} / {format_number(cert.max_total)} ball ({cert.percent}%)'
    )
    y -= 2
    c.setFont(sans_bold, 14)
    c.drawCentredString(cx, y, _safe(result, sans_bold))

    # fanlar bo'yicha ballar (bir yoki bir necha qator)
    parts = [
        f"{_safe(s['subject'], sans)}: "
        f"{'-' if s['score'] is None else format_number(s['score'])}/{format_number(s['max_points'])}"
        for s in cert.subjects
    ]
    s_lines, s_size = fit_lines('  |  '.join(parts), sans, 11, 8, text_w, 3)
    y -= 8 + s_size
    c.setFont(sans, s_size)
    for line in s_lines:
        c.drawCentredString(cx, y, line)
        y -= s_size + 4

    # lenta: 1-o'rin
    rib_size = 21
    rib_w = max(250, stringWidth(CLASS_FIRST_LABEL, serif_bold, rib_size) + 90)
    rib_cy = 146
    fill, text_col, edge = RIBBONS['I daraja diplomi']
    _ribbon(c, cx, rib_cy, rib_w, 42, fill, edge)
    c.setFillColor(_hex(text_col))
    c.setFont(serif_bold, rib_size)
    c.drawCentredString(cx, rib_cy - rib_size * 0.33, CLASS_FIRST_LABEL)

    _draw_footer(c, W, cx, code, date_text, verify_url(code))
    c.showPage()
    c.save()
    return buf.getvalue()
