from django.db import transaction
from django.db.models import Count, Max
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.exceptions import ApiError
from apps.accounts.pagination import QuestionPagination
from apps.accounts.permissions import IsAdminOrTeacher, is_admin
from apps.tests_app import duplication
from apps.tests_app.models import Question
from apps.tests_app.serializers import QuestionSerializer
from apps.tests_app.utils import clone_question_to_test
from apps.tests_app.views import ReorderSerializer, ensure_draft, owned_tests

from .models import QuestionBank
from .serializers import AddToTestSerializer, QuestionBankSerializer


class QuestionBankViewSet(viewsets.ModelViewSet):
    serializer_class = QuestionBankSerializer
    permission_classes = [IsAdminOrTeacher]
    lookup_value_regex = r'\d{1,18}'
    filterset_fields = ['subject']
    search_fields = ['name']
    ordering_fields = ['created_at', 'name']
    ordering = ['-created_at']

    def get_queryset(self):
        qs = QuestionBank.objects.select_related('subject').annotate(
            questions_count=Count('questions', distinct=True)
        )
        return qs if is_admin(self.request.user) else qs.filter(created_by=self.request.user)

    def filter_queryset(self, queryset):
        # ?search=/?difficulty= detail action'larda savollarga tegishli; bankni topishga ta'sir qilmasin
        return queryset if self.detail else super().filter_queryset(queryset)

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user)

    @action(detail=True, methods=['get', 'post'], url_path='questions')
    def questions(self, request, pk=None):
        bank = self.get_object()
        if request.method == 'POST':
            ser = QuestionSerializer(data=request.data, context={'request': request})
            ser.is_valid(raise_exception=True)
            ser.save(bank=bank)
            return Response(ser.data, status=status.HTTP_201_CREATED)

        qs = Question.objects.filter(bank=bank).prefetch_related('choices')
        for field in ('question_type', 'difficulty'):
            if request.query_params.get(field):
                qs = qs.filter(**{field: request.query_params[field]})
        if request.query_params.get('search'):
            qs = qs.filter(text__icontains=request.query_params['search'])
        qs = qs.order_by('order', 'id')
        paginator = QuestionPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        return paginator.get_paginated_response(
            QuestionSerializer(page, many=True, context={'request': request}).data
        )

    @action(detail=True, methods=['post'], url_path='questions/reorder')
    def reorder(self, request, pk=None):
        """POST {"order": [question_id, ...]} — bank savollari tartibi (draft cheklovi yo'q)."""
        self.get_object()  # egalik: teacher faqat o'z banki (begona -> 404), admin hammasi
        ser = ReorderSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            bank = QuestionBank.objects.select_for_update().get(pk=pk)
            order = duplication.reorder_questions({'bank': bank}, ser.validated_data['order'])
        return Response({'order': order})

    @action(detail=True, methods=['post'], url_path='add-to-test')
    def add_to_test(self, request, pk=None):
        """Bank savollarini (variantlari bilan) testga NUSXALAYDI. question_ids berilmasa — hammasi."""
        bank = self.get_object()
        ser = AddToTestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        with transaction.atomic():
            test = get_object_or_404(
                owned_tests(request.user).select_for_update(), pk=ser.validated_data['test_id']
            )
            ensure_draft(test)
            qs = Question.objects.filter(bank=bank).prefetch_related('choices').order_by('order', 'id')
            wanted = ser.validated_data.get('question_ids')
            if wanted is not None:
                wanted = list(dict.fromkeys(wanted))
                found = {q.id: q for q in qs.filter(id__in=wanted)}
                missing = [i for i in wanted if i not in found]
                if missing:
                    raise ApiError(
                        f'Bu bankda yo\'q savollar: {missing}', 'invalid_questions',
                    )
                source = [found[i] for i in wanted]
            else:
                source = list(qs)
            if not source:
                raise ApiError('Bankda nusxalanadigan savol yo\'q.', 'empty_bank')
            last = Question.objects.filter(test=test).aggregate(m=Max('order'))['m'] or 0
            created = [
                clone_question_to_test(q, test, last + i) for i, q in enumerate(source, start=1)
            ]
        return Response({'added': len(created), 'question_ids': [q.id for q in created]},
                        status=status.HTTP_201_CREATED)
