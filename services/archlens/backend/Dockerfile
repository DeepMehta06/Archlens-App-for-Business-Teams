FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /srv/archlens
COPY requirements.txt requirements-forge.txt ./
RUN pip install -r requirements-forge.txt

COPY . .

RUN useradd --create-home --uid 10001 archlens && mkdir -p /srv/archlens/data /data && chown -R archlens /srv/archlens /data
USER archlens

EXPOSE 8001
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]
