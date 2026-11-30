import type { State } from './types';

export const TID = {
  contextMenuCopyCode: 'context-menu-copy-code',
  contextMenuCopyImage: 'context-menu-copy-image',
  contextMenuCopyLink: 'context-menu-copy-link',
  contextMenuCopyMarkdown: 'context-menu-copy-markdown',
  contextMenuDownloadPNG: 'context-menu-download-png',
  contextMenuDownloadSVG: 'context-menu-download-svg',
  contextMenuResetView: 'context-menu-reset-view',
  copyMarkdown: 'copy-markdown',
  diagramContextMenuTrigger: 'diagram-context-menu-trigger',
  diagramDirection: 'diagram-direction',
  downloadPNG: 'download-PNG',
  downloadSVG: 'download-SVG',
  embedEditLink: 'embed-edit-link',
  embedErrorCard: 'embed-error-card',
  embedFooter: 'embed-footer',
  embedModeToggle: 'embed-mode-toggle',
  embedPreview: 'embed-preview',
  embedRenderError: 'embed-render-error',
  embedSaveLink: 'embed-save-link',
  embedSnippet: 'embed-snippet',
  embedToolbar: 'embed-toolbar',
  errorContainer: 'error-container',
  livePreviewButton: 'live-preview-button',
  markdownBlockCode: 'markdown-block-code',
  markdownBlockItem: 'markdown-block-item',
  markdownDocGoto: 'markdown-doc-goto',
  markdownFileInput: 'markdown-file-input',
  markdownNoBlocks: 'markdown-no-blocks',
  markdownOpenButton: 'markdown-open-button',
  markdownReloadButton: 'markdown-reload-button',
  markdownStepDetail: 'markdown-step-detail',
  markdownTabCode: 'markdown-tab-code',
  markdownTabDoc: 'markdown-tab-doc',
  markdownTabStep: 'markdown-tab-step',
  markdownTreeToggle: 'markdown-tree-toggle',
  themeToggleButton: 'theme-toggle-button'
} as const;

export const C = {
  aiLiveEditor: 'ai_live_editor',
  editorChooserDismissedKey: 'mermaid-editor-chooser-dismissed',
  livePreviewParam: 'live',
  livePreviewSessionKey: 'mermaid-live-preview-session',
  utmSource: 'mermaid_live_editor'
} as const;

export const MERMAID_THEMES = [
  'default',
  'neutral',
  'forest',
  'dark',
  'neo',
  'neo-dark',
  'redux',
  'redux-dark',
  'redux-color',
  'redux-dark-color'
] as const;

export const MERMAID_LOOKS = ['classic', 'handDrawn', 'neo'] as const;

export const defaultState: State = {
  code: `flowchart TD
    A[Christmas] -->|Get money| B(Go shopping)
    B --> C{Let me think}
    C -->|One| D[Laptop]
    C -->|Two| E[iPhone]
    C -->|Three| F[fa:fa-car Car]
  `,
  grid: true,
  // Empty on purpose: mermaid picks its own theme, look and layout per diagram type.
  mermaid: '{}',
  panZoom: true,
  rough: false,
  updateDiagram: true
};
