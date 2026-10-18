from django.db.models import Count
from rest_framework import status, viewsets
from rest_framework.permissions import SAFE_METHODS, BasePermission, IsAuthenticated
from rest_framework.response import Response

from apps.accounts.exceptions import ApiError
from apps.accounts.permissions import IsAdmin, IsAdminOrTeacher

from .models import Subject
from .serializers import SubjectSerializer


class SubjectPermission(BasePermission):
    """O'qish: har qanday autentifikatsiyalangan; qo'shish (POST): admin yoki teacher;
    tahrirlash/o'chirish: faqat admin.

    Nima uchun: fan — umumiy lug'at; teacher boshqa o'qituvchilarning testlari bog'langan fanni
    nomini o'zgartirib yoki o'chirib yubormasligi kerak.
    """

    def has_permission(self, request, view):
        if request.method in SAFE_METHODS:
            return IsAuthenticated().has_permission(request, view)
        if request.method == 'POST':
            return IsAdminOrTeacher().has_permission(request, view)
        return IsAdmin().has_permission(request, view)


class SubjectViewSet(viewsets.ModelViewSet):
    serializer_class = SubjectSerializer
    permission_classes = [SubjectPermission]
    lookup_value_regex = r'\d{1,18}'
    queryset = Subject.objects.annotate(tests_count_annot=Count('tests', distinct=True))
    search_fields = ['name', 'description']
    ordering_fields = ['name', 'created_at']
    ordering = ['name']

    def destroy(self, request, *args, **kwargs):
        subject = self.get_object()
        # Test.subject = PROTECT, QuestionBank.subject = CASCADE (bank savollarini yo'qotmaslik uchun ham bloklaymiz)
        if subject.tests.exists():
            raise ApiError(
                'Bu fanga tegishli testlar mavjud, o\'chirib bo\'lmaydi.', 'subject_in_use', status=409
            )
        if subject.question_banks.exists():
            raise ApiError(
                'Bu fanga tegishli savol banklari mavjud, o\'chirib bo\'lmaydi.', 'subject_in_use', status=409
            )
        subject.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
