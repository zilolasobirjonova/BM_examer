"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
import re

from django.conf import settings
from django.contrib import admin
from django.http import HttpResponse
from django.urls import include, path, re_path
from django.views.decorators.http import require_safe

from config.media import serve_media


@require_safe
def healthz(request):
    """Platforma health-check (Render healthCheckPath): DB'ga tegmaydi, autentifikatsiya yo'q."""
    return HttpResponse('ok', content_type='text/plain')


urlpatterns = [
    path('healthz', healthz),
    path('admin/', admin.site.urls),
    path('api/', include('apps.accounts.urls')),      # auth/, users/
    path('api/', include('apps.subjects.urls')),      # subjects/
    path('api/', include('apps.tests_app.urls')),     # tests/, questions/
    path('api/', include('apps.question_bank.urls')), # question-banks/
    path('api/', include('apps.results.urls')),       # results/
    path('api/', include('apps.notifications.urls')), # notifications/
    path('api/', include('apps.classes.urls')),       # classes/
]

# /media/: DEBUG=1 da yoki DJANGO_SERVE_MEDIA=1 bo'lganda (nginx/CDN bo'lmasa). Faqat rasmlar (config/media.py).
if settings.SERVE_MEDIA:
    urlpatterns += [
        re_path(
            r'^%s(?P<path>.*)$' % re.escape(settings.MEDIA_URL.lstrip('/')),
            serve_media,
            {'document_root': settings.MEDIA_ROOT},
        ),
    ]
