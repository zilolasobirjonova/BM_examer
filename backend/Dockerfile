# BM_examer backend (Django + gunicorn). SINALMAGAN: muallif mashinasida Docker yo'q edi (deploy/README.md ga qarang).
# Build kontekst: backend/  (deploy/docker-compose.yml `build: ../backend` qiladi)
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

# postgresql-client: `manage.py backup_db` (pg_dump) uchun. Versiya serverdan KATTA yoki teng bo'lishi kerak (compose: postgres 16).
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-client \
    && rm -rf /var/lib/apt/lists/*

# Root bo'lmagan foydalanuvchi; media/static/backups papkalari uning nomida (named volume shu egalikni meros oladi)
RUN useradd --system --uid 10001 --create-home app \
    && mkdir -p /app/media /app/staticfiles /backups \
    && chown -R app:app /app /backups

WORKDIR /app

COPY requirements.txt requirements-prod.txt ./
RUN pip install -r requirements-prod.txt

COPY --chown=app:app . .

USER app
EXPOSE 8000

# --timeout 300: Excel/ommaviy import va og'ir eksportlar uzoq davom etishi mumkin (nginx proxy_read_timeout ham 300).
# migrate/collectstatic har ishga tushganda (idempotent). 3 worker ~ 2-4 yadroli VPS uchun boshlang'ich qiymat.
CMD ["sh", "-c", "python manage.py migrate --noinput && python manage.py collectstatic --noinput && exec gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 3 --timeout 300 --access-logfile - --error-logfile -"]
