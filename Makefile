# smile developer commands: set up and check a machine, run the checks, start the local stack.
# Supported: macOS, Linux and WSL 2 on Windows. Native Windows (PowerShell) is not supported.
# Compatible with GNU Make 3.81 (macOS default): no .ONESHELL, no .SHELLFLAGS.

ifeq ($(OS),Windows_NT)
$(error Native Windows is not supported. Open the repo in WSL 2 and run make there)
endif

SHELL := /bin/bash
.DEFAULT_GOAL := help

# Local stack: base file (what Coolify deploys) plus local ports from docker-compose.dev.yaml.
COMPOSE := docker compose -f docker-compose.yaml -f docker-compose.dev.yaml

# Load TLS certificates from the system store in every uv call (corporate proxy).
# Turn off with: make <target> UV_SYSTEM_CERTS=false
UV_SYSTEM_CERTS ?= true
export UV_SYSTEM_CERTS

# Backend tests and alembic use the test database of the local db container. Default: built from
# POSTGRES_PASSWORD in .env. Set SMILE_TEST_DATABASE_URL yourself (e.g. in CI, or if the password
# contains URL characters like @ / : # ?; make doctor warns). Recipes only use $$SMILE_TEST_DATABASE_URL,
# so make never echoes it. scripts/env-value.sh reads .env the way docker compose does.
ENV_DB_PASSWORD := $(shell bash scripts/env-value.sh POSTGRES_PASSWORD 2>/dev/null)
ifeq ($(ENV_DB_PASSWORD),)
ENV_DB_PASSWORD := smile
endif
SMILE_TEST_DATABASE_URL ?= postgresql+asyncpg://smile:$(ENV_DB_PASSWORD)@localhost:5432/smile_test
export SMILE_TEST_DATABASE_URL

# Shared guard for targets that use docker compose: CLI present, daemon running, .env present.
REQUIRE_DOCKER = command -v docker >/dev/null 2>&1 || { echo 'docker not found. Run make doctor for the fix.' >&2; exit 1; }; \
	docker info >/dev/null 2>&1 || { echo 'Docker is not running. Start Docker Desktop, then try again.' >&2; exit 1; }; \
	[ -f .env ] || { echo '.env missing. Run make setup and fill in POSTGRES_PASSWORD and AGENT_TOKEN.' >&2; exit 1; }

.PHONY: help doctor setup test-db check check-hooks check-contracts check-agent check-backend check-frontend up down

help:
	@echo 'smile developer commands (macOS, Linux or WSL 2; native Windows PowerShell is not supported)'
	@echo ''
	@echo '  make doctor          Check tools, Docker and .env; names the fix for anything missing'
	@echo '  make setup           Install dependencies of all services; create .env from .env.template if missing'
	@echo '  make test-db         Start the db container and create the database smile_test (backend tests)'
	@echo '  make check           Run check-hooks, check-contracts, check-agent, check-backend and check-frontend'
	@echo '  make check-hooks     Fixture tests of the hook and CI scripts in scripts/ (no network, no Docker)'
	@echo '  make check-contracts Contract tests in backend/tests/contracts (no DB, no network)'
	@echo '  make check-agent     agent/: ruff check, ruff format --check, ty check, pytest'
	@echo '  make check-backend   backend/: ruff, ty, reset test schema, alembic upgrade head + check, pytest (needs make test-db)'
	@echo '  make check-frontend  frontend/: lint, build, Playwright tests'
	@echo '  make up              Start the whole system -> http://localhost:8080'
	@echo '  make down            Stop it; data stays in volume db-data'
	@echo ''
	@echo 'Backend tests read SMILE_TEST_DATABASE_URL; by default it is built from POSTGRES_PASSWORD in .env.'

doctor:
	@bash scripts/doctor.sh

