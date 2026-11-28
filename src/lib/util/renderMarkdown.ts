import DOMPurify from 'dompurify';
import { Marked } from 'marked';

const EXTERNAL_LINK = /^https?:\/\//i;

let externalLinkHookInstalled = false;

const ensureExternalLinkHook = () => {
  if (externalLinkHookInstalled) {
    return;
  }
  externalLinkHookInstalled = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') ?? '';
      if (EXTERNAL_LINK.test(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }
  });
};

/**
 * Renders markdown to sanitized HTML. The file may come from anywhere, so
 * everything goes through DOMPurify. `mermaidBlock` replaces each ```mermaid
 * fence with its own HTML, receiving the trimmed code and 0-based fence index.
 */
export const renderMarkdown = (
  markdown: string,
  mermaidBlock?: (code: string, index: number) => string
): string => {
  ensureExternalLinkHook();
  let index = 0;
  const marked = new Marked({
    renderer: {
      code({ lang, text }) {
        const language = lang?.trim().split(/\s+/, 1)[0]?.toLowerCase();
        return language === 'mermaid' && mermaidBlock
          ? mermaidBlock(text.trimEnd(), index++)
          : false;
      }
    }
  });
  return DOMPurify.sanitize(marked.parse(markdown, { async: false }));
};
