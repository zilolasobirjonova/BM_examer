"""Prodda /media/ ni Django o'zi beradigan CHEKLANGAN view (nginx/CDN bo'lmagan joy, masalan Render uchun).

Nima uchun django.views.static.serve to'g'ridan-to'g'ri emas: u istalgan fayl turini beradi
(masalan yuklangan .html/.svg -> XSS). Bu yerda faqat rasm kengaytmalari (yuklashda Pillow
tekshiradi), GET/HEAD, papka ro'yxati yo'q, `nosniff` va keshlash sarlavhasi bor.
Yo'l o'tishidan (../) django serve himoya qiladi.
"""
import posixpath

from django.http import Http404
from django.views.decorators.http import require_safe
from django.views.static import serve

ALLOWED_EXTENSIONS = frozenset({'.png', '.jpg', '.jpeg', '.gif', '.webp'})


@require_safe
def serve_media(request, path, document_root=None):
    if posixpath.splitext(path)[1].lower() not in ALLOWED_EXTENSIONS:
        raise Http404('Fayl topilmadi')
    response = serve(request, path, document_root=document_root, show_indexes=False)
    response['X-Content-Type-Options'] = 'nosniff'
    response['Cache-Control'] = 'public, max-age=86400'
    return response
