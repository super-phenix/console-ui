.DEFAULT_GOAL := help
.PHONY: help install dev mock-server mock-check build lint test

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

install: ## Install npm dependencies
	npm ci

node_modules: package-lock.json
	npm ci
	@touch node_modules

dev: node_modules ## Run the UI against a fake backend (any login works, fake data) on http://localhost:4200
	@node dev/mock-server/index.ts & mock=$$!; \
	./node_modules/.bin/ng serve --configuration mock --no-hmr & ui=$$!; \
	trap 'trap - INT TERM; kill $$mock $$ui 2>/dev/null; wait; exit 130' INT TERM; \
	while kill -0 $$mock 2>/dev/null && kill -0 $$ui 2>/dev/null; do sleep 1; done; \
	trap - INT TERM; \
	if kill -0 $$mock 2>/dev/null; then wait $$ui; rc=$$?; else wait $$mock; rc=$$?; fi; \
	kill $$mock $$ui 2>/dev/null; wait; exit $$rc

mock-server: ## Run only the fake backend (http://localhost:8080)
	node dev/mock-server/index.ts

mock-check: node_modules ## Type-check the mock backend against the app models
	npx tsc -p dev/tsconfig.json

build: node_modules ## Production build
	npm run build

lint: node_modules ## Lint
	npm run lint

test: node_modules ## Unit tests
	npm test
