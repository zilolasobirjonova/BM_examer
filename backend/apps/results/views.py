from decimal import Decimal

from django.db.models import (
    Avg,
    Count,
    DurationField,
    Exists,
    ExpressionWrapper,
    F,
    Max,
    Min,
    OuterRef,
    Q,
    Sum,
)
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from apps.accounts.exceptions import ApiError
from apps.accounts.pagination import StandardPagination
from apps.accounts.permissions import IsAdminOrTeacher, IsStudent, is_admin, is_teacher
from apps.classes.models import ClassMembership, SchoolClass
from apps.classes.views import get_readable_class
from apps.tests_app.models import Question, Test
from apps.tests_app.views import IgnoreFormatNegotiation, owned_tests

from . import certificate, class_summary, services
from .export import build_results_pdf, build_results_xlsx
from .models import Answer, AnswerChoice, ClassFirstCertificate, SubmitReason, TestAttempt
from .serializers import StudentAttemptListSerializer, TestResultSerializer, duration_seconds

DURATION = ExpressionWrapper(F('finished_at') - F('started_at'), output_field=DurationField())


def completed_attempts(test):
    return (
        TestAttempt.objects.filter(test=test, is_completed=True)
        .select_related('student').annotate(duration=DURATION)
    )


def student_language_level(student, language):
    """Test tiliga mos o'quvchi darajasi ('' = test til testi emas yoki daraja tanlanmagan)."""
    if language == 'en':
        return student.english_level
    return student.russian_level if language == 'ru' else ''


def test_max_score(test):
    return Question.objects.filter(test=test).aggregate(s=Sum('points'))['s'] or Decimal('0.00')


def ranked(test):
    """Reyting tartibi: foiz kamayish, keyin tezroq tugatgan."""
    return completed_attempts(test).order_by('-percentage', 'duration', 'id')


def requester_classes(user):
    """So'rovchi ko'ra oladigan sinflar: admin va o'qituvchi — hamma sinflar (faqat o'qish)."""
    return SchoolClass.objects.all()


def class_filter(request):
    """`?class=<id>` -> SchoolClass yoki None. Noto'g'ri/begona/mavjud bo'lmagan sinf: 400 invalid_class
    (404 emas: bu test emas, filtr qiymati; mavjudligi oshkor bo'lmasligi uchun bir xil xabar)."""
    raw = request.query_params.get('class')
    if raw in (None, ''):
        return None
    school_class = None
    if raw.isdecimal() and len(raw) <= 18:
        school_class = requester_classes(request.user).filter(pk=int(raw)).first()
    if school_class is None:
        raise ApiError("Bunday sinf topilmadi.", 'invalid_class')
    return school_class


def attempts_in_class(qs, school_class):
    if school_class is None:
        return qs
    return qs.filter(student__class_memberships__school_class=school_class)


def class_stats(memberships):
    """ClassMembership qs (urinishlar bo'yicha filtrlangan) -> sinf bo'yicha guruhlangan statistika."""
    return (
        memberships.values('school_class_id', 'school_class__name')
        .annotate(
            students=Count('student', distinct=True), attempts=Count('student__attempts'),
            avg=Avg('student__attempts__percentage'), mx=Max('student__attempts__percentage'),
        )
    )


# --------------------------------------------------------------------------- student

class MyResultsView(generics.ListAPIView):
    """O'quvchining tugallangan urinishlari (tugallanmaganlari ko'rsatilmaydi)."""

    serializer_class = StudentAttemptListSerializer
    permission_classes = [IsStudent]
    filterset_fields = ['test']
    search_fields = ['test__title', 'test__test_code']
    ordering_fields = ['finished_at', 'percentage', 'score']
    ordering = ['-finished_at', '-id']

    def get_queryset(self):
        return (
            TestAttempt.objects.filter(student=self.request.user, is_completed=True)
            .select_related('test', 'test__subject')
            .annotate(
                max_score=Sum('test__questions__points'),
            )
        )


# --------------------------------------------------------------------------- teacher/admin

