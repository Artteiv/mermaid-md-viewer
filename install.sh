#!/usr/bin/env bash
# Installs the `mermaid-md-viewer` command and links the agent skills in skills/.
# Usage: ./install.sh   (env: BIN_DIR, SKILL_DIRS to override the defaults below)
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BIN_DIR="${BIN_DIR:-$HOME/.local/bin}"
# Claude Code reads ~/.claude/skills; Codex and other agents read ~/.agents/skills.
SKILL_DIRS="${SKILL_DIRS:-$HOME/.claude/skills $HOME/.agents/skills}"

fail() { echo "error: $*" >&2; exit 1; }

command -v node >/dev/null || fail "Node.js >= 24.16 is required (https://nodejs.org)."
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>24||(a===24&&b>=16)?0:1)' \
  || fail "Node.js >= 24.16 is required, found $(node -v)."

if command -v pnpm >/dev/null; then
  PNPM=(pnpm)
elif command -v corepack >/dev/null; then
  PNPM=(corepack pnpm)
else
  fail "pnpm is required: run 'corepack enable' or see https://pnpm.io/installation."
fi

echo "==> Installing dependencies in $REPO_DIR"
(cd "$REPO_DIR" && "${PNPM[@]}" install --frozen-lockfile)

echo "==> Linking mermaid-md-viewer into $BIN_DIR"
mkdir -p "$BIN_DIR"
chmod +x "$REPO_DIR/bin/mermaid-md-viewer.js"
ln -sf "$REPO_DIR/bin/mermaid-md-viewer.js" "$BIN_DIR/mermaid-md-viewer"
case ":$PATH:" in
  *":$BIN_DIR:"*) ;;
  *) echo "   note: $BIN_DIR is not on PATH; add it in your shell profile." ;;
esac

for dir in $SKILL_DIRS; do
  echo "==> Linking skills into $dir"
  mkdir -p "$dir"
  for skill in "$REPO_DIR"/skills/*/; do
    name="$(basename "$skill")"
    target="$dir/$name"
    # Never replace a real folder: it may be the user's own copy of the skill.
    if [ -e "$target" ] && [ ! -L "$target" ]; then
      echo "   skipped $name: $target already exists and is not a link"
      continue
    fi
    ln -sfn "${skill%/}" "$target"
    echo "   linked $name"
  done
done

echo "Done. Try: mermaid-md-viewer path/to/file.md"
