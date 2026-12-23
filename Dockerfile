FROM python:3.12-slim AS api
ENV UPLOAD_FOLDER=/tmp/uploads PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv/backend
COPY backend/model_bundle/ model_bundle/
COPY backend/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt && pip check
COPY backend/app/ app/
COPY backend/alembic.ini .
COPY backend/alembic/ alembic/
USER 10001:10001
EXPOSE 8000
CMD ["python","-m","uvicorn","app.main:app","--host","0.0.0.0","--port","8000","--no-access-log"]

FROM api AS checks
USER root
COPY backend/requirements-test.txt .
RUN pip install --no-cache-dir -r requirements-test.txt && pip check
COPY backend/tests/ tests/
COPY backend/scripts/ scripts/
COPY inference/ /srv/inference/
COPY ci/models.py /srv/ci/models.py
USER 10001:10001
CMD ["python","-m","unittest","discover","-s","tests"]

FROM api AS runtime
