# ===== Stage 1: Build the React 18 + Vite frontend =====
FROM node:20-alpine AS frontend-build

WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ===== Stage 2: Unified FastAPI + React SPA runtime =====
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    PORT=8000 \
    FRONTEND_DIST_DIR=/app/static

WORKDIR /app

# Install Python dependencies first for better Docker layer caching.
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# Copy backend code into /app (main.py at /app/main.py).
COPY backend/ ./

# Copy the built React bundle into /app/static.
COPY --from=frontend-build /app/frontend/dist /app/static

EXPOSE 8000

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT:-8000}"]
