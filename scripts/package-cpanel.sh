#!/usr/bin/env bash
#
# Packs the app for cPanel shared hosting as one zip to upload and extract — no npm install there.
#
#   npm run package:cpanel                # release checks (types, tests, build, bundle), then zip
#   npm run package:cpanel -- --use-build # zip the build already made, after the bundle check
#
# The zip holds build/, server.js, app.cjs (the startup file to give cPanel) and a package.json
# with no dependencies at all: it is there only to say the build is an ES module, and so that
# cPanel's "Run NPM Install" button has nothing to fetch if someone presses it.
#
# Not in the zip, on purpose: .env (secrets are set on the server and never shipped) and uploads
# (FILES_DIR on the server is the live copy). See "Deploying on cPanel" in README.md.
set -euo pipefail
cd "$(dirname "$0")/.."

USE_BUILD=0
for arg in "$@"; do
	case "$arg" in
	--use-build) USE_BUILD=1 ;;
	*)
		echo "unknown option: $arg" >&2
		exit 2
		;;
	esac
done

if [ "$USE_BUILD" = 1 ]; then
	npm run verify:build
else
	bash scripts/release-check.sh
fi

OUT="kebena-cpanel.zip"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cp -r build server.js app.cjs "$STAGE/"
node -e '
const p = require("./package.json");
const out = { name: p.name, version: p.version, private: true, type: "module", scripts: { start: "node app.cjs" } };
require("fs").writeFileSync(process.argv[1], JSON.stringify(out, null, "\t") + "\n");
' "$STAGE/package.json"

rm -f "$OUT"
(cd "$STAGE" && zip -qr -9 "$OLDPWD/$OUT" . -x '*.map')

printf '\n\033[1;32m✓ %s\033[0m (%s) — upload it to the application root and extract it there.\n' \
	"$OUT" "$(du -h "$OUT" | cut -f1)"
