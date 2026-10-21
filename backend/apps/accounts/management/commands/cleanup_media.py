"""manage.py cleanup_media [--dry-run] [--min-age-hours 24]

MEDIA_ROOT dagi yetim fayllar: hech bir FileField/ImageField (avatars/, questions/ ...) havola qilmaydigan fayllar.
Xavfsizlik: symlink'larga kirmaydi va ularni o'chirmaydi; MEDIA_ROOT dan tashqariga chiqmaydi; yaqinda yaratilgan
(--min-age-hours, default 24) fayllarga tegmaydi (yuklash va saqlash orasidagi poyga va tranzaksiya kechikishi uchun).
"""
import os
import time
from pathlib import Path

from django.apps import apps
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import models


def referenced_media_names():
    """Barcha modellardagi FileField/ImageField qiymatlari (MEDIA_ROOT ga nisbatan, '/' bilan)."""
    names = set()
    for model in apps.get_models():
        for field in model._meta.get_fields():
            if isinstance(field, models.FileField) and getattr(field, 'concrete', False):
                qs = model._base_manager.exclude(**{field.name: ''}).exclude(**{f'{field.name}__isnull': True})
                for value in qs.values_list(field.name, flat=True).iterator():
                    if value:
                        names.add(str(value).replace('\\', '/').lstrip('/'))
    return names


def find_orphans(media_root, referenced, min_age_seconds, now=None):
    """[(Path, size)] — yetim va yetarlicha eski fayllar. Symlink'lar va MEDIA_ROOT dan tashqaridagilar o'tkaziladi."""
    root = Path(media_root).resolve()
    now = time.time() if now is None else now
    orphans = []
    if not root.is_dir():
        return orphans
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        # symlink papkalarga kirmaymiz
        dirnames[:] = [d for d in dirnames if not os.path.islink(os.path.join(dirpath, d))]
        for fname in filenames:
            full = Path(dirpath) / fname
            if full.is_symlink():
                continue
            try:
                resolved = full.resolve()
                resolved.relative_to(root)  # ValueError: tashqarida
                st = full.stat()
            except (ValueError, OSError):
                continue
            rel = resolved.relative_to(root).as_posix()
            if rel in referenced:
                continue
            if now - st.st_mtime < min_age_seconds:
                continue
            orphans.append((full, st.st_size))
    return orphans


class Command(BaseCommand):
    help = "MEDIA_ROOT dagi yetim (hech bir model havola qilmaydigan) fayllarni topadi va o'chiradi."

    def add_arguments(self, parser):
        parser.add_argument('--dry-run', action='store_true', help="Faqat ro'yxat/hisobot, hech narsa o'chirilmaydi")
        parser.add_argument(
            '--min-age-hours', type=float, default=24, help='Bundan yosh fayllarga tegilmaydi (default 24)'
        )

    def handle(self, *args, **opts):
        if opts['min_age_hours'] < 0:
            raise CommandError("--min-age-hours manfiy bo'lishi mumkin emas.")
        root = Path(settings.MEDIA_ROOT)
        orphans = find_orphans(root, referenced_media_names(), opts['min_age_hours'] * 3600)
        total = sum(size for _, size in orphans)
        dry = opts['dry_run']
        deleted = freed = 0
        for path, size in orphans:
            rel = path.relative_to(root.resolve()).as_posix()
            self.stdout.write(f"{'[dry-run] ' if dry else ''}{rel} ({size} bayt)")
            if not dry:
                try:
                    path.unlink()
                    deleted += 1
                    freed += size
                except OSError as exc:
                    self.stderr.write(f"O'chirib bo'lmadi: {path}: {exc}")
        if dry:
            msg = f"Dry-run: {len(orphans)} ta yetim fayl, {total} bayt (hech narsa o'chirilmadi)."
            self.stdout.write(self.style.WARNING(msg))
        else:
            self.stdout.write(self.style.SUCCESS(f"O'chirildi: {deleted} ta fayl, {freed} bayt bo'shatildi."))