class TestResultsView(generics.ListAPIView):
    """Test natijalari + reyting (teacher: o'z testi; admin: hammasi)."""

    serializer_class = TestResultSerializer
    permission_classes = [IsAdminOrTeacher]
    search_fields = ['student__username', 'student__first_name', 'student__last_name']
    ordering_fields = ['percentage', 'score', 'finished_at', 'attempt_number', 'duration']
    ordering = ['-percentage', 'duration', 'id']

    def get_test(self):
        if not hasattr(self, '_test'):
            self._test = get_object_or_404(owned_tests(self.request.user), pk=self.kwargs['test_id'])
        return self._test

    def get_queryset(self):
        return attempts_in_class(completed_attempts(self.get_test()), self._class)

    def list(self, request, *args, **kwargs):
        test = self.get_test()
        self._class = class_filter(request)
        services.close_expired_attempts(test=test)  # qaytib kirmagan o'quvchilarning vaqti o'tgan urinishlari
        queryset = self.filter_queryset(self.get_queryset())
        ranks = {att_id: i for i, att_id in enumerate(ranked(test).values_list('id', flat=True), start=1)}
        ctx = {**self.get_serializer_context(), 'ranks': ranks, 'max_score': test_max_score(test)}
        agg = self.get_queryset().aggregate(
            attempts=Count('id'), students=Count('student', distinct=True),
            avg_percentage=Avg('percentage'), max_percentage=Max('percentage'),
            min_percentage=Min('percentage'),
        )
        summary = {
            'attempts': agg['attempts'], 'students': agg['students'],
            'avg_percentage': round(agg['avg_percentage'] or 0, 2),
            'max_percentage': agg['max_percentage'] or 0, 'min_percentage': agg['min_percentage'] or 0,
            'max_score': ctx['max_score'],
        }
        page = self.paginate_queryset(queryset)
        resp = self.get_paginated_response(TestResultSerializer(page, many=True, context=ctx).data)
        resp.data['test'] = {'id': test.id, 'title': test.title, 'test_code': test.test_code}
        resp.data['summary'] = summary
        by_class = class_stats(ClassMembership.objects.filter(
            school_class__in=requester_classes(request.user),
            student__attempts__test=test, student__attempts__is_completed=True,
        )).order_by('school_class__name')
        resp.data['by_class'] = [
            {
                'class_id': r['school_class_id'], 'name': r['school_class__name'], 'students': r['students'],
                'attempts': r['attempts'], 'avg_percentage': round(r['avg'] or 0, 2),
                'max_percentage': r['mx'] or 0,
            }
            for r in by_class
        ]
        return resp


HARD_ERROR_RATE = 60  # error_rate >= 60 -> 'hard'
MEDIUM_ERROR_RATE = 30  # 30 <= error_rate < 60 -> 'medium'; < 30 -> 'easy'
QUESTION_TEXT_LIMIT = 200
TOP_WRONG_CHOICES = 3
QUESTION_STATS_ORDERINGS = ('error_rate', '-error_rate', 'order')


def difficulty_label(error_rate):
    if error_rate is None:
        return None
    if error_rate >= HARD_ERROR_RATE:
        return 'hard'
    return 'medium' if error_rate >= MEDIUM_ERROR_RATE else 'easy'


def shorten(text, limit=QUESTION_TEXT_LIMIT):
    return text if len(text) <= limit else text[:limit - 1] + '…'


