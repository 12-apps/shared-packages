import { expect, test, type Page } from '@playwright/test';

/**
 * AN `Autocomplete`'S LIST IS ABOVE THE PAGE AND ITS FIELD KEEPS THE FOCUS.
 * Hit-tested, because a covered or clipped option is still "visible" to the DOM:
 * each option is brought into the list's own view, then the point at its middle
 * has to answer that option.
 */

async function openPage(page: Page, width: number, height: number, mode = 'light'): Promise<void> {
  await page.setViewportSize({ width, height });
  await page.goto(`/?view=autocomplete&mode=${mode}`);
  await expect(page.getByTestId('gallery-autocomplete')).toBeVisible();
}

const fieldOf = (page: Page, id: string) => page.getByRole('combobox', { name: `Produto ${id}`, exact: true });
const boxOf = (page: Page, id: string) => page.getByTestId('autocomplete-container').filter({ has: fieldOf(page, id) });
const listOf = (page: Page) => page.getByTestId('suggestions-dropdown');

async function typeIn(page: Page, id: string, text: string): Promise<void> {
  await fieldOf(page, id).click();
  await page.keyboard.type(text);
  await expect(listOf(page)).toBeVisible();
}

/** The options whose middle point answers something else: covered, clipped or off the window. */
async function unreachable(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const list = document.querySelector('[role="listbox"]');
    const options = Array.from(document.querySelectorAll('[role="option"]'));
    if (list === null || options.length === 0) return ['no options drawn'];
    return options
      .filter((option) => {
        // Scrolls the list alone: the page itself may not move to make room.
        list.scrollBy(0, option.getBoundingClientRect().top - list.getBoundingClientRect().top - 48);
        const box = option.getBoundingClientRect();
        const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return hit?.closest('[role="option"]') !== option;
      })
      .map((option) => option.id);
  });
}

for (const mode of ['light', 'dark']) {
  test(`last in a card with a card after it, ${mode}: every option takes its tap`, async ({ page }) => {
    for (const [width, height] of [[390, 844], [1280, 800], [1920, 1080]] as const) {
      await openPage(page, width, height, mode);
      await typeIn(page, 'last', 'p');
      await expect.poll(() => unreachable(page), `${width}`).toEqual([]);
    }
  });
}

for (const id of ['clipped', 'scrolled', 'chips', 'many', 'bottom']) {
  test(`${id}: every option is reachable at 320 and 390`, async ({ page }) => {
    for (const width of [320, 390]) {
      await openPage(page, width, 700);
      await typeIn(page, id, 'p');
      await expect.poll(() => unreachable(page), `${width}`).toEqual([]);
      const box = await listOf(page).boundingBox();
      expect(box?.x).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(width);
    }
  });
}

test.describe('with a finger', () => {
  test.use({ hasTouch: true });

  test('the first tap picks, and the focus never leaves the field', async ({ page }) => {
    await openPage(page, 390, 844);
    await typeIn(page, 'last', 'fran');
    await fieldOf(page, 'last').evaluate((input) => {
      input.addEventListener('blur', () => document.body.setAttribute('data-blurred', 'yes'));
    });
    await page.getByRole('option', { name: 'Pão francês' }).tap();
    await expect(page.getByTestId('last-picked')).toHaveText('Escolhido: Pão francês');
    await expect(fieldOf(page, 'last')).toHaveValue('Pão francês');
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself
    await expect(fieldOf(page, 'last')).toBeFocused();
    await expect(page.locator('body')).not.toHaveAttribute('data-blurred', 'yes');
    await expect(listOf(page)).toHaveCount(0);
  });

  test('a tap outside closes the list', async ({ page }) => {
    await openPage(page, 390, 844);
    await typeIn(page, 'last', 'p');
    await page.touchscreen.tap(195, 835);
    await expect(listOf(page)).toHaveCount(0);
    await expect(page.getByTestId('last-picked')).toHaveText('Escolhido: ');
  });
});

for (const [id, text, message] of [
  ['last', 'zzz', 'Nenhum produto encontrado'],
  ['loading', 'pão', 'Buscando...'],
  ['failed', 'pão', 'Não foi possível buscar. Tente de novo.'],
] as const) {
  test(`${id}: with no option to offer, the list says "${message}"`, async ({ page }) => {
    await openPage(page, 390, 844);
    await typeIn(page, id, text);
    await expect(listOf(page).getByText(message, { exact: true })).toBeVisible();
    await expect(page.getByRole('option')).toHaveCount(0);
  });
}

