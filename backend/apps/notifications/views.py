from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.accounts.exceptions import ApiError

from .models import Notification
from .serializers import NotificationSerializer


class NotificationViewSet(mixins.ListModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Faqat O'Z bildirishnomalari (boshqasiniki 404). Doim yangisi birinchi."""

    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    lookup_value_regex = r'\d{1,18}'

    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    def filter_queryset(self, queryset):
        raw = self.request.query_params.get('is_read')
        if raw:
            value = raw.lower()
            if value not in ('true', 'false'):
                raise ApiError("is_read faqat true yoki false bo'lishi mumkin.", 'invalid_filter')
            queryset = queryset.filter(is_read=(value == 'true'))
        return queryset

    def list(self, request, *args, **kwargs):
        """Sahifalangan ro'yxat + `unread_count`: foydalanuvchining O'QILMAGAN JAMI (sahifa/?is_read filtridan mustaqil;
        navbar belgisi uchun alohida so'rov kerak bo'lmasin). Qo'shimcha so'rov: bitta COUNT."""
        response = super().list(request, *args, **kwargs)
        response.data['unread_count'] = Notification.objects.filter(user=request.user, is_read=False).count()
        return response

    @action(detail=False, methods=['get'], url_path='unread-count')
    def unread_count(self, request):
        return Response({'count': self.get_queryset().filter(is_read=False).count()})

    @action(detail=True, methods=['post'])
    def read(self, request, pk=None):
        obj = self.get_object()
        if not obj.is_read:
            Notification.objects.filter(pk=obj.pk).update(is_read=True)
            obj.is_read = True
        return Response(self.get_serializer(obj).data)

    @action(detail=False, methods=['post'], url_path='read-all')
    def read_all(self, request):
        updated = self.get_queryset().filter(is_read=False).update(is_read=True)
        return Response({'updated': updated})