class QuestionsStatsView(APIView):
    """GET /api/results/test/{id}/questions-stats/?class=<id>&ordering=error_rate|-error_rate|order

    Savollar bo'yicha tahlil (faqat TUGALLANGAN urinishlar). Teacher — o'z testi; admin — hammasi; student — 403.
    Hisob: xato+javobsiz = urinishlar - to'g'ri; error_rate = (xato+javobsiz) / urinishlar * 100 (urinish 0 -> null);
    difficulty_label: >= 60 'hard', 30..60 'medium', < 30 'easy'. wrong_choices — eng ko'p tanlangan NOTO'G'RI
    variantlar (top 3; multiple'da har variant alohida). So'rovlar soni savollar soniga bog'liq emas (5 ta agregat).
    """

    permission_classes = [IsAdminOrTeacher]

    def get(self, request, test_id):
        test = get_object_or_404(owned_tests(request.user), pk=test_id)
        ordering = request.query_params.get('ordering', '-error_rate')
        if ordering not in QUESTION_STATS_ORDERINGS:
            raise ApiError(
                "ordering error_rate, -error_rate yoki order bo'lishi kerak.", 'invalid_ordering'
            )
        school_class = class_filter(request)
        services.close_expired_attempts(test=test)
        attempts_qs = attempts_in_class(TestAttempt.objects.filter(test=test, is_completed=True), school_class)
        agg = attempts_qs.aggregate(attempts=Count('id'), students=Count('student', distinct=True))
        total = agg['attempts']

        questions = list(Question.objects.filter(test=test).order_by('order', 'id'))
        per_q = {
            r['question_id']: r
            for r in Answer.objects.filter(attempt__in=attempts_qs.values('id'))
            .annotate(has_choice=Exists(AnswerChoice.objects.filter(answer=OuterRef('pk'))) | ~Q(text_answer=''))
            .values('question_id')
            .annotate(
                answered=Count('id', filter=Q(has_choice=True)),
                correct=Count('id', filter=Q(is_correct=True)),
                pts=Sum('points_earned'),
            )
        }
        wrong = {}
        for r in (
            AnswerChoice.objects.filter(answer__attempt__in=attempts_qs.values('id'), choice__is_correct=False)
            .values('answer__question_id', 'choice_id', 'choice__text').annotate(n=Count('id'))
        ):
            wrong.setdefault(r['answer__question_id'], []).append(
                {'choice_id': r['choice_id'], 'text': r['choice__text'], 'count': r['n']}
            )

        # Qisqa javob: eng ko'p yozilgan NOTO'G'RI matnlar (kichik harfga keltirib guruhlanadi)
        wrong_texts = {}
        short_ids = [q.id for q in questions if q.question_type == Question.QuestionType.SHORT_ANSWER]
        if short_ids:
            for qid, text in (
                Answer.objects.filter(attempt__in=attempts_qs.values('id'), question_id__in=short_ids, is_correct=False)
                .exclude(text_answer='').values_list('question_id', 'text_answer')
            ):
                bucket = wrong_texts.setdefault(qid, {})
                key = ' '.join(text.lower().split())
                bucket[key] = bucket.get(key, 0) + 1

        items = []
        for q in questions:
            row = per_q.get(q.id, {})
            answered, correct = row.get('answered', 0), row.get('correct', 0)
            rate = round((total - correct) / total * 100, 2) if total else None
            top = sorted(wrong.get(q.id, []), key=lambda w: (-w['count'], w['choice_id']))[:TOP_WRONG_CHOICES]
            items.append({
                'question_id': q.id, 'order': q.order, 'question_type': q.question_type,
                'text': shorten(q.text), 'points': q.points,
                'answered_count': answered, 'skipped_count': total - answered,
                'correct_count': correct, 'wrong_count': answered - correct,
                'error_rate': rate,
                'avg_points': round((row.get('pts') or 0) / total, 2) if total else None,
                'wrong_choices': top, 'difficulty_label': difficulty_label(rate),
            })
            if q.question_type == Question.QuestionType.SHORT_ANSWER:
                texts = sorted(wrong_texts.get(q.id, {}).items(), key=lambda kv: (-kv[1], kv[0]))[:TOP_WRONG_CHOICES]
                items[-1]['wrong_texts'] = [{'text': t, 'count': n} for t, n in texts]
        if ordering == 'order':
            items.sort(key=lambda i: (i['order'], i['question_id']))
        else:
            rated = [i for i in items if i['error_rate'] is not None]
            unrated = [i for i in items if i['error_rate'] is None]
            sign = 1 if ordering == 'error_rate' else -1
            rated.sort(key=lambda i: (sign * i['error_rate'], i['order'], i['question_id']))
            unrated.sort(key=lambda i: (i['order'], i['question_id']))
            items = rated + unrated
        return Response({
            'test': {'id': test.id, 'title': test.title, 'test_code': test.test_code},
            'attempts': total, 'students': agg['students'], 'questions': items,
        })


