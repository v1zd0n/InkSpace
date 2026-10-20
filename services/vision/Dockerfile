# The vision service (A22): FastAPI and OpenCV in a small Python image.
#   docker build -t ssb-vision services/vision
#   docker run --rm -p 127.0.0.1:8000:8000 ssb-vision
# or with the other local services: docker compose --profile vision up -d
# Python 3.14.7 on Debian 13, published at least two weeks before it was chosen.
FROM python:3.15.0-slim-trixie

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# Every version is pinned in requirements.txt, so nothing else may come along.
COPY requirements.txt .
RUN pip install --no-deps -r requirements.txt

COPY vision ./vision

# Not as root.
RUN useradd --system --uid 10001 vision
USER vision

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=4)"]

CMD ["uvicorn", "vision.app:app", "--host", "0.0.0.0", "--port", "8000"]
