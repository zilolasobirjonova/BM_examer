from django.contrib.auth import get_user_model
from django.db.models.signals import post_save
from django.dispatch import receiver

User = get_user_model()


@receiver(post_save, sender=User, dispatch_uid='classes_sync_grade_class')
def sync_grade_class(sender, instance, created, raw=False, update_fields=None, **kwargs):
    """O'quvchi yaratilganda yoki grade_level/role o'zgarganda avto sinf guruhini sinxronlaydi.
    `last_login` kabi tor update_fields saqlashlarida qo'shimcha so'rov yo'q."""
    if raw:  # loaddata
        return
    if not created and update_fields is not None and not {'grade_level', 'role'} & set(update_fields):
        return
    from . import services

    services.sync_student_grade_class(instance)