class TestResultsExportView(APIView):
    """GET /api/results/test/{id}/export/?format=pdf|xlsx"""

    permission_classes = [IsAdminOrTeacher]
    content_negotiation_class = IgnoreFormatNegotiation

    def get(self, request, test_id):
        test = get_object_or_404(owned_tests(request.user), pk=test_id)
        fmt = request.query_params.get('format', 'xlsx').lower()
        if fmt not in ('pdf', 'xlsx'):
            raise ApiError('format pdf yoki xlsx bo\'lishi kerak.', 'invalid_format')
        school_class = class_filter(request)
        services.close_expired_attempts(test=test)
        max_score = test_max_score(test)
        # rank — BUTUN reyting bo'yicha (sinf filtri bilan ham o'zgarmaydi)
        ranks = {att_id: i for i, att_id in enumerate(ranked(test).values_list('id', flat=True), start=1)}
        attempts = list(attempts_in_class(ranked(test), school_class))
        names = {}
        for sid, cname in ClassMembership.objects.filter(
            school_class__in=requester_classes(request.user), student_id__in={a.student_id for a in attempts}
        ).order_by('school_class__name').values_list('student_id', 'school_class__name'):
            names.setdefault(sid, []).append(cname)
        rows = []
        for a in attempts:
            rows.append({
                'rank': ranks[a.id],
                'classes': ', '.join(names.get(a.student_id, [])),
                'grade_level': a.student.grade_level,
                'language_level': student_language_level(a.student, test.language),
                'submit_reason': a.submit_reason,
                'student': a.student.get_full_name() or a.student.username,
                'username': a.student.username,
                'attempt_number': a.attempt_number,
                'score': a.score, 'max_score': max_score, 'percentage': a.percentage,
                'correct_answers': a.correct_answers, 'total_questions': a.total_questions,
                'duration_seconds': duration_seconds(a), 'tab_switches': a.tab_switches,
                'device_switches': a.device_switches,
                'finished_at': a.finished_at,
            })
        if fmt == 'pdf':
            content, ctype = build_results_pdf(test, rows), 'application/pdf'
        else:
            content = build_results_xlsx(test, rows)
            ctype = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        resp = HttpResponse(content, content_type=ctype)
        resp['Content-Disposition'] = f'attachment; filename="{test.test_code}_results.{fmt}"'
        return resp


class AttemptDetailView(APIView):
    """Bitta urinish. Student — faqat o'zining va faqat tugallangan; teacher — o'z testiniki; admin — hammasi."""

    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        user = request.user
        qs = TestAttempt.objects.select_related('test', 'student')
        if is_admin(user):
            staff = True
        elif is_teacher(user):
            staff = True
            qs = qs.filter(test__created_by=user)
        else:
            staff = False
            qs = qs.filter(student=user)
        attempt = get_object_or_404(qs, pk=pk)
        if not attempt.is_completed and not services.within_grace(attempt):
            # Vaqti o'tgan, lekin hali yopilmagan urinish: hisoblab yop (o'quvchi qaytib kirganda natijasini ko'radi)
            services.finalize_attempt(
                attempt.pk, finished_at=services.attempt_deadline(attempt), reason=SubmitReason.TIMEOUT
            )
            attempt = get_object_or_404(qs, pk=pk)
        if not staff and not attempt.is_completed:
            raise ApiError('Urinish hali tugallanmagan.', 'attempt_not_completed', status=403)
        return Response(
            services.build_attempt_result(attempt, attempt.test.show_results, request, staff=staff)
        )


class StatsView(APIView):
    """Teacher: o'z testlari statistikasi; admin: butun tizim."""

    permission_classes = [IsAdminOrTeacher]

    def get(self, request):
        tests = owned_tests(request.user)
        services.close_expired_attempts(tests=tests)
        attempts = TestAttempt.objects.filter(test__in=tests, is_completed=True)
        status_counts = {
            row['status']: row['n'] for row in tests.values('status').annotate(n=Count('id'))
        }
        agg = attempts.aggregate(
            total=Count('id'), students=Count('student', distinct=True), avg=Avg('percentage'),
            b0=Count('id', filter=Q(percentage__lt=20)),
            b1=Count('id', filter=Q(percentage__gte=20, percentage__lt=40)),
            b2=Count('id', filter=Q(percentage__gte=40, percentage__lt=60)),
            b3=Count('id', filter=Q(percentage__gte=60, percentage__lt=80)),
            b4=Count('id', filter=Q(percentage__gte=80)),
        )
        per_test = (
            tests.select_related('subject')
            .annotate(
                attempts_count=Count('attempts', filter=Q(attempts__is_completed=True)),
                avg_percentage=Avg('attempts__percentage', filter=Q(attempts__is_completed=True)),
            )
            .order_by('-created_at')[:50]
        )
        per_class = class_stats(ClassMembership.objects.filter(
            school_class__in=requester_classes(request.user),
            student__attempts__is_completed=True, student__attempts__test__in=tests,
        )).order_by('-school_class__created_at', '-school_class_id')[:50]
        return Response({
            'tests': {
                'total': sum(status_counts.values()),
                'draft': status_counts.get('draft', 0),
                'active': status_counts.get('active', 0),
                'completed': status_counts.get('completed', 0),
            },
            'attempts': agg['total'],
            'students': agg['students'],
            'avg_percentage': round(agg['avg'] or 0, 2),
            'score_distribution': {
                '0-20': agg['b0'], '20-40': agg['b1'], '40-60': agg['b2'], '60-80': agg['b3'], '80-100': agg['b4'],
            },
            'per_class': [
                {
                    'id': r['school_class_id'], 'name': r['school_class__name'], 'students': r['students'],
                    'attempts': r['attempts'], 'avg_percentage': round(r['avg'] or 0, 2),
                }
                for r in per_class
            ],
            'per_test': [
                {
                    'id': t.id, 'title': t.title, 'test_code': t.test_code, 'status': t.status,
                    'subject': t.subject.name, 'attempts': t.attempts_count,
                    'avg_percentage': round(t.avg_percentage or 0, 2),
                }
                for t in per_test
            ],
        })


