from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.exceptions import ApiError
from apps.accounts.pagination import StandardPagination
from apps.accounts.permissions import IsAdminOrTeacher, is_admin, is_teacher

from . import services
from .models import ClassMembership, SchoolClass
from .serializers import (
    AddStudentsSerializer,
    MemberSerializer,
    RemoveStudentsSerializer,
    SchoolClassSerializer,
    StudentClassSerializer,
)


def staff_classes(user):
    """Admin — hamma sinflar; teacher — faqat o'zinikilari; boshqalar — hech narsa."""
    if is_admin(user):
        return SchoolClass.objects.all()
    if is_teacher(user):
        return SchoolClass.objects.filter(owner=user)
    return SchoolClass.objects.none()


def readable_classes(user):
    """O'qish uchun: staff_classes + (teacher uchun) HAMMA avto-guruhlar ('{N}-sinf', auto_grade != null).
    Avto-guruh egasi texnik (birinchi teacher/admin), shuning uchun hamma o'qituvchi ko'ra olishi kerak.
    Yozish (tahrirlash, o'chirish, a'zo qo'shish/chiqarish) uchun staff_classes ishlatiladi."""
    if is_admin(user):
        return SchoolClass.objects.all()
    if is_teacher(user):
        return SchoolClass.objects.filter(Q(owner=user) | Q(auto_grade__isnull=False))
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
        return [IsAdminOrTeacher()]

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

    def _require_owner_or_admin(self, school_class):
        # Boshqa o'qituvchining avto-guruhi o'qish uchun ochiq, lekin o'zgartirib bo'lmaydi (aks holda 403).
        user = self.request.user
        if not (is_admin(user) or school_class.owner_id == user.pk):
            raise ApiError("Bu sinfni faqat egasi yoki admin o'zgartira oladi.", 'forbidden', status=403)

    def perform_update(self, serializer):
        self._require_owner_or_admin(serializer.instance)
        try:
            with transaction.atomic():
                serializer.save()
        except IntegrityError:
            raise _name_taken()

    def destroy(self, request, *args, **kwargs):
        school_class = self.get_object()
        self._require_owner_or_admin(school_class)
        if services.is_sole_class_of_open_test(school_class):
            raise ApiError(
                "Bu sinf tugallanmagan testning yagona sinfi. Avval testni boshqa sinfga yoki kod bilan "
                "ochishga o'tkazing.", 'class_in_use', status=409,
            )
        school_class.delete()  # tayinlashlar va a'zoliklar avtomatik uziladi
        return Response(status=status.HTTP_204_NO_CONTENT)


def get_staff_class(request, pk, write=False):
    """Teacher: o'qish — o'z sinflari + hamma avto-guruh; yozish (write=True) — faqat o'z sinflari. Admin — hammasi.
    Ruxsatsiz sinf: 404 (mavjudligi oshkor bo'lmasin)."""
    return get_object_or_404((staff_classes if write else readable_classes)(request.user), pk=pk)


class ClassStudentsView(APIView):
    """GET — a'zolar (sahifalangan, ?search=, ?ordering=joined_at|-joined_at|username|-username);
    POST {"usernames": [...], "student_ids": [...]} — qo'shish (qisman natija ruxsat)."""

    permission_classes = [IsAdminOrTeacher]
    ORDERINGS = {
        'joined_at': 'joined_at', '-joined_at': '-joined_at',
        'username': 'student__username', '-username': '-student__username',
    }

    def get(self, request, pk):
        school_class = get_staff_class(request, pk)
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
        school_class = get_staff_class(request, pk, write=True)
        ser = AddStudentsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response(services.add_students(school_class, **ser.validated_data))


class ClassStudentDetailView(APIView):
    permission_classes = [IsAdminOrTeacher]

    def delete(self, request, pk, student_id):
        school_class = get_staff_class(request, pk, write=True)
        membership = get_object_or_404(ClassMembership, school_class=school_class, student_id=student_id)
        membership.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClassStudentsRemoveView(APIView):
    permission_classes = [IsAdminOrTeacher]

    def post(self, request, pk):
        school_class = get_staff_class(request, pk, write=True)
        ser = RemoveStudentsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        return Response({'removed': services.remove_students(school_class, ser.validated_data['student_ids'])})
