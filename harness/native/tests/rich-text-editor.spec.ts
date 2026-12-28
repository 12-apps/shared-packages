import { expect, test } from '@playwright/test';

const NAMES = [
  'Negrito',
  'Itálico',
  'Sublinhado',
  'Tachado',
  'Lista numerada',
  'Lista com marcadores',
  'Inserir link',
  'Inserir imagem',
  'Bloco de código',
  'Citação',
];

/**
 * FUT-7866: `RichTextEditor` through the PUBLISHED native build. The browser has
 * no web view, so the page never says it is ready: the native toolbar is drawn
 * with every button named and off, there is no counter yet, and the frame keeps
 * the editor's least height.
 */
for (const width of [320, 390] as const) {
  for (const mode of ['light', 'dark'] as const) {
    test(`the toolbar wraps inside the frame, its buttons named and off, ${width}px ${mode}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(mode === 'dark' ? '/?mode=dark' : '/');
      const editor = page.getByTestId('harness-rte');
      await editor.scrollIntoViewIfNeeded();
      const toolbar = editor.getByRole('toolbar');
      const buttons = toolbar.getByRole('button');
      await expect(buttons).toHaveCount(NAMES.length);
      for (const name of NAMES) await expect(toolbar.getByRole('button', { name, exact: true })).toBeDisabled();
      await expect(editor.getByTestId('editor-counter')).toHaveCount(0);

      const frame = await editor.boundingBox();
      const bar = await toolbar.boundingBox();
      expect(frame).not.toBeNull();
      expect(bar).not.toBeNull();
      if (!frame || !bar) return;
      expect(bar.x).toBeGreaterThanOrEqual(frame.x);
      expect(bar.x + bar.width).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
      for (const box of await Promise.all((await buttons.all()).map((b) => b.boundingBox()))) {
        expect(box?.x ?? -1).toBeGreaterThanOrEqual(frame.x);
        expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(frame.x + frame.width + 0.5);
      }
      expect(frame.height).toBeGreaterThanOrEqual(bar.height + 160);
    });
  }
}

test('a read-only editor keeps its default toolbar off', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  const toolbar = page.getByTestId('harness-rte-read-only').getByRole('toolbar');
  await expect(toolbar.getByRole('button')).toHaveCount(6);
  await expect(toolbar.getByRole('button', { name: 'Negrito', exact: true })).toBeDisabled();
  await expect(toolbar.getByRole('button', { name: 'Inserir link', exact: true })).toBeDisabled();
});
