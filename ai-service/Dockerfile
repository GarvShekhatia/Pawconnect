FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    TORCH_HOME=/app/model_weights \
    HF_HOME=/app/model_weights/hf_cache \
    EMBEDDING_MODEL=dinov2-small \
    EMBEDDING_VERSION=v1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libglib2.0-0 libgl1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY app ./app
RUN mkdir -p /app/model_weights/hf_cache \
    && addgroup --system pawai && adduser --system --ingroup pawai pawai \
    && chown -R pawai:pawai /app

USER pawai

EXPOSE 8001
HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=3 \
  CMD python -c "import os, urllib.request; port = os.environ.get('PORT', '8001'); r = urllib.request.urlopen(f'http://127.0.0.1:{port}/health', timeout=3); exit(0 if r.status == 200 else 1)"

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8001}"]
