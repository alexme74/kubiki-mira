FROM python:3.12-slim-bookworm
WORKDIR /opt/km
COPY requirements.txt .
RUN pip install --disable-pip-version-check --no-cache-dir -r requirements.txt gunicorn==27.0.1
COPY api.py game.py store.py ./
USER 65534:65534
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
ENTRYPOINT ["python","-m","gunicorn"]
CMD ["--workers=1","--threads=8","--timeout=30","api:wsgi"]
