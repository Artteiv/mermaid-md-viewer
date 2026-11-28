import { extractMermaidBlocks, type MermaidBlock } from './markdownBlocks';
import { updateCode } from './state.svelte';

// Minimal typings for the File System Access API (Chromium only). A handle
// lets "Reload" read the file again after it was edited outside the browser.
interface FileHandle {
  getFile: () => Promise<File>;
}
type OpenFilePicker = (options: {
  types: { accept: Record<string, string[]>; description: string }[];
}) => Promise<FileHandle[]>;

export const MARKDOWN_EXTENSIONS = ['.md', '.markdown', '.mdx'];

let name = $state<string>();
let blocks = $state.raw<MermaidBlock[]>([]);
let selectedIndex = $state(0);
// `servedPath` is a file read from disk by the `mermaid-md-viewer` server.
let source: { file: File; handle?: FileHandle } | { servedPath: string } | undefined;

export const markdownFile = {
  get blocks(): MermaidBlock[] {
    return blocks;
  },
  get name(): string | undefined {
    return name;
  },
  get selectedBlock(): MermaidBlock | undefined {
    return blocks[selectedIndex];
  },
  get selectedIndex(): number {
    return selectedIndex;
  }
};

export const selectBlock = (index: number): void => {
  selectedIndex = index;
  updateCode(blocks[index]?.code ?? '', { resetPanZoom: true, updateDiagram: true });
};

const show = (fileName: string, text: string, keepSelection: boolean) => {
  name = fileName;
  blocks = extractMermaidBlocks(text);
  selectBlock(keepSelection && selectedIndex < blocks.length ? selectedIndex : 0);
};

const load = async (file: File, handle: FileHandle | undefined, keepSelection: boolean) => {
  const text = await file.text();
  source = { file, handle };
  setFileParam(undefined);
  show(file.name, text, keepSelection);
};

const SERVED_FILE_URL = '/__markdown-file';
const FILE_PARAM = 'file';

// The tab's URL names its served file, so a page reload shows the same file.
const setFileParam = (path: string | undefined) => {
  const url = new URL(window.location.href);
  if (path) {
    url.searchParams.set(FILE_PARAM, path);
  } else {
    url.searchParams.delete(FILE_PARAM);
  }
  history.replaceState(history.state, '', url);
};

const loadServed = async (path: string | undefined, keepSelection: boolean): Promise<boolean> => {
  const query = path ? `?path=${encodeURIComponent(path)}` : '';
  const response = await fetch(`${SERVED_FILE_URL}${query}`, { cache: 'no-store' });
  const isViewerServer = response.headers.get('Content-Type')?.includes('json') ?? false;
  if (response.status !== 200 || !isViewerServer) {
    // Without a path, "nothing to load" is normal: the command named no file,
    // or the page is on another host, which answers with a 404 or its HTML fallback.
    if (path) {
      throw new Error(`Could not read ${path}: ${await response.text()}`);
    }
    return false;
  }
  const served = (await response.json()) as { name: string; path: string; text: string };
  source = { servedPath: served.path };
  setFileParam(served.path);
  show(served.name, served.text, keepSelection);
  return true;
};

/**
 * Loads the file named in the tab's `?file=` parameter, or else the one given
 * to the `mermaid-md-viewer` command. Both are read from disk by that
 * command's server. Returns whether a file was loaded.
 */
export const loadServedMarkdownFile = (): Promise<boolean> => {
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- read once, never mutated
  const path = new URLSearchParams(window.location.search).get(FILE_PARAM);
  return loadServed(path ?? undefined, false);
};

export const loadMarkdownFile = (file: File): Promise<void> => load(file, undefined, false);

/**
 * Opens the browser's file picker where it can hand back a re-readable handle.
 * Returns false when the browser has no such picker, so the caller can fall
 * back to a plain file input.
 */
export const pickMarkdownFile = async (): Promise<boolean> => {
  const showOpenFilePicker = (window as { showOpenFilePicker?: OpenFilePicker }).showOpenFilePicker;
  if (!showOpenFilePicker) {
    return false;
  }
  let handle: FileHandle;
  try {
    [handle] = await showOpenFilePicker({
      types: [{ accept: { 'text/markdown': MARKDOWN_EXTENSIONS }, description: 'Markdown' }]
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return true; // The user closed the picker.
    }
    throw error;
  }
  await load(await handle.getFile(), handle, false);
  return true;
};

/**
 * Reads the current file from disk again. Throws when the browser no longer
 * allows reading it, which happens for files chosen without a handle once
 * they change on disk.
 */
export const reloadMarkdownFile = async (): Promise<void> => {
  if (!source) {
    return;
  }
  if ('servedPath' in source) {
    await loadServed(source.servedPath, true);
    return;
  }
  const { handle } = source;
  await load(handle ? await handle.getFile() : source.file, handle, true);
};