setup:
	@command -v uv >/dev/null 2>&1 || { echo 'uv not found. Run make doctor for the fix.' >&2; exit 1; }
	@command -v npm >/dev/null 2>&1 || { echo 'npm not found. Run make doctor for the fix.' >&2; exit 1; }
	@echo '== agent: uv sync'
	@cd agent && uv sync
	@echo '== backend: uv sync, pre-commit install'
	@cd backend && uv sync && uv run pre-commit install
	@echo '== frontend: npm ci, Playwright browser'
	@cd frontend && npm ci
	@cd frontend && npx playwright install chromium || { \
		echo 'Playwright browser install failed. On Linux/WSL 2 run once: cd frontend && npx playwright install-deps chromium (uses sudo)' >&2; \
		exit 1; }
	@if [ -f .env ]; then \
		echo '.env exists; left unchanged.'; \
	else \
		cp .env.template .env && echo 'Created .env from .env.template. Fill in the values, then run make doctor.'; \
	fi

test-db:
	@$(REQUIRE_DOCKER)
	@echo '== starting db (127.0.0.1:5432)'
	@$(COMPOSE) up -d --wait db || { echo 'db did not start (see above). Run make doctor.' >&2; exit 1; }
	@if $(COMPOSE) exec -T db psql -U smile -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'smile_test'" | grep -q 1; then \
		echo 'Database smile_test exists.'; \
	else \
		$(COMPOSE) exec -T db createdb -U smile -E UTF8 -T template0 smile_test && echo 'Created database smile_test (UTF8).'; \
	fi

check: check-hooks check-contracts check-agent check-backend check-frontend

check-hooks:
	@# Run every test file, then fail if any failed, so one run shows all broken scripts.
	@rc=0; for t in scripts/tests/test-*.sh; do \
		echo "== hooks: $$t"; \
		bash "$$t" || { echo "script tests failed: $$t (see above)." >&2; rc=1; }; \
	done; exit $$rc

check-contracts:
	@echo '== contracts: backend/tests/contracts (openapi.json up to date, FakeAgent, ID lists; no DB)'
	@cd backend && uv run pytest tests/contracts || { \
		echo 'contract tests failed (see above). openapi.json stale? cd backend && uv run python -m scripts.export_openapi' >&2; exit 1; }

check-agent:
	@echo '== agent: ruff check, ruff format --check, ty check, pytest'
	@cd agent && uv run ruff check . && uv run ruff format --check . && uv run ty check && uv run pytest || { \
		echo 'agent checks failed (see above). Formatting only? cd agent && uv run ruff format .' >&2; exit 1; }

check-backend:
	@echo '== backend: ruff check, ruff format --check, ty check'
	@cd backend && uv run ruff check . && uv run ruff format --check . && uv run ty check || { \
		echo 'backend checks failed (see above). Formatting only? cd backend && uv run ruff format .' >&2; exit 1; }
	@echo '== backend: reset test schema (only *_test on localhost), alembic upgrade head, alembic check'
	@# tests/conftest.py builds tables with create_all, which would collide with migrations on the next run.
	@cd backend && uv run python -m scripts.reset_test_db || { \
		echo 'Test schema not reset (see above). Test database running? make test-db' >&2; exit 1; }
	@cd backend && SMILE_DATABASE_URL="$$SMILE_TEST_DATABASE_URL" uv run alembic upgrade head \
		&& SMILE_DATABASE_URL="$$SMILE_TEST_DATABASE_URL" uv run alembic check || { \
		echo 'alembic failed (see above). A new migration may not match models.py.' >&2; exit 1; }
	@echo '== backend: pytest'
	@cd backend && uv run pytest || { echo 'backend tests failed (see above). Test database running? make test-db' >&2; exit 1; }

check-frontend:
	@echo '== frontend: lint, build, Playwright tests'
	@cd frontend && npm run lint && npm run build && npm run test:e2e || { \
		echo 'frontend checks failed (see above). Dependencies or browser missing? make setup' >&2; exit 1; }

up:
	@$(REQUIRE_DOCKER)
	@$(COMPOSE) up -d --build || { echo 'Stack did not start (see above). Run make doctor.' >&2; exit 1; }
	@echo 'smile runs on http://localhost:8080 (or the WEB_PORT set in .env). Logs: docker compose logs -f <service>'

down:
	@$(REQUIRE_DOCKER)
	@$(COMPOSE) down
	@echo 'Stopped. Data stays in volume db-data (docker compose down -v deletes it).'
