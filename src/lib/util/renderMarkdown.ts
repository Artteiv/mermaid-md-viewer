import DOMPurify from 'dompurify';
import { Marked } from 'marked';

const EXTERNAL_LINK = /^https?:\/\//i;

/**
 * Renders markdown to sanitized HTML. The file may come from anywhere, so
 * everything goes through DOMPurify. `mermaidBlock` replaces each ```mermaid
 * fence with its own HTML, receiving the trimmed code and 0-based fence index.
 */
export const renderMarkdown = (
  markdown: string,
  mermaidBlock?: (code: string, index: number) => string
): string => {
  let index = 0;
  const marked = new Marked({
    renderer: {
      code({ lang, text }) {
        const language = lang?.trim().split(/\s+/, 1)[0]?.toLowerCase();
        return language === 'mermaid' && mermaidBlock
          ? mermaidBlock(text.trimEnd(), index++)
          : false;
      },
      link({ href, title, tokens }) {
        const label = this.parser.parseInline(tokens);
        const titleAttr = title ? ` title="${title}"` : '';
        const externalAttrs = EXTERNAL_LINK.test(href)
          ? ' target="_blank" rel="noopener noreferrer"'
          : '';
        return `<a href="${href}"${titleAttr}${externalAttrs}>${label}</a>`;
      }
    }
  });
  return DOMPurify.sanitize(marked.parse(markdown, { async: false }), {
    ADD_ATTR: ['target']
  });
};