def mask_name(user):
    """Maxfiylik: 'Ali Karimov' -> 'A. K.'; ism+familiya to'liq bo'lmasa username'ning 1-harfi + '***'."""
    first, last = (user.first_name or '').strip(), (user.last_name or '').strip()
    if first and last:
        return f'{first[0].upper()}. {last[0].upper()}.'
    return mask_username(user)


def mask_username(user):
    return (user.username[:1] or '?') + '***'


class LeaderboardView(APIView):
    """
    Har student uchun ENG YAXSHI urinish; tartib: foiz kamayish, keyin tezroq.
    Teacher (o'z testi)/admin ko'ra oladi (to'liq ism/username); student — faqat o'zi kamida bitta urinishni tugatgan
    (va test draft bo'lmagan) testning reytingini ko'radi; boshqa o'quvchilarning ismi/username'i maskalanadi
    (o'zining qatori — `is_me` — to'liq).
    """

    permission_classes = [IsAuthenticated]

    def get(self, request, test_id):
        user = request.user
        if is_admin(user) or is_teacher(user):
            test = get_object_or_404(owned_tests(user), pk=test_id)
        else:
            test = get_object_or_404(
                Test.objects.exclude(status=Test.Status.DRAFT).filter(
                    attempts__student=user, attempts__is_completed=True
                ).distinct(),
                pk=test_id,
            )
        full = is_admin(user) or is_teacher(user)
        best, seen = [], set()
        for a in ranked(test):
            if a.student_id in seen:
                continue
            seen.add(a.student_id)
            best.append(a)
        rows = [
            {
                'rank': i,
                'student': (
                    a.student.get_full_name() or a.student.username
                    if full or a.student_id == user.id else mask_name(a.student)
                ),
                'username': a.student.username if full or a.student_id == user.id else mask_username(a.student),
                'score': a.score,
                'percentage': a.percentage,
                'duration_seconds': duration_seconds(a),
                'attempt_number': a.attempt_number,
                'is_me': a.student_id == user.id,
            }
            for i, a in enumerate(best, start=1)
        ]
        paginator = StandardPagination()
        page = paginator.paginate_queryset(rows, request, view=self)
        resp = paginator.get_paginated_response(page)
        resp.data['test'] = {'id': test.id, 'title': test.title, 'test_code': test.test_code}
        return resp


# --------------------------------------------------------------------------- sertifikat

class CertificateView(APIView):
    """GET /api/results/attempt/{id}/certificate/ -> PDF. Student — o'ziniki; teacher — o'z testiniki; admin — hammasi.
    Begona urinish: 404. Tugallanmagan: 409 attempt_not_finished. Ball o'quvchidan yashirin bo'lsa: 403."""

    permission_classes = [IsAuthenticated]
    content_negotiation_class = IgnoreFormatNegotiation
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'certificate'

    def get(self, request, pk):
        user = request.user
        qs = TestAttempt.objects.select_related('test', 'test__subject', 'student')
        staff = is_admin(user) or is_teacher(user)
        if is_teacher(user) and not is_admin(user):
            qs = qs.filter(test__created_by=user)
        elif not staff:
            qs = qs.filter(student=user)
        attempt = get_object_or_404(qs, pk=pk)
        if not attempt.is_completed and not services.within_grace(attempt):
            # vaqti o'tgan ochiq urinish: avval yopamiz (AttemptDetailView bilan bir xil)
            services.finalize_attempt(
                attempt.pk, finished_at=services.attempt_deadline(attempt), reason=SubmitReason.TIMEOUT
            )
            attempt = get_object_or_404(qs, pk=pk)
        if not attempt.is_completed:
            raise ApiError('Urinish hali tugallanmagan.', 'attempt_not_finished', status=409)
        if not staff and not certificate.score_visible_to_student(attempt):
            raise ApiError('Natijalar hali ochilmagan.', 'certificate_unavailable', status=403)
        certificate.ensure_certificate_code(attempt)
        resp = HttpResponse(certificate.build_certificate_pdf(attempt), content_type='application/pdf')
        resp['Content-Disposition'] = f'attachment; filename="sertifikat-{attempt.certificate_code}.pdf"'
        resp['Cache-Control'] = 'private'
        return resp


