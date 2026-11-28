#!/usr/bin/env node
// Global command: `mermaid-md-viewer [path/to/file.md] [--port 5180] [--no-open]`.
// Starts the viewer's dev server from wherever the command is typed and opens
// the file in a browser tab. The tab's URL carries the file's path, so one
// server shows a different file per tab; running the command again while a
// viewer is up just opens another tab on it.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const DEFAULT_PORT = 5180;
const USAGE = `Usage: mermaid-md-viewer [path/to/file.md] [--port ${DEFAULT_PORT}] [--no-open]`;

const fail = (message) => {
  console.error(`${message}\n${USAGE}`);
  process.exit(1);
};

const parseArgs = (argv) => {
  const args = { file: undefined, open: true, port: DEFAULT_PORT };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--port') {
      args.port = Number(argv[++i]);
    } else if (arg === '--no-open') {
      args.open = false;
    } else if (arg === '-h' || arg === '--help') {
      console.log(USAGE);
      process.exit(0);
    } else if (arg.startsWith('-')) {
      fail(`Unknown option ${arg}`);
    } else {
      args.file = arg;
    }
  }
  return args;
};

const args = parseArgs(process.argv.slice(2));
if (!Number.isInteger(args.port) || args.port <= 0) {
  fail('Invalid --port value');
}
// Resolve against where the user typed the command, before changing directory.
const file = args.file ? path.resolve(process.cwd(), args.file) : undefined;
if (file && (!fs.existsSync(file) || !fs.statSync(file).isFile())) {
  fail(`Markdown file not found: ${file}`);
}

const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown', '.mdx']);
const ENDPOINT = '/__markdown-file';
// Lets a second run of the command recognise a viewer that is already listening.
const SERVER_HEADER = 'X-Mermaid-Md-Viewer';

/**
 * Serves markdown files from disk to the page: `?path=<absolute path>` for the
 * file a tab asks for, or the file named on the command line without it.
 */
const markdownFilePlugin = {
  configureServer(server) {
    server.middlewares.use(ENDPOINT, (request, response) => {
      response.setHeader(SERVER_HEADER, '1');
      response.setHeader('Cache-Control', 'no-store');
      const send = (status, message) => {
        response.statusCode = status;
        response.end(message);
      };
      const requested = new URL(request.url ?? '', 'http://localhost').searchParams.get('path');
      const target = requested ?? file;
      if (!target) {
        return send(204);
      }
      // The page can name any path, so only ever hand out markdown.
      if (
        !path.isAbsolute(target) ||
        !MARKDOWN_EXTENSIONS.has(path.extname(target).toLowerCase())
      ) {
        return send(400, 'Only absolute paths to .md, .markdown or .mdx files can be opened');
      }
      fs.readFile(target, 'utf8', (error, text) => {
        if (error) {
          return send(error.code === 'ENOENT' ? 404 : 500, error.message);
        }
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify({ name: path.basename(target), path: target, text }));
      });
    });
  },
  name: 'markdown-file'
};

const pageUrl = (port) => {
  const url = new URL(`http://mermaid.localhost:${port}/edit`);
  if (file) {
    url.searchParams.set('file', file);
  }
  return url.href;
};

const openInBrowser = (url) => {
  const [command, ...commandArgs] =
    process.platform === 'darwin'
      ? ['open', url]
      : process.platform === 'win32'
        ? ['cmd', '/c', 'start', '', url]
        : ['xdg-open', url];
  spawn(command, commandArgs, { detached: true, stdio: 'ignore' }).unref();
};

// A viewer already on this port can show any file, so point a tab at it
// instead of starting a second server.
const isViewerRunning = async (port) => {
  try {
    const response = await fetch(`http://127.0.0.1:${port}${ENDPOINT}`, {
      signal: AbortSignal.timeout(1000)
    });
    return response.headers.has(SERVER_HEADER);
  } catch {
    return false;
  }
};

if (await isViewerRunning(args.port)) {
  const url = pageUrl(args.port);
  console.log(`Viewer already running on port ${args.port}.\n  ➜  ${url}`);
  if (args.open) {
    openInBrowser(url);
  }
  process.exit(0);
}

// The project's vite config and its plugins use paths relative to the project root.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

const { build, createServer } = await import('vite');

// The app ships /embed.js, which is a build product (see vite.embed.config.js).
if (!fs.existsSync(path.join(root, 'static/embed.js'))) {
  await build({ configFile: path.join(root, 'vite.embed.config.js'), logLevel: 'warn' });
}

const server = await createServer({
  configFile: path.join(root, 'vite.config.js'),
  plugins: [markdownFilePlugin],
  root,
  // Only this machine needs to reach it; the project default listens on the network.
  // The IPv4 loopback address rather than 'localhost': Node may resolve that name to
  // IPv6 only, while browsers send `*.localhost` names to 127.0.0.1.
  server: { host: '127.0.0.1', port: args.port }
});
await server.listen();
// Vite moves to the next free port when the requested one is taken by something else.
const url = pageUrl(server.config.server.port);
console.log(`  ➜  ${url}`);
if (args.open) {
  openInBrowser(url);
}
