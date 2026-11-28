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

const review = `# Review

## S1 — Flow

\`\`\`mermaid
sequenceDiagram
  autonumber
  Alice->>Bob: Hello Bob
  Bob->>Alice: Fetch data
\`\`\`

<details id="S1-2"><summary>S1 › 2 — fetch</summary>

payload-marker
</details>

## S2 — Other

\`\`\`mermaid
flowchart TD
  Other --> Thing
\`\`\`

## S1.2 — Zoom

\`\`\`mermaid
flowchart TD
  Zoomed --> Detail
\`\`\`

Conclusion text
`;

test.describe('Markdown viewer', () => {
  test('has no code editor', async ({ viewerPage, page }) => {
    await viewerPage.openMarkdown('design.md', markdown);
    await expect(page.locator('.monaco-editor, .cm-editor, textarea')).toHaveCount(0);
  });

  test('lists every mermaid block and renders the first one', async ({ viewerPage, page }) => {
    await viewerPage.openMarkdown('design.md', markdown);
    await expect(viewerPage.blockItems).toHaveText([/1\. Login flow/, /2\. Messages/]);
    await page.getByTestId(TID.markdownTabCode).click();
    await expect(viewerPage.blockCode).toContainText('Start --> Login');
    await viewerPage.checkTextInView('Login');
  });

  test('renders the block that is selected', async ({ viewerPage, page }) => {
    await viewerPage.openMarkdown('design.md', markdown);
    await viewerPage.blockItems.nth(1).click();
    await page.getByTestId(TID.markdownTabCode).click();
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

  test('nests diagrams by their S id', async ({ viewerPage, page }) => {
    await viewerPage.openMarkdown('review.md', review);
    await expect(viewerPage.blockItems).toHaveText([/1\. S1/, /3\. S1\.2/, /2\. S2/]);
    await page.getByTestId(TID.markdownTreeToggle).click();
    await expect(viewerPage.blockItems).toHaveText([/1\. S1/, /2\. S2/]);
  });

  test('opens step data when a step number is clicked', async ({ viewerPage, page }) => {
    await viewerPage.openMarkdown('review.md', review);
    await viewerPage.checkTextInView('Hello Bob');
    await page.locator('#view text.sequenceNumber', { hasText: '2' }).click();
    await expect(page.getByTestId(TID.markdownStepDetail)).toContainText('payload-marker');
    await page.getByRole('button', { name: /Zoom in: S1\.2/ }).click();
    await viewerPage.checkTextInView('Zoomed');
  });

  test('shows the document with buttons that open each diagram', async ({ viewerPage, page }) => {
    await viewerPage.openMarkdown('review.md', review);
    await page.getByTestId(TID.markdownTabDoc).click();
    await expect(page.getByText('Conclusion text')).toBeVisible();
    await page.getByTestId(TID.markdownDocGoto).nth(1).click();
    await viewerPage.checkTextInView('Other');
  });
});
