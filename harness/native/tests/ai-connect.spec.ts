import { expect, test, type Page } from '@playwright/test';

/**
 * FUT-7313: the connect flow of `@12-apps/mcp/react`, and the guided section of
 * `@12-apps/onboarding` it runs on, as Metro resolved them from the PUBLISHED
 * tarballs under the `react-native` condition, with nothing on the console.
 */
async function open(page: Page, query: string, ready: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`/?${query}`);
  await expect(page.getByTestId(ready)).toBeVisible();
  return errors;
}

/** Every step of both paths, and what says it was drawn. */
const STEPS = [
  ['', 'ai-landing'],
  ['&step=select', 'ai-host-select'],
  ['&step=copy', 'ai-copy-step'],
  ['&step=configure', 'ai-configure-step'],
  ['&step=connect', 'ai-connect-step'],
  ['&step=enable-dev-mode&host=chatgpt', 'ai-stage-enable-dev-mode'],
  ['&step=install', 'ai-install-step'],
  ['&step=confirm', 'ai-confirm-waiting'],
] as const;

for (const [width, mode] of [[320, 'light'], [390, 'dark'], [1280, 'light']] as const) {
  test(`every step of the connect flow fits a ${width} px screen, ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    for (const [query, id] of STEPS) {
      const errors = await open(page, `view=ai-connect&mode=${mode}${query}`, id);
      const box = await page.getByTestId(id).boundingBox();
      expect(box?.x ?? -1, id).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? Infinity), id).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `test-results/${id}-${width}-${mode}.png`, fullPage: true });
      expect(errors, id).toEqual([]);
    }
  });

  test(`the board keeps its controls inside the card at ${width} px, ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = await open(page, `view=ai-connect&step=done&mode=${mode}`, 'ai-onboarding-section');
    await page.getByRole('button', { name: 'Conectar IA' }).click();
    const card = await page.getByTestId('ai-status-claude').boundingBox();
    const button = await page.getByTestId('ai-status-disconnect-claude').boundingBox();
    expect((button?.x ?? 0) + (button?.width ?? Infinity)).toBeLessThanOrEqual((card?.x ?? 0) + (card?.width ?? 0));
    expect((card?.x ?? 0) + (card?.width ?? Infinity)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/ai-status-board-${width}-${mode}.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}

/** Doubles every text drawn, as a phone does whose font size is at its largest. */
const doubleText = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const texts = Array.from(document.querySelectorAll<HTMLElement>('[dir="auto"]'));
    const sizes = texts.map((one) => [getComputedStyle(one).fontSize, getComputedStyle(one).lineHeight].map(Number.parseFloat));
    texts.forEach((one, index) => {
      const [font = 0, line = 0] = sizes[index] ?? [];
      one.style.setProperty('font-size', `${font * 2}px`, 'important');
      one.style.setProperty('line-height', `${line * 2}px`, 'important');
    });
  });

for (const [query, id] of [
  ['view=ai-connect&step=copy', 'ai-copy-endpoint'],
  ['view=ai-connect&step=connect', 'ai-copy-prompt'],
  ['view=ai-connect&step=install', 'ai-install-open'],
  ['view=ai-connect&step=enable-dev-mode&host=chatgpt', 'ai-stage-link-enable-dev-mode'],
  ['view=guided-onboarding', 'guided-dev-reset'],
] as const) {
  test(`${id} keeps its whole label on a 320 px screen with the text doubled`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 900 });
    await open(page, query, id);
    await doubleText(page);
    const box = await page.getByTestId(id).boundingBox();
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(320);
    // How far a word runs past its box: an ellipsis leaves the cut words outside it. Read word by word,
    // because the space a wrapped line ends with hangs outside the box and cuts nothing.
    const over = await page.getByTestId(id).locator('[dir="auto"]').evaluateAll((all) =>
      all.flatMap((one) => {
        const texts = document.createTreeWalker(one, NodeFilter.SHOW_TEXT);
        const edge = one.getBoundingClientRect().right;
        const past: number[] = [];
        while (texts.nextNode()) {
          for (const { index, 0: word } of (texts.currentNode.textContent ?? '').matchAll(/\S+/g)) {
            const range = document.createRange();
            range.setStart(texts.currentNode, index);
            range.setEnd(texts.currentNode, index + word.length);
            past.push(range.getBoundingClientRect().right - edge);
          }
        }
        return past;
      }),
    );
    expect(over.length).toBeGreaterThan(0);
    expect(Math.max(...over)).toBeLessThanOrEqual(1);
  });
}

test('an owner walks from the landing to a connected assistant', async ({ page, context }) => {
  // The flow goes on once the address is copied, and a headless shell refuses that by default.
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = await open(page, 'view=ai-connect', 'ai-landing');
  await page.getByTestId('ai-landing-start').click();
  await page.getByTestId('ai-host-card-claude').click();
  await page.getByTestId('ai-copy-endpoint').click();
  await expect(page.getByTestId('ai-configure-step')).toBeVisible();
  // The numbers a device's screen writes itself, one beside each step.
  await expect(page.getByText('1.', { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('the wait ends when the host finds the connection', async ({ page }) => {
  await open(page, 'view=ai-connect&step=confirm', 'ai-confirm-waiting');
  await page.getByTestId('ai-confirm-retest').click();
  await expect(page.getByTestId('ai-confirm-connected')).toBeVisible();
});

test('an assistant is disconnected only after the question', async ({ page }) => {
  await open(page, 'view=ai-connect&step=done', 'ai-onboarding-section');
  await page.getByRole('button', { name: 'Conectar IA' }).click();
  await page.getByTestId('ai-status-disconnect-claude').click();
  await expect(page.getByRole('dialog')).toContainText('Claude');
  await page.getByTestId('ai-status-disconnect-confirm-claude-confirm-button').click();
  await expect(page.getByTestId('ai-status-connect-claude')).toBeVisible();
});

for (const [width, mode] of [[320, 'light'], [390, 'dark'], [1280, 'light']] as const) {
  test(`the guided section runs to its summary at ${width} px, ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = await open(page, `view=guided-onboarding&mode=${mode}`, 'section-guided-onboarding');
    await page.getByRole('button', { name: 'Começar' }).click();
    await expect(page.getByTestId('guided-step-connect')).toBeVisible();
    const box = await page.getByTestId('guided-step-connect').boundingBox();
    expect((box?.x ?? 0) + (box?.width ?? Infinity)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/guided-onboarding-${width}-${mode}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Concluir' }).click();
    await expect(page.getByText('Pagamentos conectados')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
