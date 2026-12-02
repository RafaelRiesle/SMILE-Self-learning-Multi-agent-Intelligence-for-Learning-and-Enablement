ifeq ($(OS),Windows_NT)
    BASH_OSTYPE := $(shell bash -c "echo $$OSTYPE" 2>nul)
    ifeq ($(BASH_OSTYPE),)
        $(error bash nicht gefunden. Git Bash muss im PATH sein.)
    endif
    ifeq ($(findstring linux,$(BASH_OSTYPE)),linux)
        $(error Gefundenes bash ist WSL statt Git Bash. Git\bin im PATH vor C:\Windows\System32 setzen.)
    endif
endif

SHELL := bash
.SHELLFLAGS := -eu -o pipefail -c

# --- Projekt ----------------------------------------------------------------
BACKEND_DIR  := backend
FRONTEND_DIR := frontend
PYTHON_VERSION = $(shell cat $(BACKEND_DIR)/.python-version 2>/dev/null)

UV := uv --directory $(BACKEND_DIR)

# System-Zertifikate für alle uv-Aufrufe (Firmen-Proxy).
# Abschalten mit: make <target> UV_SYSTEM_CERTS=false
UV_SYSTEM_CERTS ?= true
export UV_SYSTEM_CERTS

# --- Docker Compose ---------------------------------------------------------
# docker-compose.yaml          = Basis (prod-nah)
# docker-compose.override.yaml = Dev-Ergänzungen
# Dateinamen bei Bedarf beim Aufruf überschreiben:
#   make docker-up COMPOSE_FILE=compose.yaml
COMPOSE_FILE     ?= docker-compose.yaml
COMPOSE_DEV_FILE ?= docker-compose.override.yaml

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
	@echo "  make docker          = docker-up (Basis bauen und im Hintergrund starten)"
	@echo "  make docker-dev      Mit $(COMPOSE_DEV_FILE) im Vordergrund starten"
	@echo "  make docker-down     Alle Container stoppen und entfernen"
	@echo "  make docker-build    Images bauen                   (s=<service> optional)"
	@echo "  make docker-rebuild  Ohne Cache neu bauen und starten (s=<service> optional)"
	@echo "  make docker-restart  Container neu starten          (s=<service> optional)"
	@echo "  make docker-logs     Logs live verfolgen            (s=<service> optional)"
	@echo "  make docker-ps       Status der Container"
	@echo "  make docker-shell s=<service>  Shell im Container öffnen"
	@echo "  make docker-clean    Container, Volumes und lokale Images löschen (Daten weg!)"

# --- Lokales Setup ----------------------------------------------------------

setup: check-requirements install-python install-dependencies install-frontend install-hooks create-env

check-requirements:
	@echo "Prüfe uv..."
	@command -v uv >/dev/null 2>&1 || { echo >&2 "Fehler: uv ist nicht installiert. Siehe https://docs.astral.sh/uv/getting-started/installation/"; exit 1; }
	@if [ -f $(FRONTEND_DIR)/package.json ]; then \
		echo "Prüfe npm..."; \
		command -v npm >/dev/null 2>&1 || { echo >&2 "Fehler: npm ist nicht installiert."; exit 1; }; \
	fi

install-python:
	@[ -n "$(PYTHON_VERSION)" ] || { echo >&2 "Fehler: $(BACKEND_DIR)/.python-version fehlt oder ist leer."; exit 1; }
	@echo "Installiere Python $(PYTHON_VERSION)..."
	uv python install $(PYTHON_VERSION)

install-dependencies:
	@echo "Installiere Backend-Abhängigkeiten..."
	$(UV) sync

install-frontend:
	@if [ -f $(FRONTEND_DIR)/package.json ]; then \
		echo "Installiere Frontend-Abhängigkeiten..."; \
		cd $(FRONTEND_DIR) && npm install; \
	else \
		echo "Keine $(FRONTEND_DIR)/package.json gefunden, Frontend wird übersprungen."; \
	fi

install-hooks:
	@echo "Richte pre-commit-Hooks ein..."
	$(UV) run pre-commit install

create-env:
	@if [ -f .env ]; then \
		echo ".env existiert bereits."; \
	elif [ -f .env.template ]; then \
		echo "Erstelle .env aus .env.template..."; \
		cp .env.template .env; \
	else \
		echo >&2 "Warnung: .env.template nicht gefunden."; \
	fi

dev-backend: create-env
	$(UV) run uvicorn app.main:app --reload --env-file ../.env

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
	@command -v docker >/dev/null 2>&1 || { echo >&2 "Fehler: docker ist nicht installiert."; exit 1; }
	@docker info >/dev/null 2>&1 || { echo >&2 "Fehler: Docker läuft nicht. Docker Desktop starten?"; exit 1; }
	@[ -f $(COMPOSE_FILE) ] || { echo >&2 "Fehler: $(COMPOSE_FILE) nicht gefunden."; exit 1; }

docker: docker-up

docker-up: check-docker create-env
	$(COMPOSE) up -d --build
	@$(COMPOSE) ps

docker-dev: check-docker create-env
	@[ -f $(COMPOSE_DEV_FILE) ] || { echo >&2 "Fehler: $(COMPOSE_DEV_FILE) nicht gefunden."; exit 1; }
	$(COMPOSE_DEV) up --build

docker-down: check-docker
	$(COMPOSE) down --remove-orphans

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
	@read -r -p "Container, Volumes und lokale Images wirklich löschen? [y/N] " a; [ "$$a" = "y" ] || { echo "Abgebrochen."; exit 1; }
	$(COMPOSE) down -v --remove-orphans --rmi local