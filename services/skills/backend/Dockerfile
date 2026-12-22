FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /srv/skills
COPY requirements.txt requirements-forge.txt ./
RUN pip install -r requirements-forge.txt

COPY . .

RUN useradd --create-home --uid 10001 skills && mkdir -p /srv/skills/var /data && chown -R skills /srv/skills /data
USER skills

EXPOSE 8002
CMD ["sh", "-c", "python manage.py migrate --noinput && gunicorn skills_backend.wsgi:application --bind 0.0.0.0:8002 --workers 2 --threads 4 --timeout 120"]
