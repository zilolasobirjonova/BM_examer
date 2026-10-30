from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.exceptions import ApiError
from apps.accounts.pagination import StandardPagination
from apps.accounts.permissions import IsAdmin, IsAdminOrTeacher, is_admin, is_teacher

from . import services
from .models import ClassMembership, SchoolClass
from .serializers import (
    AddStudentsSerializer,
    MemberSerializer,
    RemoveStudentsSerializer,
    SchoolClassSerializer,
    StudentClassSerializer,
)


def readable_classes(user):
    """O'qish uchun: admin va o'qituvchi — HAMMA sinflar (o'qituvchi uchun faqat o'qish); boshqalar — hech narsa.
    Yozish (yaratish, tahrirlash, o'chirish, a'zolarni boshqarish) FAQAT admin (IsAdmin)."""
    if is_admin(user) or is_teacher(user):
        return SchoolClass.objects.all()
    return SchoolClass.objects.none()


def _name_taken():
    return ApiError('Sizda bu nomli sinf allaqachon mavjud.', 'already_taken', status=400)


class SchoolClassViewSet(viewsets.ModelViewSet):
    lookup_value_regex = r'\d{1,18}'
    filterset_fields = ['owner']
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'created_at', 'students_count']
    ordering = ['name']

    def get_permissions(self):
        if self.action in ('list', 'retrieve'):
            return [IsAuthenticated()]
        return [IsAdmin()]  # yozuv amallari faqat admin; o'qituvchi -> 403

    def _is_staff(self):
        user = self.request.user
        return is_admin(user) or is_teacher(user)

    def get_serializer_class(self):
        return SchoolClassSerializer if self._is_staff() else StudentClassSerializer

    def get_queryset(self):
        user = self.request.user
        if self._is_staff():
            return readable_classes(user).select_related('owner').annotate(
                students_count=Count('memberships', distinct=True), tests_count=Count('tests', distinct=True),
            )
        # student: faqat a'zo bo'lgan sinflari (a'zolar ro'yxati hech qachon ochilmaydi)
        return (
            SchoolClass.objects.filter(pk__in=ClassMembership.objects.filter(student=user).values('school_class_id'))
            .select_related('owner')
            .annotate(students_count=Count('memberships', distinct=True))
        )

    def filter_queryset(self, queryset):
        # Detail action'larda query-param filtrlari obyektni topishga ta'sir qilmasin
        return queryset if self.detail else super().filter_queryset(queryset)

    def perform_create(self, serializer):
        try:
            with transaction.atomic():
                serializer.save(owner=self.request.user)
        except IntegrityError:  # parallel so'rov: nom unikalligi (katta-kichik harfsiz)
            raise _name_taken()

    def perform_update(self, serializer):
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError:
            raise _name_taken()

    def destroy(self, request, *args, **kwargs):
        school_class = self.get_object()
        if services.is_sole_class_of_open_test(school_class):
            raise ApiError(
                "Bu sinf tugallanmagan testning yagona sinfi. Avval testni boshqa sinfga yoki kod bilan "
                "ochishga o'tkazing.", 'class_in_use', status=409,
            )
        school_class.delete()  # tayinlashlar va a'zoliklar avtomatik uziladi
        return Response(status=status.HTTP_204_NO_CONTENT)


def get_readable_class(request, pk):
    """Admin va o'qituvchi: har qanday mavjud sinf (o'qish). Yo'q sinf: 404."""
    return get_object_or_404(readable_classes(request.user), pk=pk)


class ClassStudentsView(APIView):
    """GET — a'zolar (sahifalangan, ?search=, ?ordering=joined_at|-joined_at|username|-username);
    POST {"usernames": [...], "student_ids": [...]} — qo'shish (qisman natija ruxsat)."""

    ORDERINGS = {
        'joined_at': 'joined_at', '-joined_at': '-joined_at',
        'username': 'student__username', '-username': '-student__username',
    }

    def get_permissions(self):
        # GET (o'qish) — admin va o'qituvchi; POST (qo'shish) — faqat admin
        return [IsAdminOrTeacher()] if self.request.method == 'GET' else [IsAdmin()]

    def get(self, request, pk):
        school_class = get_readable_class(request, pk)
        qs = ClassMembership.objects.filter(school_class=school_class).select_related('student')
        term = request.query_params.get('search', '').strip()
        if term:
            qs = qs.filter(
                Q(student__username__icontains=term) | Q(student__first_name__icontains=term)
                | Q(student__last_name__icontains=term)
            )
        order = self.ORDERINGS.get(request.query_params.get('ordering', ''), 'student__username')
        qs = qs.order_by(order, 'id')
        paginator = StandardPagination()
        page = paginator.paginate_queryset(qs, request, view=self)
        return paginator.get_paginated_response(MemberSerializer(page, many=True).data)

    def post(self, request, pk):
        school_class = get_readable_class(request, pk)
        ser = AddStudentsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response(services.add_students(school_class, actor=request.user, **ser.validated_data))


class ClassStudentDetailView(APIView):
    permission_classes = [IsAdmin]

    def delete(self, request, pk, student_id):
        school_class = get_readable_class(request, pk)
        membership = get_object_or_404(ClassMembership, school_class=school_class, student_id=student_id)
        membership.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClassStudentsRemoveView(APIView):
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        school_class = get_readable_class(request, pk)
        ser = RemoveStudentsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response({'removed': services.remove_students(school_class, ser.validated_data['student_ids'])})
