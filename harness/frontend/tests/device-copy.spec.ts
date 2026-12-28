import { expect, test, type Page } from '@playwright/test';

/**
 * `@12-apps/device-copy` read off the PUBLISHED web build in a real browser,
 * over the browser's own IndexedDB: what jsdom-free unit tests with a fake
 * factory cannot show. A copy survives a reload, an older document never
 * replaces a newer one, a database written by hand in the documented layout is
 * read, and a browser that refuses storage reads as empty and says the write
 * failed. `HARNESS_SHOTS` names a folder for the screenshots a run gate keeps.
 */
const SHOTS = process.env.HARNESS_SHOTS ?? 'test-results';

const open = async (page: Page, db: string) => {
  await page.goto(`/#/device-copy?db=${db}`);
  await expect(page.getByTestId('device-copy-page')).toBeVisible();
};

const held = (page: Page) => page.getByTestId('dc-held');

test('a copy is read back after a reload, and an older document never replaces it', async ({ page }) => {
  await open(page, 'dc-roundtrip');
  await expect(held(page)).toHaveText('stored: empty');
  await page.getByTestId('dc-newer').click();
  await expect(page.getByTestId('dc-result')).toHaveText('sync: fresh: true held: newer missing: 0');
  await page.reload();
  await expect(held(page)).toHaveText('stored: newer 2026-02-01T00:00:00.000Z touched: yes');
  await expect(page.getByTestId('dc-blob')).toHaveText('blob: 4 bytes');
  await page.getByTestId('dc-older').click();
  await expect(page.getByTestId('dc-result')).toHaveText('sync: fresh: false held: newer missing: 0');
  await page.reload();
  await expect(held(page)).toHaveText('stored: newer 2026-02-01T00:00:00.000Z touched: yes');
  await page.screenshot({ path: `${SHOTS}/device-copy-kept.png` });
});

test('a database already on the device, version 1 with `copies` and `blobs`, is read', async ({ page }) => {
  await open(page, 'dc-unused');
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('dc-held-before', 1);
        request.onupgradeneeded = () => {
          request.result.createObjectStore('copies');
          request.result.createObjectStore('blobs');
        };
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const tx = request.result.transaction(['copies', 'blobs'], 'readwrite');
          tx.objectStore('copies').put({ title: 'held', generatedAt: '2026-01-15T00:00:00.000Z' }, 'main');
          tx.objectStore('copies').put(1, 'main#touch');
          tx.objectStore('blobs').put(new Blob(['before']), 'logo-v1');
          tx.oncomplete = () => {
            request.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await open(page, 'dc-held-before');
  await page.reload();
  await expect(held(page)).toHaveText('stored: held 2026-01-15T00:00:00.000Z touched: yes');
  await expect(page.getByTestId('dc-blob')).toHaveText('blob: 6 bytes');
});

const UNAVAILABLE = [
  {
    name: 'refuses to open',
    error: 'SecurityError',
    script: () => {
      IDBFactory.prototype.open = () => {
        throw new DOMException('refused', 'SecurityError');
      };
    },
  },
  {
    name: 'is missing',
    error: 'TypeError',
    script: () => {
      Object.defineProperty(window, 'indexedDB', { value: undefined, configurable: true });
    },
  },
] as const;

for (const storage of UNAVAILABLE) {
  test(`storage that ${storage.name} reads as empty and the write fails loudly`, async ({ page }) => {
    const crashes: Error[] = [];
    page.on('pageerror', (error) => crashes.push(error));
    await page.addInitScript(storage.script);
    await open(page, 'dc-unavailable');
    await expect(held(page)).toHaveText('stored: empty');
    await page.getByTestId('dc-newer').click();
    await expect(page.getByTestId('dc-result')).toHaveText(`sync: write failed: ${storage.error}`);
    await expect(held(page)).toHaveText('stored: empty');
    await page.screenshot({ path: `${SHOTS}/device-copy-storage-${storage.error}.png` });
    expect(crashes).toEqual([]);
  });
}
