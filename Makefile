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

.PHONY: setup check-requirements install-python install-dependencies install-frontend \
        install-hooks create-env dev-backend dev-frontend test lint format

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