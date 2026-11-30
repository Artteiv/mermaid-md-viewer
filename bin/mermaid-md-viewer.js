#!/usr/bin/env node
// Global command: `mermaid-md-viewer [path/to/file.md] [--port 5180] [--no-open]`.
// Serves the prebuilt viewer (docs/, made by `pnpm build`) with Node's own http
// module, so running it needs no dependencies. The tab's URL carries the file's
// path, so one server shows a different file per tab; running the command again
// while a viewer is up just opens another tab on it.
// `mermaid-md-viewer install-skills` links the agent skills in skills/.
// `mermaid-md-viewer check <file.md>...` checks the syntax of every diagram.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DEFAULT_PORT = 5180;
const USAGE = `Usage: mermaid-md-viewer [path/to/file.md] [--port ${DEFAULT_PORT}] [--no-open]
       mermaid-md-viewer install-skills
       mermaid-md-viewer check <file.md>...`;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_DIR = path.join(ROOT, 'docs');

const fail = (message) => {
  console.error(`${message}\n${USAGE}`);
  process.exit(1);
};

/**
 * Links each folder in skills/ into the agent skill folders. A folder that
 * already exists and is not a link is the user's own copy, so it is left alone.
 */
const installSkills = () => {
  const home = os.homedir();
  // Claude Code reads ~/.claude/skills; Codex and other agents read ~/.agents/skills.
  // SKILL_DIRS is a list like PATH: ':'-separated, ';' on Windows.
  const targets = process.env.SKILL_DIRS?.split(path.delimiter).filter(Boolean) ?? [
    path.join(home, '.claude/skills'),
    path.join(home, '.agents/skills')
  ];
  const skillsDir = path.join(ROOT, 'skills');
  for (const dir of targets) {
    console.log(`==> Linking skills into ${dir}`);
    fs.mkdirSync(dir, { recursive: true });
    for (const name of fs.readdirSync(skillsDir)) {
      const target = path.join(dir, name);
      const existing = fs.lstatSync(target, { throwIfNoEntry: false });
      if (existing && !existing.isSymbolicLink()) {
        console.log(`   skipped ${name}: ${target} already exists and is not a link`);
        continue;
      }
      if (existing) {
        fs.unlinkSync(target);
      }
      // A junction on Windows, which needs no admin rights; a plain symlink elsewhere.
      fs.symlinkSync(path.join(skillsDir, name), target, 'junction');
      console.log(`   linked ${name}`);
    }
  }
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

if (process.argv[2] === 'install-skills') {
  installSkills();
  process.exit(0);
}

if (process.argv[2] === 'check') {
  const files = process.argv.slice(3);
  if (files.length === 0) {
    fail('Name at least one markdown file to check');
  }
  const checker = path.join(APP_DIR, 'cli', 'check.mjs');
  if (!fs.existsSync(checker)) {
    fail(`The checker is not built: run \`pnpm build\` in ${ROOT}`);
  }
  const { run } = await import(pathToFileURL(checker).href);
  const inputs = files.map((file) => {
    const resolved = path.resolve(process.cwd(), file);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      fail(`Markdown file not found: ${resolved}`);
    }
    return { path: file, text: fs.readFileSync(resolved, 'utf8') };
  });
  process.exit(await run(inputs, (line) => console.log(line)));
}

const args = parseArgs(process.argv.slice(2));
if (!Number.isInteger(args.port) || args.port <= 0 || args.port > 65535) {
  fail('Invalid --port value');
}
// Resolve against where the user typed the command.
const file = args.file ? path.resolve(process.cwd(), args.file) : undefined;
if (file && (!fs.existsSync(file) || !fs.statSync(file).isFile())) {
  fail(`Markdown file not found: ${file}`);
}
if (!fs.existsSync(path.join(APP_DIR, 'edit.html'))) {
  fail(`The viewer is not built: run \`pnpm build\` in ${ROOT}`);
}

const MARKDOWN_EXTENSIONS = new Set(['.md', '.markdown', '.mdx']);
const ENDPOINT = '/__markdown-file';
// Lets a second run of the command recognise a viewer that is already listening.
const SERVER_HEADER = 'X-Mermaid-Md-Viewer';
const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml'
};

/**
 * Serves markdown files from disk to the page: `?path=<absolute path>` for the
 * file a tab asks for, or the file named on the command line without it.
 */
const serveMarkdown = (url, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const send = (status, message) => {
    response.statusCode = status;
    response.end(message);
  };
  const target = url.searchParams.get('path') ?? file;
  if (!target) {
    return send(204);
  }
  // The page can name any path, so only ever hand out markdown.
  if (!path.isAbsolute(target) || !MARKDOWN_EXTENSIONS.has(path.extname(target).toLowerCase())) {
    return send(400, 'Only absolute paths to .md, .markdown or .mdx files can be opened');
  }
  fs.readFile(target, 'utf8', (error, text) => {
    if (error) {
      return send(error.code === 'ENOENT' ? 404 : 500, error.message);
    }
    servedPaths.add(target);
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ name: path.basename(target), path: target, text }));
  });
};

// Only files a page has opened through this server can be written back.
const servedPaths = new Set();
const MAX_SAVE_BYTES = 10 * 1024 * 1024;

/**
 * Writes a markdown file the page edited, e.g. a diagram turned from LR to TD.
 * Body: `{ base, text }`, where `base` is the text the page last read; a file
 * changed on disk since then is refused, so edits made elsewhere are never lost.
 */
