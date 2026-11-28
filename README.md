# Mermaid Markdown Viewer

A read-only local viewer for the Mermaid diagrams in a Markdown file, plus two agent skills that use it.

> Fork of [mermaid-js/mermaid-live-editor](https://github.com/mermaid-js/mermaid-live-editor) (MIT). The code editor, history, sharing, samples and AI features were removed; `/edit` now opens a Markdown file, lists every ` ```mermaid ` block and renders the one you select. `/view` and `/embed` work as upstream.

## What is in this repository

| Part                           | Path                             | What it does                                                                                                                              |
| ------------------------------ | -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `mermaid-md-viewer` command    | `bin/mermaid-md-viewer.js`       | Starts the viewer on `http://mermaid.localhost:5180` and opens a file in it. A second run reuses the running viewer.                      |
| `mermaid-markdown-link` skill  | `skills/mermaid-markdown-link/`  | Lets an agent start the viewer and hand you a working link to a file.                                                                     |
| `personal-design-review` skill | `skills/personal-design-review/` | Lets an agent explain or review a design as Markdown with Mermaid diagrams, then check them in the viewer. Needs `mermaid-markdown-link`. |

## Requirements

- Node.js **24.16 or newer**
- pnpm (or Corepack, which ships with Node: `corepack enable`)
- macOS or Linux (the install script is Bash)

The viewer runs Vite's dev server from this checkout, so installing pulls the full development dependencies (about 900 MB in `node_modules`).

## Install

```bash
git clone https://github.com/Artteiv/mermaid-md-viewer.git
cd mermaid-md-viewer
./install.sh
```

The script:

1. checks the Node.js version and installs dependencies with `pnpm install --frozen-lockfile`;
2. links `mermaid-md-viewer` into `~/.local/bin` (set `BIN_DIR` to change it);
3. links each skill in `skills/` into `~/.claude/skills` (Claude Code) and `~/.agents/skills` (Codex and other agents). Set `SKILL_DIRS` to a space-separated list to change the targets. A skill folder that already exists and is not a link is left alone.

Keep the clone where it is: the command and the skills are links into it. To update, run `git pull` and `./install.sh` again.

## Use

```bash
mermaid-md-viewer docs/design.md      # start (or reuse) the viewer and open the file
mermaid-md-viewer docs/design.md --no-open --port 5180
```

Pick a block in the left panel to render it. After editing the file, press **Reload**. A block with a syntax error shows the parser error under its code.

With the skills installed, ask your agent things like "vẽ sơ đồ luồng đăng nhập" / "explain how checkout works with diagrams" and it will write the Markdown and open it in the viewer.

The viewer only listens on `127.0.0.1` and only serves files given as absolute paths ending in `.md`, `.markdown` or `.mdx`.

### Adapting the skills

`personal-design-review` defaults to writing in Vietnamese and assumes diagrams are read on a dark background. Edit `skills/personal-design-review/SKILL.md` to change these defaults.

## Uninstall

```bash
rm ~/.local/bin/mermaid-md-viewer
rm ~/.claude/skills/mermaid-markdown-link ~/.claude/skills/personal-design-review
rm ~/.agents/skills/mermaid-markdown-link ~/.agents/skills/personal-design-review
```

## Development

```bash
pnpm install
pnpm test:unit   # vitest
pnpm test:e2e    # playwright
```

## License

MIT, as upstream. See [LICENSE](LICENSE).
