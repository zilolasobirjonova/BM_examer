from decimal import Decimal

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q, Sum
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, status, viewsets
from rest_framework import serializers as drf_serializers
from rest_framework.decorators import action
from rest_framework.negotiation import BaseContentNegotiation
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.exceptions import ApiError
from apps.accounts.models import GRADE_MAX, GRADE_MIN, LANGUAGE_LEVELS
from apps.accounts.pagination import QuestionPagination
from apps.accounts.permissions import IsAdminOrTeacher, IsStudent, is_admin, is_teacher
from apps.classes.models import ClassMembership
from apps.classes.services import notify_test_assigned
from apps.results import services
from apps.results.models import TestAttempt

from . import answer_key, assignment, duplication
from .models import LANGUAGES, Question, Test, TestGradeLevel
from .serializers import QuestionImageSerializer, QuestionSerializer, TestSerializer
from .utils import (
    ImportFileError,
    build_template_xlsx,
    export_questions_docx,
    export_questions_xlsx,
    parse_questions_workbook,
)
from .word_import import build_template_docx, parse_questions_docx


class IgnoreFormatNegotiation(BaseContentNegotiation):
    """`?format=xlsx|docx|pdf` DRF'ning renderer tanlashi bilan to'qnashmasligi uchun (fayl qaytaruvchi viewlar)."""

    def select_parser(self, request, parsers):
        return parsers[0]

    def select_renderer(self, request, renderers, format_suffix=None):
        return renderers[0], renderers[0].media_type


def owned_tests(user):
    """Admin — hamma testlar; teacher — faqat o'zinikilari; boshqalar — hech narsa."""
    if is_admin(user):
        return Test.objects.all()
    if is_teacher(user):
        return Test.objects.filter(created_by=user)
    return Test.objects.none()


def student_visible_q(user):
    """O'quvchi uchun ko'rinish sharti (status alohida tekshiriladi):
    (access='code' YOKI o'quvchi tayinlangan sinflardan birining a'zosi) VA sinf darajasi mos.

    Daraja: testda daraja belgilanmagan bo'lsa — hammaga; belgilangan bo'lsa — faqat o'quvchining `grade_level`i
    ro'yxatda bo'lsa. O'quvchining darajasi yo'q (None) bo'lsa darajali testlar ko'rinmaydi.
    TIL darajasi (A1..C1) ko'rinishni CHEKLAMAYDI: u faqat test belgisi/filtri (o'quvchi darajani tanlashi shart emas).
    """
    member = ClassMembership.objects.filter(student=user, school_class__tests=OuterRef('pk'))
    levels = TestGradeLevel.objects.filter(test=OuterRef('pk'))
    grade_ok = ~Exists(levels)  # daraja belgilanmagan
    if user.grade_level is not None:
        grade_ok = grade_ok | Exists(levels.filter(level=user.grade_level))
    return (Q(access=Test.Access.CODE) | Q(Exists(member))) & Q(grade_ok)


def parse_grade_param(request):
    """`?grade=<1..11>` -> int | None; noto'g'ri qiymat: 400 invalid_grade."""
    raw = request.query_params.get('grade')
    if raw in (None, ''):
        return None
    if raw.isascii() and raw.isdigit() and GRADE_MIN <= int(raw) <= GRADE_MAX:
        return int(raw)
    raise ApiError(f"grade {GRADE_MIN} dan {GRADE_MAX} gacha butun son bo'lishi kerak.", 'invalid_grade')


def parse_language_params(request):
    """`?language=en|ru`, `?language_level=A1..C1` -> (language|None, level|None); yaroqsiz: 400."""
    language = request.query_params.get('language')
    level = request.query_params.get('language_level')
    if language not in (None, '') and language not in LANGUAGES:
        raise ApiError(f"language {' | '.join(LANGUAGES)} dan biri bo'lishi kerak.", 'invalid_language')
    if level not in (None, '') and level not in LANGUAGE_LEVELS:
        raise ApiError(
            f"language_level quyidagilardan biri bo'lishi kerak: {', '.join(LANGUAGE_LEVELS)}.",
            'invalid_language_level',
        )
    return language or None, level or None