const saveMarkdown = (request, url, response) => {
  response.setHeader('Cache-Control', 'no-store');
  const send = (status, message) => {
    response.statusCode = status;
    response.end(message);
  };
  // A JSON body makes a cross-site request need a CORS preflight, which this
  // server never grants, so only the viewer's own page can save.
  if (!request.headers['content-type']?.startsWith('application/json')) {
    return send(415, 'Send the file as JSON');
  }
  const target = url.searchParams.get('path');
  if (!target || !servedPaths.has(target)) {
    return send(403, 'Only a file this viewer has opened can be saved');
  }
  const chunks = [];
  let size = 0;
  request.on('data', (chunk) => {
    size += chunk.length;
    if (size > MAX_SAVE_BYTES) {
      send(413, 'File too large');
      request.destroy();
      return;
    }
    chunks.push(chunk);
  });
  request.on('end', () => {
    let body;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return send(400, 'Invalid JSON');
    }
    if (typeof body?.base !== 'string' || typeof body?.text !== 'string') {
      return send(400, 'Expected { base, text }');
    }
    fs.readFile(target, 'utf8', (readError, current) => {
      if (readError) {
        console.error(`Could not read ${target} before saving: ${readError.message}`);
        return send(500, readError.message);
      }
      if (current !== body.base) {
        console.warn(`Not saved, ${target} changed on disk since the page read it`);
        return send(409, 'The file changed on disk. Reload it, then try again.');
      }
      fs.writeFile(target, body.text, 'utf8', (writeError) => {
        if (writeError) {
          console.error(`Could not save ${target}: ${writeError.message}`);
          return send(500, writeError.message);
        }
        console.log(`Saved ${target} (${Buffer.byteLength(body.text)} bytes)`);
        send(204);
      });
    });
  });
};

const isFile = (candidate) => fs.statSync(candidate, { throwIfNoEntry: false })?.isFile();

/** Maps a URL path to a file of the static build, the way adapter-static lays it out. */
const resolveAsset = (pathname) => {
  const resolved = path.join(APP_DIR, path.normalize(pathname));
  if (resolved === APP_DIR || resolved === APP_DIR + path.sep) {
    return path.join(APP_DIR, 'index.html');
  }
  // `path.join` resolves `..`, so this keeps requests inside the build folder.
  if (!resolved.startsWith(APP_DIR + path.sep)) {
    return undefined;
  }
  return [resolved, `${resolved}.html`, path.join(resolved, 'index.html')].find(isFile);
};

const serveAsset = (url, response) => {
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    response.statusCode = 400;
    return response.end();
  }
  let asset = resolveAsset(pathname);
  if (!asset) {
    // SvelteKit's fallback page boots the app, which shows its own error page.
    response.statusCode = 404;
    asset = path.join(APP_DIR, '404.html');
  }
  response.setHeader(
    'Cache-Control',
    pathname.startsWith('/_app/immutable/') ? 'public, max-age=31536000, immutable' : 'no-cache'
  );
  response.setHeader(
    'Content-Type',
    CONTENT_TYPES[path.extname(asset).toLowerCase()] ?? 'application/octet-stream'
  );
  fs.createReadStream(asset)
    .on('error', (error) => {
      console.error(`Could not read ${asset}: ${error.message}`);
      response.destroy(error);
    })
    .pipe(response);
};

let activePort = args.port;

const isAllowedHost = (hostHeader) => {
  if (!hostHeader) {
    return false;
  }
  const host = hostHeader.toLowerCase();
  return (
    host === `mermaid.localhost:${activePort}` ||
    host === `localhost:${activePort}` ||
    host === `127.0.0.1:${activePort}`
  );
};

const server = http.createServer((request, response) => {
  response.setHeader(SERVER_HEADER, '1');
  if (!isAllowedHost(request.headers.host)) {
    response.statusCode = 403;
    return response.end('Forbidden host');
  }
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (url.pathname === ENDPOINT && request.method === 'PUT') {
    return saveMarkdown(request, url, response);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.statusCode = 405;
    return response.end();
  }
  if (url.pathname === ENDPOINT) {
    return serveMarkdown(url, response);
  }
  serveAsset(url, response);
});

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
        ? // Not `cmd /c start`: cmd would expand the `%` escapes in the URL.
          ['rundll32', 'url.dll,FileProtocolHandler', url]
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

const announce = (port, prefix = '') => {
  const url = pageUrl(port);
  console.log(`${prefix}  ➜  ${url}`);
  if (args.open) {
    openInBrowser(url);
  }
};

if (await isViewerRunning(args.port)) {
  announce(args.port, `Viewer already running on port ${args.port}.\n`);
  process.exit(0);
}

// Like Vite did, move to the next port when something else holds the requested one.
const MAX_PORT_TRIES = 10;
const listen = (port, triesLeft) => {
  server.once('error', (error) => {
    if (error.code === 'EADDRINUSE' && triesLeft > 0) {
      console.warn(`Port ${port} is in use, trying ${port + 1}`);
      return listen(port + 1, triesLeft - 1);
    }
    console.error(`Could not start the viewer: ${error.message}`);
    process.exit(1);
  });
  // The IPv4 loopback address rather than 'localhost': Node may resolve that name to
  // IPv6 only, while browsers send `*.localhost` names to 127.0.0.1.
  server.listen(port, '127.0.0.1', () => {
    activePort = port;
    announce(port);
  });
};
listen(args.port, MAX_PORT_TRIES);