test('the list hangs from its field, at its width, and goes with it', async ({ page }) => {
  await openPage(page, 1280, 800);
  await typeIn(page, 'last', 'p');
  const hangs = async (): Promise<void> =>
    expect(async () => {
      const list = await listOf(page).boundingBox();
      const field = await boxOf(page, 'last').boundingBox();
      expect(list?.x).toBeCloseTo(field?.x ?? 0, 0);
      expect(list?.width).toBeCloseTo(field?.width ?? 0, 0);
      expect(list?.y).toBeCloseTo((field?.y ?? 0) + (field?.height ?? 0), 0);
    }).toPass();
  await hangs();
  await page.setViewportSize({ width: 390, height: 700 });
  await hangs();
  await page.mouse.move(195, 690);
  await page.mouse.wheel(0, 40);
  await hangs();
  await page.evaluate(() => document.documentElement.style.setProperty('zoom', '1.25'));
  await hangs();
});

for (const { name, opens, id } of [
  { name: 'Dialog', opens: 'autocomplete-dialog-open', id: 'in-dialog' },
  { name: 'StackedModal', opens: 'autocomplete-stacked-open', id: 'in-stacked' },
  { name: 'Drawer', opens: 'autocomplete-drawer-open', id: 'in-drawer' },
]) {
  test(`in a ${name} every option is reachable, and Escape closes the list before it`, async ({ page }) => {
    for (const width of [320, 390, 1280]) {
      await openPage(page, width, 800);
      await page.getByTestId(opens).click();
      await typeIn(page, id, 'p');
      await expect.poll(() => unreachable(page), `${width}`).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(listOf(page)).toHaveCount(0);
      // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself
      await expect(fieldOf(page, id)).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(fieldOf(page, id)).toHaveCount(0);
    }
  });
}

test('in a bottom sheet every option is reachable, and the open list leaves the sheet where it was', async ({ page }) => {
  for (const [width, mode] of [[320, 'light'], [390, 'dark'], [1280, 'light']] as const) {
    await openPage(page, width, 800, mode);
    await page.getByTestId('autocomplete-sheet-open').click();
    const sheet = page.getByTestId('autocomplete-sheet');
    await expect(fieldOf(page, 'in-sheet')).toBeVisible();
    const closed = await sheet.boundingBox();
    // Flush with the side and bottom edges on a phone, an inset card from 600.
    if (width < 600) expect(closed).toMatchObject({ x: 0, width });
    expect((closed?.y ?? 0) + (closed?.height ?? 0) === 800, `${width} flush`).toBe(width < 600);

    await typeIn(page, 'in-sheet', 'p');
    await expect.poll(() => unreachable(page), `${width}`).toEqual([]);
    expect(await sheet.boundingBox(), `${width} open`).toEqual(closed);
    await page.keyboard.press('Escape');
    await expect(listOf(page)).toHaveCount(0);
    expect(await sheet.boundingBox(), `${width} closed again`).toEqual(closed);
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  }
});

test('with the mouse left on the field, the first option is the highlighted one, and Enter picks it', async ({ page }) => {
  await openPage(page, 390, 844);
  const field = fieldOf(page, 'clipped');
  await field.click();
  // A measure answers in a zero timer: held back, the list stays without its place for as long as the case looks.
  await page.evaluate(() => {
    const later = window.setTimeout.bind(window);
    const held: Array<() => void> = [];
    const hold = (run: () => void, ms?: number): number =>
      !ms && document.querySelector('[role="listbox"]') ? held.push(run) : later(run, ms);
    Object.assign(window, {
      setTimeout: hold,
      release: () => {
        Object.assign(window, { setTimeout: later });
        held.forEach((run) => run());
      },
    });
  });
  await page.keyboard.type('p');
  await expect(page.getByRole('option')).toHaveCount(5);
  await expect(listOf(page)).toHaveCSS('opacity', '0');
  const box = await field.boundingBox();
  const middle = [(box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2] as const;
  const under = await page.evaluate(([x, y]) => {
    const lies = ({ left, right, top, bottom }: DOMRect): boolean => left <= x && x <= right && top <= y && y <= bottom;
    return {
      rows: Array.from(document.querySelectorAll('[role="option"]')).filter((row) => lies(row.getBoundingClientRect())).length,
      takes: document.elementFromPoint(x, y)?.getAttribute('role'),
    };
  }, middle);
  // One row lies where the mouse is, and the field is what takes it.
  expect(under).toEqual({ rows: 1, takes: 'combobox' });
  await page.evaluate(() => (window as unknown as { release: () => void }).release());
  await expect(listOf(page)).toHaveCSS('opacity', '1');
  await expect(page.locator('[role="option"][aria-selected="true"]')).toHaveText('Pão de queijo');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('clipped-picked')).toHaveText('Escolhido: Pão de queijo');
});

