from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand

from apps.classes import services

User = get_user_model()


class Command(BaseCommand):
    help = "Mavjud o'quvchilarni grade_level bo'yicha avto sinf guruhiga ('{N}-sinf') qo'shadi (idempotent)."

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help="Hech narsa yozmaydi, faqat hisoblaydi.")

    def handle(self, *args, **opts):
        students = User.objects.filter(role=User.Role.STUDENT, grade_level__isnull=False, is_superuser=False)
        total = students.count()
        if opts['dry_run']:
            self.stdout.write(f"[dry-run] grade_level qo'yilgan o'quvchilar: {total}")
            return
        created = services.sync_students_grade_classes(students.iterator())
        self.stdout.write(self.style.SUCCESS(f"O'quvchilar: {total}, yangi a'zoliklar: {created}"))
