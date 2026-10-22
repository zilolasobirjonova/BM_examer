"""Ommaviy o'quvchi yaratish: POST /api/users/bulk-students/ va shablon GET /api/users/bulk-students/template/."""
import io

from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.tests_app.utils import safe_cell
from apps.tests_app.views import IgnoreFormatNegotiation

from . import bulk
from .exceptions import ApiError
from .models import GRADE_MAX, GRADE_MIN
from .permissions import IsAdminOrTeacher

XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
ONE_TIME_NOTE = 'Vaqtinchalik parollar faqat BIR MARTA beriladi: foydalanuvchilarga yetkazing va faylni o\'chiring.'


def _no_store(response):
    response['Cache-Control'] = 'no-store'
    response['Pragma'] = 'no-cache'
    return response


def _resolve_class(request):
    """class_id -> SchoolClass (teacher: faqat o'zinikilari; admin: istalgan). Aks holda 400 invalid_class."""
    from apps.classes.views import staff_classes

    raw = request.data.get('class_id')
    if raw in (None, ''):
        return None
    invalid = ApiError("Sinf topilmadi yoki sizga tegishli emas.", 'invalid_class')
    try:
        pk = int(str(raw).strip())
    except ValueError:
        raise invalid from None
    school_class = staff_classes(request.user).filter(pk=pk).first() if 0 < pk < 2**62 else None
    if school_class is None:
        raise invalid
    return school_class


def _default_grade(request):
    """Form-maydon `grade_level` (ixtiyoriy, 1-11): ustunda `grade` bo'lmagan qatorlarga default."""
    raw = str(request.data.get('grade_level') or '').strip()
    if not raw:
        return None
    if raw.isascii() and raw.isdigit() and GRADE_MIN <= int(raw) <= GRADE_MAX:
        return int(raw)
    raise ApiError(f"grade_level {GRADE_MIN} dan {GRADE_MAX} gacha butun son bo'lishi kerak.", 'invalid_grade_level')


def build_accounts_xlsx(accounts, class_name):
    from openpyxl import Workbook

    wb = Workbook()
    ws = wb.active
    ws.title = 'Akkauntlar'
    ws.append([safe_cell(ONE_TIME_NOTE)])
    ws.append(['№', 'F.I.Sh.', 'Login', 'Vaqtinchalik parol', 'Sinf'])
    for n, a in enumerate(accounts, start=1):
        ws.append([n, *(safe_cell(v) for v in (a['full_name'], a['username'], a['temporary_password'], class_name))])
    for col, width in zip('ABCDE', (6, 34, 26, 22, 24), strict=True):
        ws.column_dimensions[col].width = width
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


class BulkStudentsView(APIView):
    """POST multipart: file (.xlsx/.csv, <= 2 MB), class_id?, name_order?, grade_level? (1-11, default), response?.
    Faylda ixtiyoriy `grade` ustuni (1-11) bo'lishi mumkin: u form-maydondagi `grade_level` dan ustun.

    Atomik: bitta qator xato bo'lsa hech narsa yaratilmaydi (400 import_errors). Ochiq parollar faqat javobda.
    """

    permission_classes = [IsAdminOrTeacher]
    parser_classes = [MultiPartParser]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'bulk_users'

    def post(self, request):
        name_order = request.data.get('name_order') or 'last_first'
        if name_order not in ('last_first', 'first_last'):
            raise ApiError("name_order 'last_first' yoki 'first_last' bo'lishi kerak.", 'invalid_name_order')
        fmt = request.data.get('response') or 'json'
        if fmt not in ('json', 'xlsx'):
            raise ApiError("response 'json' yoki 'xlsx' bo'lishi kerak.", 'invalid_response')
        school_class = _resolve_class(request)
        default_grade = _default_grade(request)
        upload = request.FILES.get('file')
        if upload is None:
            raise ApiError('Fayl yuborilmadi (maydon nomi: file).', 'file_required')

        items = bulk.read_student_rows(upload)
        errors = bulk.validate_rows(items, name_order)
        if errors:
            raise ApiError(
                "Import bekor qilindi: xato qatorlar bor, hech kim yaratilmadi.", 'import_errors',
                extra={'errors': errors},
            )
        accounts, class_added = bulk.create_students(items, school_class, default_grade)

        if fmt == 'xlsx':
            resp = HttpResponse(
                build_accounts_xlsx(accounts, school_class.name if school_class else ''),
                content_type=XLSX_TYPE, status=status.HTTP_201_CREATED,
            )
            resp['Content-Disposition'] = f'attachment; filename="oquvchilar_{timezone.localdate().isoformat()}.xlsx"'
            resp['X-Created-Count'] = str(len(accounts))
            return _no_store(resp)
        return _no_store(Response(
            {'created': len(accounts), 'class_added': class_added, 'accounts': accounts},
            status=status.HTTP_201_CREATED,
        ))


class BulkStudentsTemplateView(APIView):
    permission_classes = [IsAdminOrTeacher]
    content_negotiation_class = IgnoreFormatNegotiation

    def get(self, request):
        from openpyxl import Workbook

        wb = Workbook()
        ws = wb.active
        ws.title = "O'quvchilar"
        ws.append(['full_name', 'username', 'grade', 'english_level', 'russian_level'])
        # username bo'sh -> avtomatik (karimov.azizbek); grade (1-11) va til darajalari ixtiyoriy
        ws.append(['Karimov Azizbek', '', 7, 'A2', ''])
        ws.append(['Oʻrinova Dilnoza', 'dilnoza.orinova', '', '', 'B1+'])
        ws.column_dimensions['A'].width = 30
        ws.column_dimensions['B'].width = 26
        ws.column_dimensions['C'].width = 10
        ws.column_dimensions['D'].width = 14  # english_level (A1..C1, ixtiyoriy)
        ws.column_dimensions['E'].width = 14  # russian_level (A1..C1, ixtiyoriy)
        buf = io.BytesIO()
        wb.save(buf)
        resp = HttpResponse(buf.getvalue(), content_type=XLSX_TYPE)
        resp['Content-Disposition'] = 'attachment; filename="oquvchilar_shablon.xlsx"'
        return resp
