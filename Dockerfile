# Multi-stage production Dockerfile for hosting Six Sigma as a zero-install Web App
# (Access via Microsoft Edge / Chrome on locked-down company PCs with no local .exe or Python)

FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

COPY requirements.txt pyproject.toml ./
RUN pip install --upgrade pip setuptools && pip install -r requirements.txt

COPY stat_engine/ ./stat_engine/
COPY backend/ ./backend/
COPY assets/ ./assets/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist
RUN pip install --no-deps --no-build-isolation .

EXPOSE 8000
CMD ["sh", "-c", "uvicorn backend.api:app --host 0.0.0.0 --port ${PORT:-8000}"]
