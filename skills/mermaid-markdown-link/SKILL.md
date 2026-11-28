---
name: mermaid-markdown-link
description: Use when the user wants to view or review a local Markdown file containing Mermaid diagrams, asks for a Mermaid Markdown viewer link or a mermaid.localhost URL, or when a project rule says to open such files for review. Starts or reuses the local viewer and returns its actual URL. Not for merely writing Mermaid diagrams.
---

# Mermaid Markdown Link

Give the user a working local viewer for a Markdown file with Mermaid blocks, so they never have to run a command themselves. The viewer is the global command `mermaid-md-viewer` (source: https://github.com/Artteiv/mermaid-md-viewer, file `bin/mermaid-md-viewer.js`; installed by that repository's `install.sh`). It is read-only: it renders every ` ```mermaid ` block in the file and never edits it.

## Select the file

- A named file: resolve it to an absolute path; confirm it exists and ends in `.md`, `.markdown` or `.mdx`.
- A file created or edited in the current task: use that file.
- Only the viewer requested: open the editor without a file.
- Ask for a path only when a file-specific link is required and no file can be identified.

## Start or reuse the viewer

1. Check `mermaid-md-viewer` is on `PATH`. If it is not, tell the user to install it with the repository's `install.sh`; do not install it unasked.
2. Run `mermaid-md-viewer /absolute/path/to/file.md --no-open` (or `mermaid-md-viewer --no-open` for no file). Run one command per file, in the background. If no server is listening it starts one and keeps it running; if one is already listening it only registers the file and exits. Do not kill a server you did not start.
3. Take the URL the command prints. The default port is 5180 but may differ if occupied; never guess it. File URLs look like `http://mermaid.localhost:<port>/edit?file=<encoded absolute path>`.
4. Confirm the server responds before sharing: `curl -s http://127.0.0.1:<port>/__markdown-file`.

If a sandbox rejects writing the viewer's `node_modules/.vite-temp` cache with `EPERM`, retry the same launch with filesystem access to the viewer installation. Do not change the viewer's source. If the command is missing, fails, or exits before the URL responds, report the concrete error instead of a guessed URL.

## Open and deliver

- When the user asks to view or review the file, or a project rule says so, open the URL in an available browser yourself. Otherwise just return the link.
- Always include the URL as a clickable link and name the file.
- After the file is edited, the user only needs to reload the page or press Reload; do not start the viewer again.

## Dark background

The user reads diagrams on a dark background. When the task also creates or edits Mermaid content:

- Prefer the viewer's default theme when custom colors are unnecessary; the viewer sets the diagram theme from its own light/dark mode.
- Custom fills (`classDef`, `style`, `rect rgb(...)`) must be dark with light, high-contrast text, arrows and borders. Avoid pale or pastel fills.
- Do not add `%%{init: ...}%%`, `themeCSS` or config frontmatter to set a theme; it breaks the viewer's theme handling.
- Opening an existing file does not authorize restyling it.

Before delivering a created or restyled diagram, check it renders without syntax errors and stays readable in the dark viewer.
