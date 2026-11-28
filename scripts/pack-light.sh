#!/usr/bin/env bash
# Builds the light package: the prebuilt viewer, the command and the skills,
# with no dependencies. Usage: scripts/pack-light.sh <version>   (env: OUT_DIR)
set -euo pipefail

VERSION="${1:?usage: scripts/pack-light.sh <version>}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${OUT_DIR:-$REPO_DIR/release}"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

echo "==> Building the viewer"
(cd "$REPO_DIR" && pnpm build)

echo "==> Staging package $VERSION"
mkdir "$STAGE/bin"
cp "$REPO_DIR/bin/mermaid-md-viewer.js" "$STAGE/bin/"
cp -R "$REPO_DIR/docs" "$REPO_DIR/skills" "$REPO_DIR/LICENSE" "$REPO_DIR/README.md" "$STAGE/"
VERSION="$VERSION" node -e '
  const pkg = {
    name: "mermaid-md-viewer",
    version: process.env.VERSION,
    description: "Read-only local viewer for Mermaid diagrams in Markdown files",
    license: "MIT",
    type: "module",
    bin: { "mermaid-md-viewer": "bin/mermaid-md-viewer.js" },
    files: ["bin", "docs", "skills"],
    engines: { node: ">=20" },
    repository: "github:Artteiv/mermaid-md-viewer"
  };
  require("node:fs").writeFileSync(process.argv[1] + "/package.json", JSON.stringify(pkg, null, 2) + "\n");
' "$STAGE"

mkdir -p "$OUT_DIR"
(cd "$STAGE" && npm pack --silent --pack-destination "$OUT_DIR")
echo "==> Wrote $OUT_DIR/mermaid-md-viewer-$VERSION.tgz"
