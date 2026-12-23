import { expect, test, type Page } from '@playwright/test';

/** THE SHEET OF THE NATIVE BUILD, DRIVEN from the PUBLISHED tarball, through Metro and react-native-web. */

const HEIGHT = 900;

async function openSheet(page: Page, shape: 'note' | 'list' | 'side', width: number): Promise<void> {
  await page.setViewportSize({ width, height: HEIGHT });
  await page.goto('/?view=overlays');
  await page.getByTestId(`sheet-open-${shape}`).click();
  // The dialog role, not the paper: react-native-web hears Escape only once the modal is active.
  await expect(page.getByRole('dialog')).toBeVisible();
}

const boxOf = async (page: Page, testId: string): Promise<{ x: number; y: number; width: number; height: number }> => {
  const box = await page.getByTestId(testId).boundingBox();
  if (!box) throw new Error(`${testId} is not on the page`);
  return box;
};

test.describe('the Sheet of the native build', () => {
  for (const width of [320, 390]) {
    test(`a bottom sheet of one line is as tall as that line, on the bottom edge, at ${width}`, async ({ page }) => {
      await openSheet(page, 'note', width);
      await expect(page.getByRole('group', { name: 'Aviso' })).toBeVisible();
      const paper = await boxOf(page, 'note-paper');
      expect(paper).toMatchObject({ x: 0, width });
      expect(Math.round(paper.y + paper.height)).toBe(HEIGHT);
      expect(paper.height).toBeLessThan(200);
    });

    test(`a long bottom sheet stops at its ceiling and scrolls between its header and footer, at ${width}`, async ({ page }) => {
      await openSheet(page, 'list', width);
      const paper = await boxOf(page, 'list-paper');
      expect(paper.height).toBeGreaterThan(200);
      expect(paper.height).toBeLessThan(HEIGHT);
      const before = [await boxOf(page, 'list-header'), await boxOf(page, 'list-footer')];
      expect(Math.round(before[1].y + before[1].height)).toBe(HEIGHT);
      const last = page.getByText('Item 40', { exact: true });
      await expect(last).not.toBeInViewport();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      expect([await boxOf(page, 'list-header'), await boxOf(page, 'list-footer')]).toEqual(before);
    });

    test(`a right sheet is as tall as the window, with its footer at the foot, at ${width}`, async ({ page }) => {
      await openSheet(page, 'side', width);
      const paper = await boxOf(page, 'side-paper');
      expect(Math.round(paper.x + paper.width)).toBe(width);
      expect(paper.x).toBeGreaterThan(0);
      expect(paper).toMatchObject({ y: 0, height: HEIGHT });
      const footer = await boxOf(page, 'side-footer');
      expect(Math.round(footer.y + footer.height)).toBe(HEIGHT);
      await page.getByRole('textbox').fill('Ana');
      await expect(page.getByRole('textbox')).toHaveValue('Ana');
    });
  }

  for (const [how, close] of [
    ['its button', async (page: Page) => {
      await page.getByRole('button', { name: 'Fechar aviso' }).click();
    }],
    ['a press outside', async (page: Page) => {
      await page.mouse.click(200, 60);
    }],
    ['Escape', async (page: Page) => {
      await page.keyboard.press('Escape');
    }],
  ] as const) {
    test(`a sheet closes from ${how}`, async ({ page }) => {
      await openSheet(page, 'note', 390);
      await close(page);
      await expect(page.getByTestId('note-paper')).toHaveCount(0);
    });
  }
});
