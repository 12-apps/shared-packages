import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * WHAT THE BROWSER PAINTED, IN NUMBERS — the form batch.
 *
 * Read off the react-native-web render of the PUBLISHED native build and
 * compared with the tables the web MUI build reads (`Input.metrics.ts`,
 * `Select.metrics.ts`, `Switch.metrics.ts`, `Checkbox.metrics.ts`,
 * `Slider.metrics.ts`).
 *
 * The interaction tests pin the CONTRACT as well as the paint: a native
 * `Switch` and `Checkbox` call `onChange(event, checked)` with
 * `event.target.checked`, and a native `Select` calls `onChange(event, option)`
 * with `event.target.value` — the shapes MUI hands a web screen, so a screen
 * written against the web keeps working when it is bundled by Metro.
 *
 * The test ids are the WEB's, exactly: only the `<input>` is named on both
 * renderers, so an `Input`'s label and helper are found by their text, while
 * `Switch` and `Checkbox` do name their container and helper.
 */
const SWITCH_SIZES = {
  xs: { width: 34, height: 18 },
  sm: { width: 42, height: 22 },
  md: { width: 50, height: 26 },
  lg: { width: 58, height: 30 },
  xl: { width: 66, height: 34 },
} as const;

const SLIDER_RAILS = { xs: 4, sm: 6, md: 8, lg: 10, xl: 12 } as const;

const DANGER = 'rgb(211, 47, 47)';

const px = async (locator: Locator, property: string): Promise<number> =>
  Number.parseFloat(await locator.evaluate((el, prop) => getComputedStyle(el).getPropertyValue(prop), property));

/** Presses on the middle of `target` and carries the pointer `share` of the rail along it. */
async function dragBy(page: Page, target: Locator, share: number, rail: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const [from, along] = [await target.boundingBox(), await rail.boundingBox()];
  if (!from || !along) throw new Error('the slider is not on the page');
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + share * along.width, y, { steps: 8 });
  await page.mouse.up();
}

async function openGallery(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('gallery')).toBeVisible();
}