def ensure_draft(test):
    if test.status != Test.Status.DRAFT:
        raise ApiError(
            'Savollarni faqat draft holatdagi testda o\'zgartirish mumkin.', 'test_not_draft', status=409
        )


# --------------------------------------------------------------------------- Tests

class SaveAnswerSerializer(drf_serializers.Serializer):
    question_id = drf_serializers.IntegerField()
    # Variantli savollar: selected_choices; qisqa javob savoli: text_answer (<= 200 belgi). Kamida bittasi shart.
    selected_choices = drf_serializers.ListField(
        child=drf_serializers.IntegerField(), allow_empty=True, max_length=20, required=False
    )
    text_answer = drf_serializers.CharField(max_length=200, allow_blank=True, required=False)

    def validate(self, attrs):
        if 'selected_choices' not in attrs and 'text_answer' not in attrs:
            raise drf_serializers.ValidationError(
                {'selected_choices': "selected_choices yoki text_answer yuborilishi shart."}
            )
        return attrs


class AssignSerializer(drf_serializers.Serializer):
    access = drf_serializers.ChoiceField(choices=Test.Access.choices)
    class_ids = drf_serializers.ListField(
        child=drf_serializers.IntegerField(min_value=1, max_value=10**18), required=False,
        max_length=assignment.MAX_CLASSES,
    )


class ReorderSerializer(drf_serializers.Serializer):
    order = drf_serializers.ListField(
        child=drf_serializers.IntegerField(min_value=1, max_value=10**18), allow_empty=True,
        max_length=duplication.MAX_REORDER,
    )


class DuplicateTestSerializer(drf_serializers.Serializer):
    title = drf_serializers.CharField(max_length=200, required=False)


class SubmitSerializer(drf_serializers.Serializer):
    answers = SaveAnswerSerializer(many=True, required=False)
    tab_switches = drf_serializers.IntegerField(min_value=0, required=False)


