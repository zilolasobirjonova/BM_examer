"""To'liq ekran har doim majburiy: default True va BARCHA mavjud testlar (draft/active/completed) True qilinadi.

Teskari yo'nalishda ma'lumot tiklanmaydi (avvalgi qiymatlar saqlanmagan).
"""
from django.db import migrations, models


def force_fullscreen(apps, schema_editor):
    apps.get_model('tests_app', 'Test').objects.filter(require_fullscreen=False).update(require_fullscreen=True)


class Migration(migrations.Migration):

    dependencies = [
        ('tests_app', '0007_aralashtirish_standart_data'),
    ]

    operations = [
        migrations.AlterField(
            model_name='test',
            name='require_fullscreen',
            field=models.BooleanField(default=True),
        ),
        migrations.RunPython(force_fullscreen, migrations.RunPython.noop),
    ]
