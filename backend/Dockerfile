# syntax=docker/dockerfile:1
# ---------- Build: Abhängigkeiten exakt nach uv.lock installieren ----------
FROM python:3.13-slim AS build
# uv per pip (alternativ: COPY --from=ghcr.io/astral-sh/uv:0.11.32 /uv /uvx /bin/)
RUN pip install --no-cache-dir uv==0.11.32
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
# Erst nur die Abhängigkeiten -> Docker-Cache bleibt gültig, solange sich uv.lock nicht ändert
COPY pyproject.toml uv.lock .python-version ./
RUN uv sync --frozen --no-dev --no-install-project
COPY . .

# ---------- Laufzeit: schlankes Image, ohne uv, ohne Root ----------
FROM python:3.13-slim
RUN useradd --create-home --uid 10001 smile
WORKDIR /app
COPY --from=build --chown=smile:smile /app /app
ENV PATH="/app/.venv/bin:$PATH" PYTHONUNBUFFERED=1
USER smile
EXPOSE 8000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
