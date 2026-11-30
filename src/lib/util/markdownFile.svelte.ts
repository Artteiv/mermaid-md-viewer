import { setBlockDirection, type Direction } from './diagramDirection';
import { extractMermaidBlocks, type MermaidBlock } from './markdownBlocks';
import {
  buildApiStepIndex,
  buildBlockTree,
  extractStepDetails,
  resolveReloadedBlockIndex,
  type StepDetail,
  type TreeNode
} from './reviewDoc';
import { updateCode } from './state.svelte';

// Minimal typings for the File System Access API (Chromium only). A handle
// lets "Reload" read the file again after it was edited outside the browser,
// and lets the direction toggle write it back.
interface FileHandle {
  createWritable?: () => Promise<{
    close: () => Promise<void>;
    write: (data: string) => Promise<void>;
  }>;
  getFile: () => Promise<File>;
  requestPermission?: (options: { mode: 'readwrite' }) => Promise<PermissionState>;
}
type OpenFilePicker = (options: {
  types: { accept: Record<string, string[]>; description: string }[];
}) => Promise<FileHandle[]>;

export const MARKDOWN_EXTENSIONS = ['.md', '.markdown', '.mdx'];

let name = $state<string>();
let blocks = $state.raw<MermaidBlock[]>([]);
let selectedIndex = $state(0);
let text = $state('');
let steps = $state.raw<Record<string, StepDetail>>({});
let apiStepIndex = $state.raw<Record<string, string>>({});
let tree = $state.raw<TreeNode[]>([]);
let selectedStepKey = $state<string>();
export type PanelTab = 'code' | 'doc' | 'step';
let panelTab = $state<PanelTab>('step');
// The heading the document tab scrolls to. Only a double click in the tree
// moves it, so picking a diagram does not lose the reader's place in the text.
// A new object each time, so focusing the same heading again scrolls again.
let docFocus = $state<{ heading: string }>();
// `servedPath` is a file read from disk by the `mermaid-md-viewer` server.
let source: { file: File; handle?: FileHandle } | { servedPath: string } | undefined;

export const markdownFile = {
  get apiStepIndex(): Record<string, string> {
    return apiStepIndex;
  },
  get blocks(): MermaidBlock[] {
    return blocks;
  },
  get docFocus(): { heading: string } | undefined {
    return docFocus;
  },
  get name(): string | undefined {
    return name;
  },
  get panelTab(): PanelTab {
    return panelTab;
  },
  get selectedBlock(): MermaidBlock | undefined {
    return blocks[selectedIndex];
  },
  get selectedIndex(): number {
    return selectedIndex;
  },
  get selectedStepKey(): string | undefined {
    return selectedStepKey;
  },
  get steps(): Record<string, StepDetail> {
    return steps;
  },
  /** Raw markdown of the file, for the document tab. */
  get text(): string {
    return text;
  },
  get tree(): TreeNode[] {
    return tree;
  }
};

export const setPanelTab = (tab: PanelTab): void => {
  panelTab = tab;
};

/** Shows the data of one step (key from `stepKey`), or clears it. */
export const selectStep = (key: string | undefined): void => {
  selectedStepKey = key;
  if (key) {
    panelTab = 'step';
  }
};

export const selectBlock = (index: number, preserveStepKey?: string): void => {
  selectedIndex = index;
  selectedStepKey = preserveStepKey;
  updateCode(blocks[index]?.code ?? '', { resetPanZoom: true, updateDiagram: true });
};

/** Shows a diagram and scrolls the document tab to its heading. */
export const focusBlockInDocument = (index: number): void => {
  selectBlock(index);
  const heading = blocks[index]?.heading;
  if (heading) {
    docFocus = { heading };
  }
  panelTab = 'doc';
};

const show = (fileName: string, markdown: string, keepSelection: boolean) => {
  const previousBlock = keepSelection ? blocks[selectedIndex] : undefined;
  const previousIndex = selectedIndex;
  const previousStepKey = keepSelection ? selectedStepKey : undefined;

  name = fileName;
  text = markdown;
  blocks = extractMermaidBlocks(markdown);
  steps = extractStepDetails(markdown);
  apiStepIndex = buildApiStepIndex(steps);
  tree = buildBlockTree(blocks);
  if (!keepSelection) {
    docFocus = undefined;
  }

  const nextIndex = keepSelection
    ? resolveReloadedBlockIndex(previousBlock, previousIndex, blocks)
    : 0;
  const preservedStep = previousStepKey && previousStepKey in steps ? previousStepKey : undefined;
  selectBlock(nextIndex, preservedStep);
};

const load = async (file: File, handle: FileHandle | undefined, keepSelection: boolean) => {
  const markdown = await file.text();
  source = { file, handle };
  setFileParam(undefined);
  show(file.name, markdown, keepSelection);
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
 * Writes `markdown` over the open file, which the page last read as `base`.
 * Returns false when the file cannot be written (dropped in or picked without
 * a handle). Throws when the file changed on disk since it was read.
 */
const save = async (base: string, markdown: string): Promise<boolean> => {
  if (source && 'servedPath' in source) {
    const response = await fetch(
      `${SERVED_FILE_URL}?path=${encodeURIComponent(source.servedPath)}`,
      {
        body: JSON.stringify({ base, text: markdown }),
        headers: { 'Content-Type': 'application/json' },
        method: 'PUT'
      }
    );
    if (!response.ok) {
      throw new Error(`Could not save the file: ${await response.text()}`);
    }
    return true;
  }
  const handle = source?.handle;
  if (!handle?.createWritable) {
    return false;
  }
  if ((await handle.requestPermission?.({ mode: 'readwrite' })) === 'denied') {
    throw new Error('Permission to save the file was denied.');
  }
  if ((await (await handle.getFile()).text()) !== base) {
    throw new Error('The file changed on disk. Reload it, then try again.');
  }
  const writable = await handle.createWritable();
  await writable.write(markdown);
  await writable.close();
  return true;
};

/**
 * Turns the selected diagram to `direction` in the markdown file itself and
 * saves it. Returns whether the file was saved; when it cannot be, the change
 * is kept in the viewer only.
 */
export const setSelectedDirection = async (direction: Direction): Promise<boolean> => {
  const block = blocks[selectedIndex];
  if (!block || !name) {
    return false;
  }
  const markdown = setBlockDirection(text, block, direction);
  const saved = await save(text, markdown);
  show(name, markdown, true);
  return saved;
};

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
