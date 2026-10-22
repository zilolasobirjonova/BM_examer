"""Aralashtirish standart YOQILGAN: mavjud testlar uchun ma'lumot migratsiyasi.

Faqat DRAFT testlar va hali birorta urinishi yo'q ACTIVE testlar o'zgaradi (shuffle_* = True).
Urinish ketayotgan/o'tgan testlarga tegilmaydi (savollar tartibi o'quvchilar ko'z oldida o'zgarib ketmasin);
COMPLETED testlarga tegilmaydi. Teskari yo'nalishda hech narsa qilinmaydi.
"""
from django.db import migrations
from django.db.models import Exists, OuterRef, Q


def enable_shuffle(apps, schema_editor):
    Test = apps.get_model('tests_app', 'Test')
    TestAttempt = apps.get_model('results', 'TestAttempt')
    has_attempts = Exists(TestAttempt.objects.filter(test=OuterRef('pk')))
    Test.objects.filter(Q(status='draft') | (Q(status='active') & ~has_attempts)).update(
        shuffle_questions=True, shuffle_choices=True
    )


class Migration(migrations.Migration):

    dependencies = [
        ('tests_app', '0006_kasr_ball_til_aralashtirish'),
        ('results', '0003_sinf_darajasi_va_avto_yakunlash'),
    ]

    operations = [
        migrations.RunPython(enable_shuffle, migrations.RunPython.noop),
    ]
