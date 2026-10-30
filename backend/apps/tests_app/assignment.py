"""Testni sinflarga tayinlash: yagona validatsiya va qo'llash (serializer va /assign/ endpointi ishlatadi)."""
from django.db import transaction
from rest_framework import serializers

from apps.classes.models import SchoolClass
from apps.classes.services import notify_test_assigned

from .models import Test

MAX_CLASSES = 50
NOT_FOUND = 'Sinf topilmadi.'  # mavjud bo'lmagan sinf (egalik cheklovi yo'q: har qanday mavjud sinf tayinlanadi)


def resolve_assignment(current_access, current_class_ids, access=None, class_ids=None):
    """Yangi (access, [SchoolClass]) ni hisoblaydi va tekshiradi; xatoda ValidationError({'assigned_classes'|'access'}).

    - access berilmasa joriy qiymat saqlanadi; class_ids berilmasa joriy sinflar saqlanadi.
    - access='code': sinflar BO'SH bo'lishi kerak; yuborilsa 400. Faqat access o'zgartirilsa eski tayinlashlar
      avtomatik uziladi.
    - access='classes': kamida 1 ta sinf shart; har qanday MAVJUD sinf (o'qituvchi sinfni faqat tayinlaydi,
      a'zolarini o'zgartira olmaydi).
    """
    new_access = access if access is not None else current_access
    if new_access not in Test.Access.values:
        raise serializers.ValidationError({'access': "access 'code' yoki 'classes' bo'lishi kerak."})
    if new_access == Test.Access.CODE:
        if class_ids:
            raise serializers.ValidationError(
                {'assigned_classes': "Kod bilan ochiq testga sinf biriktirib bo'lmaydi (access='classes' tanlang)."}
            )
        return new_access, []
    ids = list(dict.fromkeys(class_ids if class_ids is not None else current_class_ids))
    if not ids:
        raise serializers.ValidationError(
            {'assigned_classes': "Sinflarga ochiq testda kamida bitta sinf tanlanishi shart."}
        )
    classes = list(SchoolClass.objects.filter(pk__in=ids))
    if len(classes) != len(ids):
        raise serializers.ValidationError({'assigned_classes': NOT_FOUND})
    return new_access, sorted(classes, key=lambda c: ids.index(c.pk))


def sync_classes(test, classes):
    """test.assigned_classes ni `classes` ga tenglaydi. Qaytaradi: YANGI qo'shilgan sinflar ro'yxati."""
    old = set(test.assigned_classes.values_list('pk', flat=True))
    test.assigned_classes.set(classes)
    return [c for c in classes if c.pk not in old]


def notify_if_active(test, added_classes):
    if test.status == Test.Status.ACTIVE and added_classes:
        notify_test_assigned(test, added_classes)


@transaction.atomic
def assign(test, access, class_ids):
    """POST /tests/{id}/assign/ — completed testda chaqirilmaydi (view tekshiradi)."""
    current = list(test.assigned_classes.values_list('pk', flat=True))
    new_access, classes = resolve_assignment(test.access, current, access, class_ids)
    test.access = new_access
    test.save(update_fields=['access', 'updated_at'])
    added = sync_classes(test, classes)
    notify_if_active(test, added)
    return test
