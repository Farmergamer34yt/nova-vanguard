.PHONY: all build run install linux clean publish custom

all: build

build:
	@chmod +x build.sh scripts/*.sh
	@./build.sh

run: build
	@if [ "$$(uname -s)" = "Darwin" ]; then open "dist/Nova Vanguard.app"; else "./dist/NovaVanguard-Linux-x64/NovaVanguard"; fi

install: build
	@if [ "$$(uname -s)" = "Darwin" ]; then rm -rf "/Applications/Nova Vanguard.app" && cp -R "dist/Nova Vanguard.app" "/Applications/Nova Vanguard.app" && echo "Installed to /Applications/Nova Vanguard.app"; else echo "Linux binary ready in dist/NovaVanguard-Linux-x64/"; fi

publish:
	@chmod +x scripts/publish-github.sh
	@./scripts/publish-github.sh

custom:
	@if [ "$$(uname -s)" = "Darwin" ]; then open assets/custom; else xdg-open assets/custom; fi

clean:
	@rm -rf dist
	@echo "Cleaned dist/"
