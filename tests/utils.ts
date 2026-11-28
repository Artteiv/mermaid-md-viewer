import { type Page, expect } from '@playwright/test';
import { readFileSync, statSync } from 'node:fs';

export async function verifyFileSizeGreaterThan(
  page: Page,
  fileType: 'history' | 'diagram',
  extension: string,
  size: number
): Promise<number> {
  const download = await page.waitForEvent('download');
  const path = await download.path();
  if (!path) throw new Error('Download path not available');
  const fileSize = statSync(path).size;
  expect(fileSize).toBeGreaterThan(size);
  return fileSize;
}

export async function verifyFileSnapshot(
  page: Page,
  fileType: 'history' | 'diagram',
  extension: string,
  content: string
) {
  const download = await page.waitForEvent('download');
  const path = await download.path();
  if (!path) throw new Error('Download path not available');
  const fileContent = readFileSync(path, 'utf8');
  expect(fileContent).toContain(content);
}