class CertificateVerifyView(APIView):
    """GET /api/certificates/verify/<kod>/ — ommaviy (autentifikatsiyasiz) tekshiruv. Faqat ism, test/sinf va ball.
    Kod avval urinish (type=attempt), keyin sinf 1-o'rin (type=class_first) sertifikatlaridan izlanadi."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'certificate_verify'

    def get(self, request, code):
        normalized = certificate.normalize_code(code)
        attempt = None
        if normalized:
            attempt = (
                TestAttempt.objects.select_related('test', 'test__subject', 'student')
                .filter(certificate_code=normalized, is_completed=True).first()
            )
        if attempt is None:
            cls_cert = (
                ClassFirstCertificate.objects.filter(code=normalized).first() if normalized else None
            )
            if cls_cert is not None:
                return Response(certificate.class_public_payload(cls_cert))
            return Response(
                {'valid': False, 'detail': 'Bunday sertifikat topilmadi.', 'code': 'certificate_not_found'},
                status=404,
            )
        return Response(certificate.public_payload(attempt))


# --------------------------------------------------------------------------- sinf jamlama jadvali

def _summary_for(request, pk):
    school_class = get_readable_class(request, pk)  # admin va teacher - har qanday mavjud sinf (o'qish); yo'q sinf: 404
    test_ids = class_summary.parse_test_ids(request.query_params.get('tests'))
    title = class_summary.clean_title(request.query_params.get('title'))
    return class_summary.build_summary(school_class, test_ids, title)


class ClassSummaryView(APIView):
    """GET /api/classes/{id}/summary/?tests=1,2,3&title=... - sinf jamlama jadvali (qoidalar: class_summary.py)."""

    permission_classes = [IsAdminOrTeacher]

    def get(self, request, pk):
        return Response(_summary_for(request, pk))


class ClassSummaryCertificateView(APIView):
    """GET /api/classes/{id}/summary/certificate/?tests=...&student=<id> - 1-o'rin egasiga PDF diplom.
    Sertifikat huquqi yo'q: 409 certificate_not_eligible. 1-o'rinda tenglik: `student` shart (409 tie_for_first);
    `student` 1-o'rin egasi bo'lmasa: 400 student_not_first."""

    permission_classes = [IsAdminOrTeacher]
    content_negotiation_class = IgnoreFormatNegotiation
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'certificate'

    def get(self, request, pk):
        summary = _summary_for(request, pk)
        if not summary['certificate_eligible']:
            raise ApiError(
                "Hali sertifikat berish mumkin emas: birorta o'quvchi natija topshirmagan.",
                'certificate_not_eligible', status=409,
            )
        firsts = summary['first_place_student_ids']
        raw = request.query_params.get('student')
        if raw not in (None, ''):
            if not raw.isdigit() or int(raw) not in firsts:
                raise ApiError("Tanlangan o'quvchi 1-o'rin egasi emas.", 'student_not_first')
            student_id = int(raw)
        elif len(firsts) == 1:
            student_id = firsts[0]
        else:
            raise ApiError(
                "1-o'rinda bir nechta o'quvchi bor. `student=<id>` bilan birini tanlang.", 'tie_for_first',
                status=409, extra={'first_place_student_ids': firsts},
            )
        cert = class_summary.issue_first_place_certificate(summary, student_id)
        resp = HttpResponse(certificate.build_class_first_pdf(cert), content_type='application/pdf')
        resp['Content-Disposition'] = f'attachment; filename="diplom-{cert.code}.pdf"'
        resp['Cache-Control'] = 'private'
        return resp