class TestViewSet(viewsets.ModelViewSet):
    serializer_class = TestSerializer
    # Faqat raqamli pk (18 xonagacha): /tests/abc/start/ va juda katta sonlar router darajasida 404 beradi
    lookup_value_regex = r'\d{1,18}'
    filterset_fields = ['status', 'subject', 'difficulty', 'access']
    search_fields = ['title', 'test_code']
    ordering_fields = ['created_at', 'updated_at', 'title', 'duration_minutes']
    ordering = ['-created_at']

    throttle_scope = None  # action'lar (duplicate) o'zi belgilaydi; ScopedRateThrottle scope=None bo'lsa o'tkazadi

    STUDENT_ACTIONS = ('start', 'submit', 'save_answer', 'tab_switch')
    TEACHER_ACTIONS = (
        'create', 'update', 'partial_update', 'destroy', 'activate', 'complete', 'assign', 'duplicate',
        'answer_key', 'points',
    )

    def get_permissions(self):
        if self.action in self.STUDENT_ACTIONS:
            return [IsStudent()]
        if self.action in self.TEACHER_ACTIONS:
            return [IsAdminOrTeacher()]
        return [IsAuthenticated()]

    def get_queryset(self):
        user = self.request.user
        qs = Test.objects.select_related('subject', 'created_by').annotate(
            questions_count=Count('questions', distinct=True)
        )
        # O'qituvchi/admin ro'yxati uchun: tugallangan urinishlar soni (student'ga bu son ochilmaydi)
        staff_qs = qs.annotate(
            attempts_count=Count('attempts', filter=Q(attempts__is_completed=True), distinct=True)
        )
        if is_admin(user):
            return staff_qs.prefetch_related('assigned_classes', 'grade_rows')
        if is_teacher(user):
            return staff_qs.filter(created_by=user).prefetch_related('assigned_classes', 'grade_rows')
        # student: faqat faol VA ko'rinadigan (kod bilan ochiq yoki o'z sinfiga tayinlangan) testlar
        visible = Q(status=Test.Status.ACTIVE) & student_visible_q(user)
        if self.action == 'start':
            # Ochiq urinishi bor o'quvchi sinfdan chiqarilgan bo'lsa ham testni topadi (davom ettirish uchun)
            visible = Q(status=Test.Status.ACTIVE) & (
                student_visible_q(user)
                | Q(Exists(TestAttempt.objects.filter(test=OuterRef('pk'), student=user, is_completed=False)))
            )
        return qs.filter(visible).annotate(
            my_attempts_count=Count(
                'attempts', filter=Q(attempts__student=user, attempts__is_completed=True), distinct=True
            )
        ).prefetch_related('grade_rows')

    def filter_queryset(self, queryset):
        # Detail action'larda (start, activate, ...) query-param filtrlari obyektni topishga ta'sir qilmasin
        if self.detail:
            return queryset
        queryset = super().filter_queryset(queryset)
        grade = parse_grade_param(self.request)  # ?grade=<1..11>: shu darajani o'z ichiga olgan testlar
        if grade is not None:
            queryset = queryset.filter(Exists(TestGradeLevel.objects.filter(test=OuterRef('pk'), level=grade)))
        language, language_level = parse_language_params(self.request)
        if language is not None:
            queryset = queryset.filter(language=language)
        if language_level is not None:
            queryset = queryset.filter(language_level=language_level)
        return queryset

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    def destroy(self, request, *args, **kwargs):
        test = self.get_object()
        if test.attempts.exists():
            raise ApiError(
                'Bu testda urinishlar mavjud, natijalarni saqlash uchun o\'chirib bo\'lmaydi.',
                'test_has_attempts', status=409,
            )
        test.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def _transition(self, request, from_status, to_status, needs_questions=False):
        closed = 0
        # Bitta tranzaksiya: holat o'zgarishi va (complete da) ochiq urinishlarni yopish birga bajariladi yoki
        # umuman bajarilmaydi. SQLite'da IMMEDIATE rejimi yozish qulfini darrov oladi (parallel submit
        # ketma-ketlashadi);
        # shartli UPDATE (status=from_status) esa ikki parallel complete'dan faqat bittasini o'tkazadi.
        with transaction.atomic():
            test = self.get_object()
            if test.status != from_status:
                raise ApiError(
                    f'Testni faqat "{from_status}" holatidan "{to_status}" ga o\'tkazish mumkin '
                    f'(hozir: "{test.status}").', 'invalid_transition',
                )
            if needs_questions and not test.questions.exists():
                raise ApiError('Savolsiz testni aktivlashtirib bo\'lmaydi.', 'no_questions')
            if needs_questions:
                pending = answer_key.pending_questions(test)
                if pending:
                    raise ApiError(
                        f"{len(pending)} ta savolga to'g'ri javob belgilanmagan (masalan, {pending[0].order}-savol). "
                        "Avval \"Javoblar kaliti\" oynasida javoblarni belgilang.",
                        'questions_need_answers', extra={'needs_answers_count': len(pending)},
                    )
            if needs_questions and (test.questions.aggregate(s=Sum('points'))['s'] or 0) <= 0:
                raise ApiError("Testning jami balli 0 dan katta bo'lishi kerak.", 'zero_max_score')
            if (
                to_status == Test.Status.ACTIVE and test.access == Test.Access.CLASSES
                and not test.assigned_classes.exists()
            ):
                raise ApiError(
                    "Sinflarga ochiq testda sinf tanlanmagan: avval sinf tayinlang yoki kod bilan oching.",
                    'no_assigned_classes',
                )
            changed = Test.objects.filter(pk=test.pk, status=from_status).update(
                status=to_status, updated_at=timezone.now()
            )
            if not changed:  # parallel so'rov oldin o'tkazib bo'ldi
                raise ApiError('Test holati allaqachon o\'zgargan.', 'invalid_transition', status=409)
            if to_status == Test.Status.ACTIVE and test.access == Test.Access.CLASSES:
                notify_test_assigned(test, test.assigned_classes.all())
            if to_status == Test.Status.COMPLETED:
                closed = services.close_open_attempts(test)
                services.notify_students_test_completed(test)
        test.refresh_from_db()
        data = dict(self.get_serializer(test).data)
        if to_status == Test.Status.COMPLETED:
            data['closed_attempts'] = closed  # yopilgan (avto-topshirilgan) ochiq urinishlar soni
        return Response(data)

    @action(detail=True, methods=['post'])
    def activate(self, request, pk=None):
        return self._transition(request, Test.Status.DRAFT, Test.Status.ACTIVE, needs_questions=True)

    @action(detail=True, methods=['get', 'put', 'post'], url_path='answer-key')
    def answer_key(self, request, pk=None):
        """
        GET — javoblar kaliti: testning BARCHA savollari (sahifalarsiz) va qolgan javobsizlar soni (?summary=1 —
        faqat sonlar va javobsiz savol id'lari).
        PUT/POST {"answers": [{"question_id", "choice_ids": [...]} | {"question_id", "accepted_answers": [...]}]} —
        faqat DRAFT testda, atomik (bitta xato bo'lsa hech narsa yozilmaydi). Javob: yangilangan savollar + qolgan soni.
        """
        if request.method == 'GET':
            test = self.get_object()
            if request.query_params.get('summary'):  # yengil: faqat sonlar (Savollar tabidagi banner uchun)
                pending = answer_key.pending_questions(test)
                return Response({
                    'test_id': test.id, 'status': test.status, 'total': test.questions.count(),
                    'needs_answers_count': len(pending), 'pending_question_ids': [q.id for q in pending],
                })
            return Response(self._answer_key_payload(test))
        with transaction.atomic():
            test = Test.objects.select_for_update().get(pk=self.get_object().pk)
            ensure_draft(test)
            changed, errors = answer_key.apply_answer_key(test, request.data.get('answers'))
            if errors:
                return Response(
                    {'detail': 'Javoblar saqlanmadi: xatolar bor.', 'code': 'answer_key_errors', 'errors': errors},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        payload = self._answer_key_payload(test)
        payload['updated'] = changed
        return Response(payload)

    @action(detail=True, methods=['put', 'post'], url_path='points')
    def points(self, request, pk=None):
        """
        PUT/POST ballarni ommaviy o'zgartirish — faqat DRAFT (faol test 409 test_not_draft), atomik.
        Body: {"items": [{"question_id", "points"}]} YOKI {"ranges": [{"from": 1, "to": 10, "points": 1.2}]}
        (from/to — savol tartib raqami, 1 dan). Xato -> 400 `answer_key_errors` (items) yoki `invalid_points` (ranges).
        Javob: _answer_key_payload + `updated` + `total_points`.
        """
        with transaction.atomic():
            test = Test.objects.select_for_update().get(pk=self.get_object().pk)
            ensure_draft(test)
            items = request.data.get('items')
            if items is None and request.data.get('ranges') is not None:
                items, err = answer_key.ranges_to_items(test, request.data.get('ranges'))
                if err:
                    raise ApiError(err, 'invalid_points')
            changed, errors = answer_key.apply_points(test, items)
            if errors:
                return Response(
                    {'detail': 'Ballar saqlanmadi: xatolar bor.', 'code': 'answer_key_errors', 'errors': errors},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        payload = self._answer_key_payload(test)
        payload['updated'] = changed
        return Response(payload)

    def _answer_key_payload(self, test):
        questions = list(test.questions.prefetch_related('choices').order_by('order', 'id'))
        ctx = {'request': self.request}
        data = QuestionSerializer(questions, many=True, context=ctx).data
        return {
            'test_id': test.id, 'status': test.status, 'total': len(questions),
            'needs_answers_count': sum(1 for q in data if q['needs_answer']), 'questions': data,
            'total_points': sum((q.points for q in questions), Decimal('0')),
        }

    @action(detail=True, methods=['post'])
    def complete(self, request, pk=None):
        return self._transition(request, Test.Status.ACTIVE, Test.Status.COMPLETED)

    @action(detail=True, methods=['post'])
    def assign(self, request, pk=None):
        """POST {"access": "classes"|"code", "class_ids": [...]} — draft/active testda; completed -> 409."""
        with transaction.atomic():
            test = self.get_object()
            if test.status == Test.Status.COMPLETED:
                raise ApiError("Yakunlangan testni tahrirlab bo'lmaydi.", 'test_completed', status=409)
            ser = AssignSerializer(data=request.data)
            ser.is_valid(raise_exception=True)
            assignment.assign(test, ser.validated_data['access'], ser.validated_data.get('class_ids'))
        test = self.get_queryset().get(pk=test.pk)
        return Response(self.get_serializer(test).data)

    @action(
        detail=True, methods=['post'], throttle_classes=[ScopedRateThrottle], throttle_scope='duplicate',
    )
    def duplicate(self, request, pk=None):
        """POST {"title"?: str} — testni yangi DRAFT testga nusxalaydi (faqat teacher; admin -> 403)."""
        if is_admin(request.user):
            raise ApiError("Admin test nusxalay olmaydi (nusxa o'qituvchi nomiga yaratiladi).", 'forbidden', status=403)
        source = self.get_object()  # teacher: faqat o'zining testi (begona -> 404)
        ser = DuplicateTestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        title = (ser.validated_data.get('title') or '').strip() or None
        new_test = duplication.duplicate_test(source, request.user, title)
        new_test = self.get_queryset().get(pk=new_test.pk)
        return Response(self.get_serializer(new_test).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path=r'by-code/(?P<code>[^/.]+)')
    def by_code(self, request, code=None):
        test = self.get_queryset().filter(test_code__iexact=code).first()
        if test is None:
            # Mavjud emas / faol emas / begona sinf / mos kelmagan daraja: BIR XIL 404 (mavjudligi oshkor bo'lmaydi)
            raise ApiError(
                "Bunday kodli faol test topilmadi yoki u sizning sinfingiz/sinf darajangiz uchun emas.",
                'not_found', status=404,
            )
        return Response(self.get_serializer(test).data)

    # ---- o'quvchi

    @action(detail=True, methods=['post'])
    def start(self, request, pk=None):
        test = self.get_object()  # student uchun faqat active testlar
        if not Test.objects.filter(student_visible_q(request.user), pk=test.pk).exists():
            # Sinfdan chiqarilgan: faqat tugamagan ochiq urinishni davom ettirish mumkin, yangisini boshlab bo'lmaydi
            open_att = TestAttempt.objects.filter(test=test, student=request.user, is_completed=False).first()
            if open_att is None or not services.within_grace(open_att):
                raise Http404
        attempt, created = services.start_attempt(test, request.user, services.request_device_id(request))
        attempt.test = test
        data = services.attempt_state(attempt, request, created=created)
        return Response(data, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    def _open_attempt(self, request, pk, check_device=True):
        if not str(pk).isdecimal() or len(str(pk)) > 18:  # lookup_value_regex bilan ikki qavatli himoya
            raise Http404
        attempt = (
            TestAttempt.objects.filter(test_id=pk, student=request.user, is_completed=False)
            .select_related('test').order_by('-started_at').first()
        )
        if attempt is None:
            if not TestAttempt.objects.filter(test_id=pk, student=request.user).exists():
                raise ApiError('Faol urinish topilmadi. Avval testni boshlang.', 'no_active_attempt')
            # Urinishi bor student uchun: yakunlangan testga endi javob qabul qilinmaydi
            if Test.objects.filter(pk=pk).exclude(status=Test.Status.ACTIVE).exists():
                raise services.test_not_active_error()
            raise ApiError('Test allaqachon topshirilgan.', 'already_submitted')
        if attempt.test.status != Test.Status.ACTIVE:
            raise services.test_not_active_error()
        if check_device:
            # X-Device-Id: urinish boshqa qurilmaga ko'chirilgan bo'lsa (yoki header yo'q) — 409 attempt_taken_over
            services.ensure_device(attempt, services.request_device_id(request))
        return attempt

    @action(detail=True, methods=['post'], url_path='save-answer')
    def save_answer(self, request, pk=None):
        attempt = self._open_attempt(request, pk)
        ser = SaveAnswerSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        choice_ids = ser.validated_data.get('selected_choices', [])
        answer = services.save_answer(
            attempt, ser.validated_data['question_id'], choice_ids,
            device_id=services.request_device_id(request), text_answer=ser.validated_data.get('text_answer'),
        )
        data = {
            'detail': 'Saqlandi.',
            'question_id': ser.validated_data['question_id'],
            'selected_choices': list(dict.fromkeys(choice_ids)),
        }
        if 'text_answer' in ser.validated_data:
            data['text_answer'] = answer.text_answer if answer else ''
        return Response(data)

    @action(detail=True, methods=['post'], url_path='tab-switch')
    def tab_switch(self, request, pk=None):
        """Imtihon oynasidan chiqish hodisasi (blur/visibilitychange/to'liq ekrandan chiqish): hisobni 1 ga oshiradi.

        Hisob settings.EXAM_LEAVE_LIMIT (default 2) ga yetsa urinish SERVER tomonida avtomatik yakunlanadi
        (javoblar saqlangan holda baholanadi, submit_reason='leave_limit').
        """
        attempt = self._open_attempt(request, pk)
        attempt, auto_submitted = services.register_leave(attempt.pk, services.request_device_id(request))
        limit = settings.EXAM_LEAVE_LIMIT
        data = {
            'tab_switches': attempt.tab_switches, 'limit': limit,
            'remaining': max(0, limit - attempt.tab_switches), 'auto_submitted': auto_submitted,
        }
        if auto_submitted:
            finished = TestAttempt.objects.select_related('test', 'student').get(pk=attempt.pk)
            data['detail'] = "Imtihon oynasidan ko'p marta chiqdingiz: urinish avtomatik yakunlandi."
            data['result'] = services.build_attempt_result(finished, finished.test.show_results, request)
        return Response(data)

    @action(detail=True, methods=['post'])
    def submit(self, request, pk=None):
        attempt = self._open_attempt(request, pk)
        ser = SubmitSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        finished, ignored = services.submit_attempt(
            attempt, ser.validated_data.get('answers'), ser.validated_data.get('tab_switches'),
            device_id=services.request_device_id(request),
        )
        finished = TestAttempt.objects.select_related('test', 'student').get(pk=finished.pk)
        data = services.build_attempt_result(finished, finished.test.show_results, request)
        if ignored:
            data['ignored_answers'] = ignored
        return Response(data)


# --------------------------------------------------------------------------- Questions

class TestQuestionListCreateView(generics.ListCreateAPIView):
    serializer_class = QuestionSerializer
    permission_classes = [IsAdminOrTeacher]
    pagination_class = QuestionPagination
    filterset_fields = ['question_type', 'difficulty']
    search_fields = ['text']
    ordering_fields = ['order', 'id', 'points']
    ordering = ['order', 'id']

    def get_test(self):
        return get_object_or_404(owned_tests(self.request.user), pk=self.kwargs['test_pk'])

    def get_queryset(self):
        return Question.objects.filter(test=self.get_test()).prefetch_related('choices')

    def perform_create(self, serializer):
        with transaction.atomic():
            test = Test.objects.select_for_update().get(pk=self.get_test().pk)
            ensure_draft(test)
            serializer.save(test=test)


class TestQuestionReorderView(APIView):
    """POST {"order": [question_id, ...]} — faqat DRAFT testda; ro'yxat testning BARCHA savollari permutatsiyasi."""

    permission_classes = [IsAdminOrTeacher]

    def post(self, request, test_pk):
        test = get_object_or_404(owned_tests(request.user), pk=test_pk)
        ser = ReorderSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            test = Test.objects.select_for_update().get(pk=test.pk)
            ensure_draft(test)
            order = duplication.reorder_questions({'test': test}, ser.validated_data['order'])
        return Response({'order': order})


class QuestionDuplicateView(APIView):
    """POST /api/questions/{id}/duplicate/ — savolni (variantlar bilan) shu test (draft)/bank oxiriga nusxalaydi."""

    permission_classes = [IsAdminOrTeacher]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'duplicate'

    def post(self, request, pk):
        qs = Question.objects.select_related('test', 'bank').prefetch_related('choices')
        if not is_admin(request.user):  # QuestionDetailView bilan bir xil egalik qoidasi
            qs = qs.filter(Q(test__created_by=request.user) | Q(bank__created_by=request.user))
        source = get_object_or_404(qs, pk=pk)
        with transaction.atomic():
            if source.test_id:
                test = Test.objects.select_for_update().get(pk=source.test_id)
                ensure_draft(test)
                new_q = duplication.clone_question(source, duplication.next_order(test=test), test=test)
            else:
                from apps.question_bank.models import QuestionBank

                bank = QuestionBank.objects.select_for_update().get(pk=source.bank_id)
                new_q = duplication.clone_question(source, duplication.next_order(bank=bank), bank=bank)
        new_q = Question.objects.prefetch_related('choices').get(pk=new_q.pk)
        return Response(QuestionSerializer(new_q, context={'request': request}).data, status=status.HTTP_201_CREATED)


class QuestionDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = QuestionSerializer
    permission_classes = [IsAdminOrTeacher]

    def get_queryset(self):
        user = self.request.user
        qs = Question.objects.select_related('test', 'bank').prefetch_related('choices')
        if is_admin(user):
            return qs
        return qs.filter(Q(test__created_by=user) | Q(bank__created_by=user))

    def _check_editable(self, question):
        if question.test_id:
            ensure_draft(question.test)

    def update(self, request, *args, **kwargs):
        kwargs['partial'] = True
        self._check_editable(self.get_object())
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        question = self.get_object()
        self._check_editable(question)
        question.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class QuestionImageView(APIView):
    """POST (multipart, maydon: image) — rasm yuklash/almashtirish; DELETE — rasmni olib tashlash."""

    permission_classes = [IsAdminOrTeacher]
    parser_classes = [MultiPartParser, FormParser]

    def _question(self, request, pk):
        qs = Question.objects.select_related('test', 'bank')
        if not is_admin(request.user):
            qs = qs.filter(Q(test__created_by=request.user) | Q(bank__created_by=request.user))
        question = get_object_or_404(qs, pk=pk)
        if question.test_id:
            ensure_draft(question.test)
        return question

    def post(self, request, pk):
        question = self._question(request, pk)
        ser = QuestionImageSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        question.image = ser.validated_data['image']
        question.save(update_fields=['image'])
        return Response(QuestionSerializer(question, context={'request': request}).data)

    def delete(self, request, pk):
        question = self._question(request, pk)
        question.image = None  # fayl diskdan o'chirilmaydi (nusxalar ulashgan bo'lishi mumkin)
        question.save(update_fields=['image'])
        return Response(status=status.HTTP_204_NO_CONTENT)


class QuestionImportView(APIView):
    """POST multipart: file=<.xlsx>, test_id=<id> YOKI bank_id=<id>.

    Hammasi atomic: bitta xato bo'lsa hech narsa yozilmaydi.
    """

    permission_classes = [IsAdminOrTeacher]
    parser_classes = [MultiPartParser, FormParser]
    # Fayl tahlili og'ir (zip-bomb/DoS): foydalanuvchi bo'yicha alohida 'import' limiti (env: DJANGO_THROTTLE_IMPORT)
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'import'

    file_hint = '.xlsx'
    parse_file = staticmethod(parse_questions_workbook)
    allow_pending = False  # javobsiz rejim (to'g'ri javobsiz savollar) faqat Word import -> test uchun

    def parse_upload(self, file, request, is_test):
        return self.parse_file(file)

    def post(self, request, test_pk=None):
        from apps.question_bank.models import QuestionBank

        test_id = test_pk if test_pk is not None else request.data.get('test_id')
        bank_id = None if test_pk is not None else request.data.get('bank_id')
        if bool(test_id) == bool(bank_id):
            raise ApiError('test_id yoki bank_id dan faqat bittasini yuboring.', 'invalid_target')
        file = request.FILES.get('file')
        if file is None:
            raise ApiError(f'"file" maydonida {self.file_hint} fayl yuboring.', 'file_required')

        try:
            if test_id:
                target = get_object_or_404(owned_tests(request.user), pk=int(test_id))
                ensure_draft(target)
                scope = {'test': target}
            else:
                banks = QuestionBank.objects.all() if is_admin(request.user) else QuestionBank.objects.filter(
                    created_by=request.user
                )
                target = get_object_or_404(banks, pk=int(bank_id))
                scope = {'bank': target}
        except ValueError:
            raise ApiError('ID butun son bo\'lishi kerak.', 'invalid_target')

        try:
            items, errors = self.parse_upload(file, request, bool(test_id))
        except ImportFileError as exc:
            raise ApiError(str(exc), 'invalid_file')

        # Qator-qator validatsiya (xuddi API'dagi qoidalar bilan)
        serializers_ok = []
        for item in items:
            ser = QuestionSerializer(data=item['data'], context={'allow_pending': self.allow_pending and bool(test_id)})
            if ser.is_valid():
                serializers_ok.append((ser, item.get('image')))
            else:
                msgs = []
                for field, errs in ser.errors.items():
                    errs = errs if isinstance(errs, list) else [errs]
                    msgs.append(f'{field}: ' + '; '.join(str(e) for e in errs))
                errors.append({'row': item['row'], 'errors': msgs})
        if errors:
            errors.sort(key=lambda e: e['row'])
            return Response(
                {'detail': 'Import bekor qilindi: xato qatorlar bor.', 'code': 'import_errors', 'errors': errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            saved = []
            for ser, image in serializers_ok:
                question = ser.save(**scope)
                if image:  # Word'dan olingan rasm (qirqilgan) savolga biriktiriladi
                    question.image.save(f'q{question.pk}.{image["ext"]}', ContentFile(image['bytes']), save=True)
                saved.append(question)
        ids = [q.id for q in saved]
        pending = [q for q in saved if answer_key.question_needs_answer(q)]
        return Response(
            {
                'created': len(ids), 'question_ids': ids,
                # Javoblar kaliti oynasi uchun: savollar (tartib bilan) va javobsizlari soni
                'questions': [{'id': q.id, 'order': q.order, 'type': q.question_type} for q in saved],
                'needs_answers_count': len(pending),
                'with_images': sum(1 for _, image in serializers_ok if image),
            },
            status=status.HTTP_201_CREATED,
        )


class QuestionImportWordView(QuestionImportView):
    """POST /api/tests/<id>/questions/import-word/ (yoki /api/questions/import-word/ + test_id|bank_id): file=<.docx>.

    Ruxsat, draft cheklovi, limit va xato formati Excel import bilan bir xil (QuestionImportView);
    xato 'row' = savol tartib raqami.
    """

    file_hint = '.docx'
    parse_file = staticmethod(parse_questions_docx)
    allow_pending = True

    def parse_upload(self, file, request, is_test):
        # Javobsiz rejim: avtomatik (faylda hech bir savolda javob yo'q bo'lsa); bankka — hech qachon (javobsiz savol
        # bankda bo'lmasligi kerak). `answers_pending=0` avtomatikani o'chiradi (qat'iy qoidalar), `=1` majburlaydi.
        flag = str(request.data.get('answers_pending', 'auto')).strip().lower()
        pending = None if flag in ('auto', '') else flag in ('1', 'true', 'yes')
        if not is_test:
            pending = False
        return parse_questions_docx(file, pending=pending)


class QuestionImportWordTemplateView(APIView):
    permission_classes = [IsAdminOrTeacher]
    content_negotiation_class = IgnoreFormatNegotiation

    def get(self, request):
        resp = HttpResponse(
            build_template_docx(),
            content_type='application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
        resp['Content-Disposition'] = 'attachment; filename="questions_template.docx"'
        return resp


class QuestionImportTemplateView(APIView):
    permission_classes = [IsAdminOrTeacher]
    content_negotiation_class = IgnoreFormatNegotiation

    def get(self, request):
        resp = HttpResponse(
            build_template_xlsx(),
            content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        resp['Content-Disposition'] = 'attachment; filename="questions_template.xlsx"'
        return resp


class QuestionExportView(APIView):
    """GET /api/questions/export/{test_id}/?format=xlsx|docx"""

    permission_classes = [IsAdminOrTeacher]
    content_negotiation_class = IgnoreFormatNegotiation

    def get(self, request, test_id):
        test = get_object_or_404(owned_tests(request.user), pk=test_id)
        fmt = request.query_params.get('format', 'xlsx').lower()
        if fmt not in ('xlsx', 'docx'):
            raise ApiError('format xlsx yoki docx bo\'lishi kerak.', 'invalid_format')
        questions = list(test.questions.prefetch_related('choices').order_by('order', 'id'))
        if fmt == 'xlsx':
            content = export_questions_xlsx(questions)
            ctype = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        else:
            content = export_questions_docx(test, questions)
            ctype = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        resp = HttpResponse(content, content_type=ctype)
        resp['Content-Disposition'] = f'attachment; filename="{test.test_code}_questions.{fmt}"'
        return resp
