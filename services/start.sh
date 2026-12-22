#!/bin/bash
# Runs both services. If either one exits, the container exits so Docker restarts them together.
set -e
cd /srv/skills
[ -n "$SKILLS_LLM_PROVIDER" ] && skills_llm=(env LLM_PROVIDER="$SKILLS_LLM_PROVIDER") || skills_llm=()
"${skills_llm[@]}" /opt/skills/bin/python manage.py migrate --noinput
"${skills_llm[@]}" /opt/skills/bin/gunicorn skills_backend.wsgi:application --bind 0.0.0.0:8002 --workers 2 --threads 4 --timeout 120 &
cd /srv/archlens
/opt/archlens/bin/uvicorn app.main:app --host 0.0.0.0 --port 8001 &
trap "kill $(jobs -p) 2>/dev/null" TERM INT
wait -n
exit 1