test('the arrows keep the option under the cursor in view, and Enter picks it', async ({ page }) => {
  await openPage(page, 390, 700);
  await typeIn(page, 'many', 'produto');
  for (let step = 0; step < 30; step += 1) await page.keyboard.press('ArrowDown');
  const active = page.locator('[role="option"][aria-selected="true"]');
  await expect(active).toHaveText('Produto 31');
  // Under one pixel, not zero: the DOM rounds the row offsets the scroll is worked out from.
  await expect
    .poll(async () => {
      const [option, list] = [await active.boundingBox(), await listOf(page).boundingBox()];
      if (!option || !list) return Infinity;
      return Math.max(list.y - option.y, option.y + option.height - (list.y + list.height));
    })
    .toBeLessThan(1);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('many-picked')).toHaveText('Escolhido: Produto 31');
});

for (const { name, opens, id } of [
  { name: 'Dialog', opens: 'autocomplete-dialog-open', id: 'in-dialog' },
  { name: 'bottom sheet', opens: 'autocomplete-sheet-open', id: 'in-sheet' },
  { name: 'UsableModal', opens: 'autocomplete-usable-open', id: 'in-usable' },
  { name: 'Drawer', opens: 'autocomplete-drawer-open', id: 'in-drawer' },
]) {
  test(`in a ${name} the focus stays in the field, and Enter takes only what is highlighted`, async ({ page }) => {
    await openPage(page, 390, 800);
    await page.getByTestId(opens).click();
    const field = fieldOf(page, id);
    const picked = page.getByTestId(`${id}-picked`);
    await field.click();
    await field.evaluate((input) => {
      const moves: string[] = [];
      Object.assign(window, { moves });
      input.addEventListener('blur', () => moves.push('blur'));
      document.addEventListener('focusin', (event) => moves.push((event.target as Element).outerHTML.slice(0, 80)));
    });
    await page.keyboard.press('Enter');
    await expect(picked).toHaveText('Escolhido: ');

    await page.keyboard.type('p');
    const active = page.locator('[role="option"][aria-selected="true"]');
    await page.keyboard.press('ArrowDown');
    await expect(active).toHaveCount(1);
    const highlighted = (await active.textContent()) ?? '';
    await page.keyboard.press('Enter');
    await expect(picked).toHaveText(`Escolhido: ${highlighted}`);
    await expect(listOf(page)).toHaveCount(0);

    // Nothing is highlighted in a closed list: Enter leaves the text and the pick as they are.
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue(highlighted);

    await field.fill('');
    await page.keyboard.type('p');
    await page.getByRole('option', { name: 'Pastel de feira' }).click();
    await expect(picked).toHaveText('Escolhido: Pastel de feira');
    await page.keyboard.press('Enter');
    await expect(picked).toHaveText('Escolhido: Pastel de feira');

    await field.fill('');
    await page.keyboard.type('p');
    await expect(listOf(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(listOf(page)).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(picked).toHaveText('Escolhido: Pastel de feira');
    await expect(field).toHaveValue('p');
    expect(await page.evaluate(() => (window as unknown as { moves: string[] }).moves)).toEqual([]);
  });
}

for (const { at, block, side } of [
  { at: 'top', block: 'start', side: 'under' },
  { at: 'bottom', block: 'end', side: 'over' },
] as const) {
  test(`at the ${at} of a window whose document scrolls, the list is ${side} its field and goes with it`, async ({ page }) => {
    await openPage(page, 390, 700);
    // The gallery scrolls in a box of its own; a host page is as long as what it holds.
    await page.addStyleTag({
      content: 'html, body { height: auto !important; overflow: visible !important } #root { height: 2600px !important }',
    });
    const container = boxOf(page, 'many');
    await container.evaluate((element, edge) => element.scrollIntoView({ block: edge }), block);
    await fieldOf(page, 'many').click();
    await page.keyboard.type('p');
    const gap = async (): Promise<number> => {
      const [list, field] = [await listOf(page).boundingBox(), await container.boundingBox()];
      if (!list || !field || list.y < 0 || list.y + list.height > 700) return Infinity;
      return Math.abs(side === 'under' ? list.y - (field.y + field.height) : field.y - (list.y + list.height));
    };
    await expect.poll(gap).toBeLessThan(1);
    const top = async () => (await container.boundingBox())?.y;
    const before = await top();
    await page.mouse.move(380, 350);
    await page.mouse.wheel(0, side === 'under' ? -60 : 60);
    await expect.poll(top).not.toBe(before);
    await expect.poll(gap).toBeLessThan(1);
  });
}
