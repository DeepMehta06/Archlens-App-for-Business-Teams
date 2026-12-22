# One image for both ArchLens backends. Each keeps its own virtualenv so their dependencies never clash.
# Build from the services/ directory.
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 ARCHLENS_DATA_DIR=/data DJANGO_SQLITE_PATH=/data/db.sqlite3

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*

COPY archlens/backend/requirements.txt archlens/backend/requirements-forge.txt /tmp/archlens/
COPY skills/backend/requirements.txt skills/backend/requirements-forge.txt /tmp/skills/
RUN python -m venv /opt/archlens && /opt/archlens/bin/pip install -r /tmp/archlens/requirements-forge.txt \
    && python -m venv /opt/skills && /opt/skills/bin/pip install -r /tmp/skills/requirements-forge.txt

COPY archlens/backend /srv/archlens
COPY skills/backend /srv/skills
COPY --chmod=755 start.sh /usr/local/bin/start-archlens

RUN useradd --create-home --uid 10001 archlens && mkdir -p /srv/archlens/data /srv/skills/var /data && chown -R archlens /srv /data
USER archlens

EXPOSE 8001 8002
CMD ["start-archlens"]
