#!/usr/bin/env bash
# Installs the viewer from this checkout: builds it, links the `mermaid-md-viewer`
# command and the agent skills in skills/. For the light install without a
# build, see "Install" in README.md.
# Usage: ./install.sh   (env: BIN_DIR, SKILL_DIRS to override the defaults)
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_DIR="${BIN_DIR:-$HOME/.local/bin}"

fail() { echo "error: $*" >&2; exit 1; }

command -v node >/dev/null || fail "Node.js >= 24.16 is required (https://nodejs.org)."
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>24||(a===24&&b>=16)?0:1)' \
  || fail "Node.js >= 24.16 is required to build, found $(node -v)."

if command -v pnpm >/dev/null; then
  PNPM=(pnpm)
elif command -v corepack >/dev/null; then
  PNPM=(corepack pnpm)
else
  fail "pnpm is required: run 'corepack enable' or see https://pnpm.io/installation."
fi

echo "==> Installing dependencies and building in $REPO_DIR"
(cd "$REPO_DIR" && "${PNPM[@]}" install --frozen-lockfile && "${PNPM[@]}" build)

echo "==> Linking mermaid-md-viewer into $BIN_DIR"
mkdir -p "$BIN_DIR"
chmod +x "$REPO_DIR/bin/mermaid-md-viewer.js"
ln -sf "$REPO_DIR/bin/mermaid-md-viewer.js" "$BIN_DIR/mermaid-md-viewer"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "   note: $BIN_DIR is not on PATH; add it in your shell profile." ;;
esac

node "$REPO_DIR/bin/mermaid-md-viewer.js" install-skills

echo "Done. Try: mermaid-md-viewer path/to/file.md"
