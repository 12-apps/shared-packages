import { expect, test, type Page } from '@playwright/test';

/** The right edge of the widest thing drawn. */
const rightEdge = (page: Page): Promise<number> =>
  page.locator('body *').evaluateAll((all) => Math.max(...all.map((one) => one.getBoundingClientRect().right)));

const open = async (page: Page, width: number, query = ''): Promise<void> => {
  await page.setViewportSize({ width, height: 844 });
  await page.goto(`/?view=entitlements${query}`);
};

const note = (page: Page) => page.getByTestId('entitlements-note');

/** Doubles every text drawn so far, once each, as a phone does whose font size is at its largest. */
const doubleText = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const fresh = Array.from(document.querySelectorAll<HTMLElement>('[dir="auto"], [dir="auto"] span')).filter((one) => !one.dataset.doubled);
    const sizes = fresh.map((one) => {
      const { fontSize, lineHeight } = getComputedStyle(one);
      return { font: Number.parseFloat(fontSize) * 2, line: Number.parseFloat(lineHeight) * 2 };
    });
    fresh.forEach((one, index) => {
      const { font, line } = sizes[index]!;
      one.dataset.doubled = 'yes';
      one.style.setProperty('font-size', `${String(font)}px`, 'important');
      if (!Number.isNaN(line)) one.style.setProperty('line-height', `${String(line)}px`, 'important');
    });
  });

/** The pairs of texts in `testId` drawn over one another, by what they say. */
const overlaps = (page: Page, testId: string): Promise<string[]> =>
  page.getByTestId(testId).evaluate((row) => {
    const texts = Array.from(row.querySelectorAll('*')).filter((one) => Array.from(one.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()));
    const drawn = texts.map((one) => {
      const range = document.createRange();
      range.selectNodeContents(one);
      return { words: one.textContent ?? '', box: range.getBoundingClientRect() };
    });
    return drawn.flatMap((a, index) =>
      drawn
        .slice(index + 1)
        .filter((b) => a.box.left < b.box.right - 1 && b.box.left < a.box.right - 1 && a.box.top < b.box.bottom - 1 && b.box.top < a.box.bottom - 1)
        .map((b) => `${a.words} / ${b.words}`),
    );
  });

/** The height a finger can press of the link in `testId`, or of the link it names: what else lies over it takes the press. */
const pressHeight = async (page: Page, testId: string): Promise<number> => {
  const named = page.getByTestId(testId);
  const link = (await named.getAttribute('role')) === 'link' ? named : named.getByRole('link');
  return link.evaluate((one) => {
    one.scrollIntoView({ block: 'center' });
    const box = one.getBoundingClientRect();
    const takes = (y: number): boolean => one.contains(document.elementFromPoint(box.left + box.width / 2, y));
    let [top, bottom] = [box.top + box.height / 2, box.top + box.height / 2];
    while (takes(top - 0.5)) top -= 0.5;
    while (takes(bottom + 0.5)) bottom += 0.5;
    return bottom - top + 0.5; // the last half pixel may lie across the edge
  });
};

/** How far, in px, the room to press of the second link of the summary reaches into the first one's. */
const sharedRoom = (page: Page): Promise<number> =>
  page.getByTestId('plan-summary').evaluate((summary) => {
    const [a, b] = Array.from(summary.querySelectorAll('[role=link], a')).map((link) => link.lastElementChild!.getBoundingClientRect());
    const wide = Math.min(a!.right, b!.right) - Math.max(a!.left, b!.left);
    const high = Math.min(a!.bottom, b!.bottom) - Math.max(a!.top, b!.top);
    return Math.max(0, Math.min(wide, high));
  });