test.describe('the form components of the native build', () => {
  test('renders every form section', async ({ page }) => {
    await openGallery(page);
    for (const section of ['section-input', 'section-select', 'section-toggles', 'section-slider']) {
      await expect(page.getByTestId(section)).toBeVisible();
    }
    await page.getByTestId('section-input').screenshot({ path: 'test-results/form-input.png' });
    await page.getByTestId('section-select').screenshot({ path: 'test-results/form-select.png' });
    await page.getByTestId('section-toggles').screenshot({ path: 'test-results/form-toggles.png' });
    await page.getByTestId('section-slider').screenshot({ path: 'test-results/form-slider.png' });
  });

  test('Input takes what is typed and shows its label and helper', async ({ page }) => {
    await openGallery(page);
    const field = page.getByTestId('input-basic');
    await field.fill('Thompson');
    await expect(page.getByTestId('input-basic-value')).toHaveText('Valor: Thompson');
    // Neither renderer names the helper line, so it is found by its words.
    const helper = page.getByTestId('section-input').getByText('Campo obrigatório');
    await expect(helper).toBeVisible();
    await expect(helper).toHaveCSS('color', DANGER);
    await expect(page.getByTestId('input-disabled')).toBeDisabled();
  });

  test('Input insets its value by the same total the web pads it', async ({ page }) => {
    await openGallery(page);
    // The web draws the outline on a sibling fieldset, so MUI's padding is the
    // whole inset. React Native has one box, so the border eats into it and the
    // padding gives that width back — border + padding is the web's number.
    const inset = async (testId: string): Promise<number> =>
      page.getByTestId(testId).evaluate((el) => {
        const own = Number.parseFloat(getComputedStyle(el).paddingTop);
        const field = el.parentElement;
        const edge = field ? Number.parseFloat(getComputedStyle(field).borderTopWidth) : 0;
        return own + edge;
      });
    // Each size centres the 23px line in the theme's field height for it:
    // (32 | 40 | 48 | 56 − 23) / 2.
    expect(await inset('input-size-xs')).toBe(4.5);
    expect(await inset('input-size-md')).toBe(8.5);
    expect(await inset('input-size-lg')).toBe(12.5);
    expect(await inset('input-size-xl')).toBe(16.5);
    // And the padding alone is that inset less the resting 1px outline.
    expect(await px(page.getByTestId('input-size-xs'), 'padding-top')).toBe(3.5);
  });

  test('Select opens, picks, and reports through event.target.value', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('select-uf-value')).toHaveText('Escolhido: ');
    await page.getByTestId('select-uf-select').click();
    const option = page.getByTestId('select-uf-option-rj');
    await expect(option).toBeVisible();
    expect(await px(option, 'min-height')).toBe(48);
    await option.click();
    await expect(page.getByTestId('select-uf-value')).toHaveText('Escolhido: rj');
    await expect(page.getByTestId('select-uf-select')).toContainText('Rio de Janeiro');
  });

  test('Select refuses a disabled option and a disabled field', async ({ page }) => {
    await openGallery(page);
    await page.getByTestId('select-uf-select').click();
    const disabled = page.getByTestId('select-uf-option-mg');
    await expect(disabled).toHaveAttribute('aria-disabled', 'true');
    await disabled.click({ force: true });
    await expect(page.getByTestId('select-uf-value')).not.toHaveText('Escolhido: mg');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('select-disabled-select')).toHaveAttribute('aria-disabled', 'true');
  });

  test('MenuSelect is the same menu from its own entry, named by its aria-label', async ({ page }) => {
    await openGallery(page);
    const trigger = page.getByRole('combobox', { name: 'Estado da entrega' });
    await trigger.click();
    await page.getByTestId('menu-select-uf-option-rj').click();
    await expect(trigger).toContainText('Rio de Janeiro');
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  test('PickerSheet rises from the bottom, finds with no accent, and reports the pick', async ({ page }) => {
    await openGallery(page);
    await page.getByTestId('picker-sheet-open').click();
    const sheet = page.getByRole('dialog', { name: 'Categoria' });
    await expect(sheet).toBeVisible();
    // 420px is under the 480px breakpoint: the full width, on the window's lower edge.
    await expect
      .poll(async () => {
        const box = await page.getByTestId('picker-sheet').boundingBox();
        return box && { x: box.x, width: box.width, bottom: Math.round(box.y + box.height) };
      })
      .toEqual({ x: 0, width: 420, bottom: 900 });
    await page.getByRole('combobox', { name: 'Buscar categoria' }).fill('acai');
    await expect(sheet.getByRole('option')).toHaveCount(1);
    await page.getByTestId('picker-sheet-item-acai').click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId('picker-sheet-value')).toHaveText('Escolhida: acai');
  });

  test('Switch draws each size’s track and toggles through onChange(event, checked)', async ({ page }) => {
    await openGallery(page);
    // The pressable IS the track: its box is the geometry table's width and height.
    for (const [size, metrics] of Object.entries(SWITCH_SIZES)) {
      const track = page.getByTestId(`switch-size-${size}`);
      const box = await track.boundingBox();
      expect(box?.width, size).toBe(metrics.width);
      expect(box?.height, size).toBe(metrics.height);
    }
    await expect(page.getByTestId('switch-basic-value')).toHaveText('Ligado: não');
    await page.getByTestId('switch-basic').click();
    await expect(page.getByTestId('switch-basic-value')).toHaveText('Ligado: sim');
    await expect(page.getByTestId('switch-basic')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('switch-disabled')).toHaveAttribute('aria-disabled', 'true');
  });

  test('Checkbox ticks, goes indeterminate, and keeps MUI’s 9px hit padding', async ({ page }) => {
    await openGallery(page);
    await expect(page.getByTestId('checkbox-basic-value')).toHaveText('Aceito: não');
    await page.getByTestId('checkbox-basic').click();
    await expect(page.getByTestId('checkbox-basic-value')).toHaveText('Aceito: sim');
    await expect(page.getByTestId('checkbox-basic')).toHaveAttribute('aria-checked', 'true');
    await expect(page.getByTestId('checkbox-indeterminate')).toHaveAttribute('aria-checked', 'mixed');
    expect(await px(page.getByTestId('checkbox-basic'), 'padding-top')).toBe(9);
    await expect(page.getByTestId('checkbox-error-helper')).toHaveText('Obrigatório');
    await expect(page.getByTestId('checkbox-disabled')).toHaveAttribute('aria-disabled', 'true');
  });

  test('Slider draws each size’s track, and a thumb a finger can hit', async ({ page }) => {
    await openGallery(page);
    for (const [size, height] of Object.entries(SLIDER_RAILS)) {
      expect(await px(page.getByTestId(`slider-size-${size}-track`), 'height'), size).toBe(height);
      const thumb = await page.getByTestId(`slider-size-${size}-thumb`).boundingBox();
      expect(thumb?.width, size).toBe(44);
      expect(thumb?.height, size).toBe(44);
    }
  });

  test('Slider follows a drag, a tap and a key through onChange(event, value)', async ({ page }) => {
    await openGallery(page);
    const thumb = page.getByTestId('slider-basic-thumb');
    const rail = page.getByTestId('slider-basic-slider');
    await expect(thumb).toHaveAttribute('aria-valuenow', '50');
    await dragBy(page, thumb, 0.25, rail);
    await expect(thumb).toHaveAttribute('aria-valuenow', '75');
    await expect(page.getByTestId('slider-basic-value-label')).toHaveText('75%');
    const width = (await rail.boundingBox())?.width ?? 0;
    await rail.click({ position: { x: width * 0.1, y: 22 } });
    await expect(thumb).toHaveAttribute('aria-valuenow', '10');
    await thumb.press('ArrowRight');
    await expect(thumb).toHaveAttribute('aria-valuenow', '11');
  });

  test('Slider moves one end of a range, and nothing while disabled', async ({ page }) => {
    await openGallery(page);
    const lowest = page.getByRole('slider', { name: 'Preço mínimo' });
    await dragBy(page, lowest, 0.2, page.getByTestId('slider-range-slider'));
    await expect(page.getByTestId('slider-range-text')).toHaveText('Faixa: 40 a 80');
    const disabled = page.getByTestId('slider-disabled-thumb');
    await dragBy(page, disabled, 0.2, page.getByTestId('slider-disabled-slider'));
    await expect(disabled).toHaveAttribute('aria-valuenow', '30');
    await expect(disabled).toHaveAttribute('aria-disabled', 'true');
  });

  test('a disabled control never fires its handler', async ({ page }) => {
    await openGallery(page);
    const counter = page.getByTestId('button-counter-value');
    const before = await counter.textContent();
    await page.getByTestId('switch-disabled').click({ force: true });
    await expect(counter).toHaveText(before ?? '');
  });
});
