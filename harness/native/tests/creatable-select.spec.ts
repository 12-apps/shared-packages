import { expect, test, type Page } from '@playwright/test';

/**
 * The native `CreatableSelect` from the PUBLISHED tarball: its list is above the
 * page and every row takes its tap, the first tap picks, and a create is one at
 * a time and keeps the text when it is refused. Hit-tested, because a covered or
 * clipped row is still "visible" to the DOM.
 */
async function openPage(page: Page, width: number, height: number, mode = 'light'): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(`/?view=creatable-select&mode=${mode}`);
  await expect(page.getByTestId('gallery-creatable-select')).toBeVisible();
}

const inputOf = (page: Page, id: string) => page.getByTestId(`${id}-input`);
const listOf = (page: Page, id: string) => page.getByTestId(`${id}-list`);

/** The rows whose middle point answers something else: covered, clipped or off the window. */
async function unreachable(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const list = document.querySelector('[role="listbox"]');
    const rows = Array.from(document.querySelectorAll('[role="option"]'));
    if (list === null || rows.length === 0) return ['no rows drawn'];
    return rows
      .filter((row) => {
        // Scrolls the list alone: the page itself may not move to make room.
        list.scrollBy(0, row.getBoundingClientRect().top - list.getBoundingClientRect().top);
        const box = row.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return hit?.closest('[role="option"]') !== row;
      })
      .map((row) => row.id);
  });
}

for (const mode of ['light', 'dark']) {
  test(`creates one at a time, keeps a refused text and tries again (${mode})`, async ({ page }) => {
    await openPage(page, 390, 844, mode);
    const input = inputOf(page, 'create');
    const said = page.getByTestId('create-value');
    await input.click();
    // Typed at once after the click: no letter is lost to a late selection.
    await page.keyboard.type('Sobremesas');
    await expect(input).toHaveValue('Sobremesas');
    const row = page.getByTestId('create-create');
    await expect(row).toHaveText('Criar "Sobremesas"');
    await row.click();
    await expect(said).toHaveText('Valor: -, pedidos: 1');
    await expect(listOf(page, 'create')).toHaveCount(0);

    await input.press('ArrowDown');
    await expect(row).toHaveAttribute('aria-disabled', 'true');
    await page.getByTestId('creatable-card').screenshot({ path: `test-results/creatable-select-pending-${mode}.png` });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(said).toHaveText('Valor: -, pedidos: 1');

    await page.getByTestId('create-refuse').click();
    await expect(page.getByTestId('create-message')).toHaveText('Não foi possível criar. Tente de novo.');
    await expect(input).toHaveValue('Sobremesas');
    await expect(input).toBeEditable();
    await page.getByTestId('creatable-card').screenshot({ path: `test-results/creatable-select-refused-${mode}.png` });

    await input.click();
    await row.click();
    await expect(said).toHaveText('Valor: -, pedidos: 2');
    await page.getByTestId('create-take').click();
    await expect(said).toHaveText('Valor: Sobremesas, pedidos: 2');
    await expect(input).toHaveValue('Sobremesas');
  });
}

test('every row is reachable, on every width and in a short window', async ({ page }) => {
  for (const [width, height] of [[320, 700], [390, 844], [844, 260], [320, 308], [1280, 800]] as const) {
    for (const id of ['create', 'long', 'bottom']) {
      await openPage(page, width, height);
      await inputOf(page, id).click();
      await expect.poll(() => unreachable(page), `${id} ${width}x${height}`).toEqual([]);
      const list = await listOf(page, id).boundingBox();
      expect(list?.x).toBeGreaterThanOrEqual(0);
      expect((list?.x ?? 0) + (list?.width ?? Infinity)).toBeLessThanOrEqual(width);
      await expect(inputOf(page, id)).toBeInViewport({ ratio: 1 });
    }
  }
});

test('a long name wraps inside its row, an unbroken word too', async ({ page }) => {
  await openPage(page, 320, 700);
  await inputOf(page, 'long').click();
  await expect(listOf(page, 'long')).toBeVisible();
  const cut = await page.evaluate(() =>
    Array.from(document.querySelectorAll('[role="option"]'))
      .filter((row) => {
        const words = document.createRange();
        words.selectNodeContents(row);
        return words.getBoundingClientRect().right > row.getBoundingClientRect().right;
      })
      .map((row) => row.textContent),
  );
  expect(cut).toEqual([]);
  const oneLine = (await page.getByTestId('long-option-short').boundingBox())?.height ?? Infinity;
  expect((await page.getByTestId('long-option-word').boundingBox())?.height).toBeGreaterThan(oneLine);
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true });

  test('the first tap picks, and the focus never leaves the field', async ({ page }) => {
    await openPage(page, 390, 844);
    const input = inputOf(page, 'create');
    await input.tap();
    await page.keyboard.type('caf');
    await input.evaluate((field) => {
      field.addEventListener('blur', () => document.body.setAttribute('data-blurred', 'yes'));
    });
    await page.getByTestId('create-option-coffees').tap();
    await expect(page.getByTestId('create-value')).toHaveText('Valor: coffees, pedidos: 0');
    await expect(input).toHaveValue('Cafés');
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself
    await expect(input).toBeFocused();
    await expect(page.locator('body')).not.toHaveAttribute('data-blurred', 'yes');
    await expect(listOf(page, 'create')).toHaveCount(0);
  });
});

test('with no option it says so, or that they are on their way; disabled, it opens nothing', async ({ page }) => {
  await openPage(page, 390, 844);
  await inputOf(page, 'chosen').fill('zzz');
  await expect(listOf(page, 'chosen')).toHaveText('Nenhuma categoria');
  await inputOf(page, 'busy').click();
  await expect(listOf(page, 'busy')).toHaveText('Buscando categorias');
  await expect(inputOf(page, 'chosen')).toHaveValue('Cafés');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await page.getByTestId('off-arrow').click({ force: true });
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(inputOf(page, 'off')).toBeDisabled();
});

test('in a Dialog: Escape closes the list first, and a create answered after the field is gone breaks nothing', async ({ page }) => {
  const broken: string[] = [];
  page.on('pageerror', (error) => broken.push(error.message));
  page.on('console', (line) => {
    if (line.type() === 'error') broken.push(line.text());
  });
  await openPage(page, 320, 700);
  await page.getByTestId('creatable-dialog-open').click();
  const input = inputOf(page, 'in-dialog');
  await input.click();
  await expect.poll(() => unreachable(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(listOf(page, 'in-dialog')).toHaveCount(0);
  await expect(input).toBeVisible();
  await page.keyboard.type('Vinhos');
  await page.getByTestId('in-dialog-create').click();
  await page.getByTestId('creatable-dialog-remove').click();
  await expect(input).toHaveCount(0);
  await page.getByTestId('creatable-dialog-take').click();
  await expect(page.getByText('Criada depois de o campo sair')).toBeVisible();
  expect(broken).toEqual([]);
});
