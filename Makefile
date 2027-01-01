.PHONY: dev test docs web android all build installer run install clean publish custom

all: build

build:
	@chmod +x build.sh scripts/*.sh
	@./build.sh

installer:
	@chmod +x build.sh scripts/*.sh
	@if [ "$$(uname -s)" = "Darwin" ]; then ./scripts/build-macos-dmg.sh; else ./scripts/build-linux-deb.sh; fi

run: build
	@if [ "$$(uname -s)" = "Darwin" ]; then open "dist/Nova Vanguard.app"; else "./dist/NovaVanguard-Linux-x64/NovaVanguard"; fi

install: build
	@if [ "$$(uname -s)" = "Darwin" ]; then rm -rf "/Applications/Nova Vanguard.app" && cp -R "dist/Nova Vanguard.app" "/Applications/Nova Vanguard.app" && echo "Installed to /Applications/Nova Vanguard.app"; else ./scripts/build-linux-deb.sh && echo "Install with: sudo apt install ./dist/nova-vanguard_*_amd64.deb"; fi

publish:
	@chmod +x scripts/publish-github.sh
	@./scripts/publish-github.sh v9.9.0

dev:
	@node tools/dev-server.mjs

test:
	@node tools/smoke-test.mjs
	@node tools/touch-test.mjs

android:
	@node tools/build-android.mjs

docs:
	@node tools/build-docs.mjs

web: docs
	@node tools/build-web.mjs site

custom:
	@if [ "$$(uname -s)" = "Darwin" ]; then open assets/custom; else xdg-open assets/custom; fi

clean:
	@rm -rf dist
	@echo "Cleaned dist/"
