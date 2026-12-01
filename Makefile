ifeq ($(OS),Windows_NT)
    BASH_PATH := $(shell where bash 2>nul)
    ifeq ($(BASH_PATH),)
        $(error bash not found. make sure git bash is on your PATH.)
    endif
    SHELL := bash
    .SHELLFLAGS := -eu -o pipefail -c
endif

BACKEND_DIR  := backend
FRONTEND_DIR := frontend
PYTHON_VERSION := $(shell cat $(BACKEND_DIR)/.python-version)

UV := uv --directory $(BACKEND_DIR)

# --- Docker Compose ---------------------------------------------------------
# Dateinamen bei Bedarf anpassen oder beim Aufruf überschreiben:
#   make docker-up COMPOSE_FILE=compose.yaml
COMPOSE_FILE     ?= docker-compose.yml
COMPOSE_DEV_FILE ?= docker-compose.dev.yml

COMPOSE     := docker compose -f $(COMPOSE_FILE)
COMPOSE_DEV := docker compose -f $(COMPOSE_FILE) -f $(COMPOSE_DEV_FILE)

# Optional einen einzelnen Service ansprechen: make docker-logs s=backend
s ?=

.DEFAULT_GOAL := help

.PHONY: help setup check-requirements install-python install-dependencies install-frontend \
        install-hooks create-env dev-backend dev-frontend test lint format \
        check-docker docker docker-up docker-dev docker-down docker-build docker-rebuild \
        docker-restart docker-logs docker-ps docker-shell docker-clean

help:
	@echo "Lokales Setup / Entwicklung:"
	@echo "  make setup           Python, Abhängigkeiten, Hooks und .env einrichten"
	@echo "  make dev-backend     Backend lokal mit Reload starten"
	@echo "  make dev-frontend    Frontend lokal starten"
	@echo "  make test | lint | format"
	@echo ""
	@echo "Docker:"
	@echo "  make docker          = docker-up (alles bauen und im Hintergrund starten)"
	@echo "  make docker-dev      Mit $(COMPOSE_DEV_FILE) im Vordergrund starten"
	@echo "  make docker-down     Alle Container stoppen und entfernen"
	@echo "  make docker-build    Images bauen"
	@echo "  make docker-rebuild  Ohne Cache neu bauen und starten"
	@echo "  make docker-restart  Container neu starten          (s=<service> optional)"
	@echo "  make docker-logs     Logs live verfolgen            (s=<service> optional)"
	@echo "  make docker-ps       Status der Container"
	@echo "  make docker-shell s=<service>  Shell im Container öffnen"
	@echo "  make docker-clean    Container, Volumes und lokale Images löschen (Daten weg!)"

# --- Lokales Setup ----------------------------------------------------------

setup: check-requirements install-python install-dependencies install-frontend install-hooks create-env

check-requirements:
	@echo "Checking uv installation..."
	@command -v uv >/dev/null 2>&1 || { echo >&2 "Error: uv is not installed. See https://docs.astral.sh/uv/getting-started/installation/"; exit 1; }

install-python:
	@echo "Installing Python version $(PYTHON_VERSION)..."
	uv python --system-certs install $(PYTHON_VERSION)

install-dependencies:
	@echo "Installing backend dependencies..."
	$(UV) sync

install-frontend:
	@if [ -f $(FRONTEND_DIR)/package.json ]; then \
		echo "Installing frontend dependencies..."; \
		cd $(FRONTEND_DIR) && npm install; \
	else \
		echo "No frontend/package.json found, skipping frontend."; \
	fi

install-hooks:
	@echo "Setting up pre-commit hooks..."
	$(UV) run pre-commit install

create-env:
	@if [ -f .env ]; then \
		echo ".env already exists"; \
	elif [ -f .env.template ]; then \
		echo "Creating .env from .env.template..."; \
		cp .env.template .env; \
	else \
		echo "Warning: .env.template not found."; \
	fi

dev-backend:
	$(UV) run uvicorn smile.main:app --reload --env-file ../.env

dev-frontend:
	cd $(FRONTEND_DIR) && npm run dev

test:
	$(UV) run pytest

lint:
	$(UV) run ruff check .

format:
	$(UV) run ruff format .

# --- Docker -----------------------------------------------------------------

check-docker:
	@command -v docker >/dev/null 2>&1 || { echo >&2 "Error: docker is not installed."; exit 1; }
	@docker info >/dev/null 2>&1 || { echo >&2 "Error: Docker läuft nicht. Docker Desktop starten?"; exit 1; }
	@[ -f $(COMPOSE_FILE) ] || { echo >&2 "Error: $(COMPOSE_FILE) nicht gefunden."; exit 1; }

docker: docker-up

docker-up: check-docker create-env
	$(COMPOSE) up -d --build
	@$(COMPOSE) ps

docker-dev: check-docker create-env
	@[ -f $(COMPOSE_DEV_FILE) ] || { echo >&2 "Error: $(COMPOSE_DEV_FILE) nicht gefunden."; exit 1; }
	$(COMPOSE_DEV) up --build

docker-down: check-docker
	$(COMPOSE) down

docker-build: check-docker
	$(COMPOSE) build $(s)

docker-rebuild: check-docker
	$(COMPOSE) build --no-cache $(s)
	$(COMPOSE) up -d $(s)

docker-restart: check-docker
	$(COMPOSE) restart $(s)

docker-logs: check-docker
	$(COMPOSE) logs -f --tail=100 $(s)

docker-ps: check-docker
	$(COMPOSE) ps

docker-shell: check-docker
	@[ -n "$(s)" ] || { echo >&2 "Bitte Service angeben: make docker-shell s=backend"; exit 1; }
	$(COMPOSE) exec $(s) sh -c 'command -v bash >/dev/null && exec bash || exec sh'

docker-clean: check-docker
	$(COMPOSE) down -v --remove-orphans --rmi local