import { TID } from '#lib/constants.ts';
import { test as base, expect, type Locator, type Page } from '@playwright/test';

export class ViewerPage {
  readonly blockCode: Locator;
  readonly blockItems: Locator;
  readonly view: Locator;

  constructor(readonly page: Page) {
    this.blockCode = page.getByTestId(TID.markdownBlockCode);
    this.blockItems = page.getByTestId(TID.markdownBlockItem);
    this.view = page.locator('#view');
  }

  async start(url = '/edit') {
    await this.page.goto(url);
    await expect(this.page.getByTestId(TID.markdownOpenButton)).toBeVisible();
  }

  /** Loads a markdown file through the fallback file input. */
  async openMarkdown(name: string, content: string) {
    await this.page.getByTestId(TID.markdownFileInput).setInputFiles({
      buffer: Buffer.from(content),
      mimeType: 'text/markdown',
      name
    });
  }

  async checkTextInView(text: string) {
    await expect(this.view).toContainText(text);
  }

  async checkError(text: string) {
    await expect(this.page.getByTestId(TID.errorContainer)).toContainText(text, {
      timeout: 10_000
    });
  }
}

export const test = base.extend<{ viewerPage: ViewerPage }>({
  viewerPage: async ({ page }, use) => {
    const viewerPage = new ViewerPage(page);
    await viewerPage.start();
    await use(viewerPage);
  }
});

export { expect } from '@playwright/test';
