import { TID } from '#lib/constants.ts';
import { expect, test } from './test';

const markdown = `# Design

## Login flow

\`\`\`mermaid
flowchart TD
  Start --> Login
\`\`\`

\`\`\`js
console.log('not a diagram');
\`\`\`

## Messages

\`\`\`mermaid
sequenceDiagram
  Alice->>Bob: Hello Bob
\`\`\`
`;

test.describe('Markdown viewer', () => {
  test('has no code editor', async ({ viewerPage, page }) => {
    await viewerPage.openMarkdown('design.md', markdown);
    await expect(page.locator('.monaco-editor, .cm-editor, textarea')).toHaveCount(0);
  });

  test('lists every mermaid block and renders the first one', async ({ viewerPage }) => {
    await viewerPage.openMarkdown('design.md', markdown);
    await expect(viewerPage.blockItems).toHaveText([/1\. Login flow/, /2\. Messages/]);
    await expect(viewerPage.blockCode).toContainText('Start --> Login');
    await viewerPage.checkTextInView('Login');
  });

  test('renders the block that is selected', async ({ viewerPage }) => {
    await viewerPage.openMarkdown('design.md', markdown);
    await viewerPage.blockItems.nth(1).click();
    await expect(viewerPage.blockCode).toContainText('Alice->>Bob');
    await viewerPage.checkTextInView('Hello Bob');
  });

  test('says so when the file has no mermaid block', async ({ viewerPage, page }) => {
    await viewerPage.openMarkdown('plain.md', '# Nothing here\n');
    await expect(page.getByTestId(TID.markdownNoBlocks)).toBeVisible();
  });

  test('shows the syntax error of a broken block', async ({ viewerPage }) => {
    await viewerPage.openMarkdown('broken.md', '```mermaid\nflowchart TD\n  A --> \n```\n');
    await viewerPage.checkError('Parse error');
  });
});
