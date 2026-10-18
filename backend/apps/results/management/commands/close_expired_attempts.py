from django.core.management.base import BaseCommand

from apps.results import services


class Command(BaseCommand):
    help = (
        "Vaqti (grace bilan) o'tgan tugallanmagan test urinishlarini hisoblab yopadi. "
        "Cron'da davriy ishga tushiring (masalan har 5 daqiqada): o'quvchi qaytib kirmasa ham natija hisoblansin."
    )

    def handle(self, *args, **options):
        closed = services.close_expired_attempts()
        self.stdout.write(self.style.SUCCESS(f'Yopilgan urinishlar: {closed}'))
