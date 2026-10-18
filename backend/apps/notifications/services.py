"""Bildirishnoma yaratish xizmati.

Chegara (MAX_PER_USER=200): har yaratishdan keyin FAQAT ta'sirlangan foydalanuvchilar uchun tekshiriladi:
avval (user_id bo'yicha indeksli) COUNT, faqat 200 dan oshgandagina eng eski ortiqchalar o'chiriladi.
Butun jadval skanerlanmaydi.
"""
import logging

from django.db import transaction
from django.db.models import Count

from .models import MAX_PER_USER, Notification, validate_internal_link

logger = logging.getLogger(__name__)


def _prune(user_ids):
    over = (
        Notification.objects.filter(user_id__in=user_ids)
        .order_by().values('user_id').annotate(n=Count('id')).filter(n__gt=MAX_PER_USER)
    )
    for row in list(over):
        # eng yangi 200 tasi saqlanadi, undan keyingilar (eng eskilari) o'chadi
        keep = list(Notification.objects.filter(user_id=row['user_id']).values_list('id', flat=True)[:MAX_PER_USER])
        Notification.objects.filter(user_id=row['user_id']).exclude(id__in=keep).delete()


def notify_many(users_or_pairs, kind=None, title='', body='', link=''):
    """users_or_pairs: foydalanuvchilar (yoki user_id lar) — hammasiga bir xil matn;
    yoki (user, {'kind', 'title', 'body', 'link'}) juftliklari — har biriga alohida matn.
    Bitta tranzaksiya, bulk_create. Yaratilgan obyektlar ro'yxati qaytadi."""
    items = []
    for entry in users_or_pairs:
        base = {'kind': kind, 'title': title, 'body': body, 'link': link}
        if isinstance(entry, tuple):
            user, fields = entry
            base.update(fields)
        else:
            user = entry
        items.append((getattr(user, 'pk', user), base))
    if not items:
        return []
    for _, f in items:
        validate_internal_link(f['link'])
    with transaction.atomic():
        created = Notification.objects.bulk_create([
            Notification(
                user_id=uid, kind=f['kind'], title=f['title'][:200], body=(f['body'] or '')[:500], link=f['link'],
            )
            for uid, f in items
        ])
        _prune({uid for uid, _ in items})
    return created


def notify(user, kind, title, body='', link=''):
    return notify_many([user], kind, title, body, link)[0]


def safe_notify_many(*args, **kwargs):
    """Asosiy amalni yiqitmaydigan o'ram: xatoda log yoziladi (savepoint ichida — tashqi tranzaksiya buzilmaydi)."""
    try:
        with transaction.atomic():
            return notify_many(*args, **kwargs)
    except Exception:
        logger.exception("Bildirishnoma yaratib bo'lmadi")
        return []


def safe_notify(user, kind, title, body='', link=''):
    result = safe_notify_many([user], kind, title, body, link)
    return result[0] if result else None
