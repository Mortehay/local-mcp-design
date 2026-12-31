IMAGE   := dsgn-mcp:latest
PROJECT ?= $(CURDIR)/dsgn-mcp/example
USER_ID := $(shell id -u):$(shell id -g)
NODE    := docker run --rm --user $(USER_ID) -e HOME=/tmp -v "$(CURDIR):/repo" -w /repo/dsgn-vscode node:24-alpine
MODULES := dsgn-vscode/node_modules/.package-lock.json

.DEFAULT_GOAL := help
.PHONY: help build test mcp-build mcp-test mcp-dev mcp-clean print-mcp-config vscode-install vscode-build vscode-test vscode-version vscode-package

help: ## List these commands
	@grep -hE '^[a-z-]+:.*## ' $(MAKEFILE_LIST) | awk -F ':.*## ' '{printf "  %-18s %s\n", $$1, $$2}'

build: mcp-build vscode-build ## Build everything

test: mcp-test vscode-test ## Run all tests

mcp-build: ## Build the server image, dsgn-mcp:latest
	docker build -t $(IMAGE) dsgn-mcp

mcp-test: mcp-build ## Run the server's tests, then try the finished image
	docker build -q -t dsgn-mcp:test --target test dsgn-mcp
	docker run --rm --network none dsgn-mcp:test
	dsgn-mcp/test/image.sh $(IMAGE)

mcp-dev: ## Run the server from source on PROJECT=<folder>; type MCP messages, Ctrl+C stops
	docker build -q -t dsgn-mcp:dev --target dev dsgn-mcp
	docker run -it --rm --network none --user $(USER_ID) \
		-v "$(CURDIR)/dsgn-mcp/src:/app/src:ro" -v "$(abspath $(PROJECT)):/workspace" -w /workspace \
		dsgn-mcp:dev /app/node_modules/.bin/tsx /app/src/server.ts

mcp-clean: ## Remove the server's images
	docker image rm -f $(IMAGE) dsgn-mcp:test dsgn-mcp:dev

vscode-install: ## Install the viewer's packages
	$(NODE) npm ci --ignore-scripts

$(MODULES): dsgn-vscode/package-lock.json
	$(NODE) npm ci --ignore-scripts

vscode-build: $(MODULES) ## Check types and build the viewer
	$(NODE) npm run build

vscode-test: $(MODULES) ## Run the viewer's tests
	$(NODE) npm test

PART ?= patch
vscode-version: ## Raise the viewer's version: PART=patch, minor or major
	$(NODE) npm version $(PART) --no-git-tag-version

vscode-package: vscode-build ## Make dsgn-vscode/dsgn-vscode.vsix, ready to install in VS Code
	$(NODE) npm run package

print-mcp-config: ## Print the .mcp.json for a project that uses dsgn
	@printf '%s\n' \
		'{' \
		'  "mcpServers": {' \
		'    "dsgn": {' \
		'      "command": "docker",' \
		'      "args": [' \
		'        "run", "-i", "--rm", "--network", "none",' \
		'        "--user", "$(USER_ID)",' \
		'        "-v", "$${CLAUDE_PROJECT_DIR:-.}:/workspace",' \
		'        "-w", "/workspace",' \
		'        "$(IMAGE)"' \
		'      ]' \
		'    }' \
		'  }' \
		'}'
