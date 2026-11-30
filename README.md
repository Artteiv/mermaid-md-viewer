# Mermaid Markdown Viewer

A read-only local viewer for the Mermaid diagrams in a Markdown file, plus two agent skills that use it.

> Fork of [mermaid-js/mermaid-live-editor](https://github.com/mermaid-js/mermaid-live-editor) (MIT). The code editor, history, sharing, samples and AI features were removed; `/edit` now opens a Markdown file, lists every ` ```mermaid ` block and renders the one you select. `/view` and `/embed` work as upstream.

## What is in this repository

| Part                           | Path                             | What it does                                                                                                                                                     |
| ------------------------------ | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mermaid-md-viewer` command    | `bin/mermaid-md-viewer.js`       | Serves the prebuilt viewer on `http://mermaid.localhost:5180` and opens a file in it. A second run reuses the running viewer. Uses only Node's standard library. |
| `mermaid-markdown-link` skill  | `skills/mermaid-markdown-link/`  | Lets an agent start the viewer and hand you a working link to a file.                                                                                            |
| `personal-design-review` skill | `skills/personal-design-review/` | Lets an agent explain or review a design as Markdown with Mermaid diagrams, then check them in the viewer. Needs `mermaid-markdown-link`.                        |

## Install (light, recommended)

Needs Node.js 20 or newer. The package is about 3 MB and has no dependencies.

```bash
npm install -g https://github.com/Artteiv/mermaid-md-viewer/releases/download/v1.1.3/mermaid-md-viewer-1.1.3.tgz
mermaid-md-viewer install-skills
```

`install-skills` links each skill into `~/.claude/skills` (Claude Code) and `~/.agents/skills` (Codex and other agents). Set `SKILL_DIRS` to change the targets, separated like `PATH` (`:`, or `;` on Windows). A skill folder that already exists and is not a link is left alone.

To update, install the newer release the same way and run `mermaid-md-viewer install-skills` again. The latest version is on the [releases page](https://github.com/Artteiv/mermaid-md-viewer/releases).

## Install from source

Needs Node.js 24.16 or newer and pnpm (or Corepack: `corepack enable`). Building pulls the full development dependencies (about 900 MB in `node_modules`). Use this to change the viewer or the skills.

```bash
git clone https://github.com/Artteiv/mermaid-md-viewer.git
cd mermaid-md-viewer
./install.sh
```

The script installs dependencies, builds the viewer into `docs/`, links `mermaid-md-viewer` into `~/.local/bin` (set `BIN_DIR` to change it) and runs `install-skills`. The command and the skills are links into the clone, so keep it where it is; after `git pull`, run `./install.sh` again.

## Use

```bash
mermaid-md-viewer docs/design.md      # start (or reuse) the viewer and open the file
mermaid-md-viewer docs/design.md --no-open --port 5180
mermaid-md-viewer check docs/*.md       # parse every diagram; exits 1 and names the broken ones
```

Pick a diagram in the left tree to render it (double-click it to also jump to its heading in **Document**; a single click leaves the document where you are reading); diagrams nest by the `S1`, `S1.2` ids at the start of their headings. Below the tree, **Step** shows the data of the step you click in the diagram (numbers with data are highlighted), **Document** shows the whole file with a button for each diagram, and **Code** shows the Mermaid source and any syntax error. Copy the diagram as an image or download PNG/SVG from the toolbar above it. The **LR | TD** toggle there turns a flowchart, state, class or ER diagram sideways or top-down by changing its direction line in the markdown file itself; it saves files opened by `mermaid-md-viewer` or with **Open file** in Chrome, and refuses if the file changed on disk since it was read. After editing the file, press **Reload**.

Step data is a block right under the diagram, keyed by diagram id and step number:

```text
<details id="S1-2"><summary>S1 › 2 — GET /v1/items</summary>

Request and response examples, limits, errors…
</details>
```

With the skills installed, ask your agent things like "vẽ sơ đồ luồng đăng nhập" / "explain how checkout works with diagrams" and it will write the Markdown and open it in the viewer.

The viewer only listens on `127.0.0.1` and only serves files given as absolute paths ending in `.md`, `.markdown` or `.mdx`.

### Adapting the skills

`personal-design-review` defaults to writing in Vietnamese and assumes diagrams are read on a dark background. Edit its `SKILL.md` to change these defaults. With the light install, the skills live in npm's global folder and are replaced on update, so copy a skill you want to change into your skills folder (replacing the link) instead of editing it in place.

## Uninstall

```bash
rm ~/.claude/skills/mermaid-markdown-link ~/.claude/skills/personal-design-review
rm ~/.agents/skills/mermaid-markdown-link ~/.agents/skills/personal-design-review
npm uninstall -g mermaid-md-viewer        # light install
rm ~/.local/bin/mermaid-md-viewer         # install from source
```

## Development

```bash
pnpm install
pnpm dev         # Vite dev server; open files with the Open file button
pnpm test:unit   # vitest
pnpm test:e2e    # playwright
```

### Releasing the light package

```bash
scripts/pack-light.sh 1.0.1        # builds and writes release/mermaid-md-viewer-1.0.1.tgz
gh release create v1.0.1 release/mermaid-md-viewer-1.0.1.tgz --title v1.0.1
```

Then update the version in the install command above.

## License

MIT, as upstream. See [LICENSE](LICENSE).