/** The plan surface on the native build: the page, its summary, the upsell, the comparison and the page lock. */
for (const width of [320, 390]) {
  test(`asks for a plan from its card at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width);
    await expect(page.getByTestId('tier-card-keeper')).toBeVisible();
    await testInfo.attach('page', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('tier-cta-coast').click();
    await expect(page.getByTestId('plan-request-open')).toContainText('station');
    await expect(page.getByTestId('plan-request-open')).toBeInViewport({ ratio: 1 });
  });

  test(`says that an ask was refused at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&state=refused');
    await page.getByTestId('tier-cta-coast').click();
    await expect(page.getByTestId('plan-request-error')).toContainText('The server is busy.');
    await expect(page.getByTestId('plan-request-error')).toBeInViewport({ ratio: 1 });
    await testInfo.attach('refused', { body: await page.screenshot(), contentType: 'image/png' });
  });

  test(`follows its links through the router at ${String(width)} px`, async ({ page }) => {
    await open(page, width);
    await page.getByTestId('plan-status-toggle').click(); // with a row right under the link's
    expect(await pressHeight(page, 'plan-switch-fog.horn')).toBeGreaterThanOrEqual(40);
    await page.getByTestId('plan-switch-fog.horn').getByRole('link').click();
    await expect(note(page)).toHaveText('went to /settings/horn');
    await open(page, width, '&screen=summary');
    for (const id of ['plan-summary-plans', 'plan-summary-features']) {
      expect(await pressHeight(page, id)).toBeGreaterThanOrEqual(40);
      await page.getByTestId(id).getByRole('link').click({ trial: true });
    }
    await page.getByTestId('plan-summary-features').getByRole('link').click();
    await expect(note(page)).toHaveText('went to /plans/features');
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
  });

  test(`sells the plan a locked page needs at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=locked');
    await expect(page.getByTestId('page-locked')).toBeVisible();
    await page.getByTestId('page-locked-upsell').click();
    await expect(page.getByTestId('upsell-plan-name')).toContainText('Station');
    await testInfo.attach('upsell', { body: await page.screenshot(), contentType: 'image/png' });
    await page.getByTestId('upsell-cta').click();
    await expect(page.getByTestId('upsell-request-sent')).toContainText('Station');
    expect(await pressHeight(page, 'upsell-planos-link')).toBeGreaterThanOrEqual(40);
    await page.getByTestId('upsell-planos-link').click();
    await expect(page.getByTestId('upsell-modal')).toBeHidden();
    await expect(note(page)).toHaveText('went to /plans');
  });

  test(`compares the plans in a dialog at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width, '&screen=summary');
    await page.getByTestId('raise-compare').click();
    const dialog = page.getByTestId('plan-compare-modal');
    await expect(dialog).toContainText('Relief schedule with swaps between keepers');
    await testInfo.attach('comparison', { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
    await page.getByTestId('plan-compare-all-plans').click();
    await expect(dialog).toBeHidden();
    await expect(note(page)).toHaveText('went to /plans');
  });
}

test('keeps the press areas of two wrapped links apart, with the text doubled', async ({ page }) => {
  await open(page, 320, '&screen=summary');
  await expect(page.getByTestId('plan-summary-features')).toBeVisible();
  await doubleText(page);
  const tops = await Promise.all(['plan-summary-plans', 'plan-summary-features'].map((id) => page.getByTestId(id).boundingBox()));
  expect(tops[1]!.y).toBeGreaterThan(tops[0]!.y + tops[0]!.height); // on two lines, or this proves nothing
  expect(await sharedRoom(page)).toBeLessThan(0.5); // they touch, on a fraction of a pixel
});

test('gives the cards of a row one height', async ({ page }) => {
  await open(page, 1280);
  await expect(page.getByTestId('tier-card-coast')).toBeVisible();
  const boxes = await Promise.all(['keeper', 'station', 'coast'].map((key) => page.getByTestId(`tier-card-${key}`).boundingBox()));
  expect(new Set(boxes.map((box) => Math.round(box!.y))).size).toBe(1);
  expect(new Set(boxes.map((box) => Math.round(box!.height))).size).toBe(1);
});

for (const width of [320, 360, 390]) {
  test(`keeps a feature's name, limit and chip apart with the text doubled at ${String(width)} px`, async ({ page }, testInfo) => {
    await open(page, width);
    await page.getByTestId('plan-status-toggle').click();
    await expect(page.getByTestId('plan-feature-watch.log')).toBeVisible();
    await doubleText(page);
    await testInfo.attach('doubled-names', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    for (const feature of ['watch.log', 'fog.horn', 'watch.relief', 'watch.radio', 'watch.roster']) {
      expect(await overlaps(page, `plan-feature-${feature}`)).toEqual([]);
    }
    expect(await rightEdge(page)).toBeLessThanOrEqual(width);
  });
}

test('keeps every word inside the page with the text doubled at 320 px', async ({ page }, testInfo) => {
  const holds = async (name: string, buttons: readonly string[]): Promise<void> => {
    await doubleText(page);
    await testInfo.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
    expect(await rightEdge(page)).toBeLessThanOrEqual(320);
    for (const button of buttons) await page.getByTestId(button).click({ trial: true });
  };
  await open(page, 320);
  await expect(page.getByTestId('tier-card-coast')).toBeVisible();
  await holds('doubled-page', ['tier-cta-station', 'plan-status-toggle']);
  await page.getByTestId('plan-status-toggle').click();
  await expect(page.getByTestId('plan-feature-watch.log')).toBeVisible();
  await holds('doubled-status', ['plan-status-toggle']);
  await open(page, 320, '&screen=summary');
  await expect(page.getByTestId('plan-summary-features')).toBeVisible();
  await holds('doubled-summary', []);
  await open(page, 320, '&screen=locked');
  await expect(page.getByTestId('page-locked')).toBeVisible();
  await holds('doubled-locked', ['page-locked-upsell']);
  await page.getByTestId('page-locked-upsell').click();
  await expect(page.getByTestId('upsell-plan-name')).toBeVisible();
  await holds('doubled-upsell', ['upsell-cta', 'upsell-planos-link']);
});
