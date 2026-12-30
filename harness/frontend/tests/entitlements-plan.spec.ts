import { expect, type Locator, test } from '@playwright/test';

/**
 * `@12-apps/entitlements` driven end to end: the REAL `createWebEntitlements`
 * surface in the browser against the REAL `entitlementsRouter` mount in
 * harness/backend, through the same Vite proxy a production SPA uses.
 *
 * The seeded tenant is on the cheapest tier, which makes it the exact shape
 * the plan screen was written for — something IS withheld, so both ways the
 * screen could mislead a customer are reachable in one load: naming a tier
 * that would not fix the problem, and printing a raw plan key at them.
 */
test.beforeEach(async ({ request }) => {
  /* eslint-disable-next-line test-flakiness/no-unmocked-network --
     the unmocked network IS the subject: these cases prove the published
     packages work for a consumer reaching a real server. Same rationale as
     report-builder.spec.ts beside this file. */
  const response = await request.post('/__harness/reset');
  expect(response.status()).toBe(204);
});

test('the whole surface mounts from one factory call and names the plan commercially', async ({
  page,
  request,
}) => {
  await page.goto('#/entitlements-plan');

  await expect(page.getByTestId('plan-page')).toBeVisible();
  // The comparison is the page — the cards, the tenant's own marked.
  await expect(page.getByTestId('tier-cards')).toBeVisible();
  await expect(page.getByTestId('tier-badge-shorts')).toHaveText('SEU PLANO');
  await expect(page.getByTestId('plan-name')).toHaveText('Shorts');

  // The printed catalogue is the cheapest tier's canonical denial, and this is
  // the load-bearing claim: the screen names "Feature", the tier's COMMERCIAL
  // name from the pricing catalog — never the raw key.
  //
  // The sentence hangs off the GROUP rather than the row: the status band says
  // it once per tier, over every row that tier would lift, because a store on
  // a low tier was reading the same sentence on twenty-odd consecutive rows.
  // So the row assertion is MEMBERSHIP — this denial is under that tier — and
  // the wording assertion is on the heading that carries it.
  await expect(page.getByTestId('plan-upsell-plan-feature')).toContainText('Feature');
  await expect(
    page.getByTestId('plan-blocked-feature').getByTestId('plan-feature-catalogue.print'),
  ).toBeVisible();

  // And the endpoint itself, so a narrowing of the read guard fails here
  // rather than only in whatever the SPA happens to render.
  /* eslint-disable-next-line test-flakiness/no-unmocked-network -- see beforeEach */
  const plan = await request.get('/api/admin/harness/plan');
  expect(plan.status()).toBe(200);
});

test("the tenant's own switch earns the way back to it — never a sale", async ({ page }) => {
  await page.goto('#/entitlements-plan');

  const row = page.getByTestId('plan-feature-submissions.notes');
  await expect(row).toContainText('Desligado por você');
  // The useful thing to hand them is the screen holding the switch…
  await expect(page.getByTestId('plan-switch-submissions.notes')).toContainText(
    'Ajustes › Curadoria',
  );
  // …not an upgrade that would change nothing. Asserted as membership of the
  // UNGROUPED bucket rather than as the absence of a per-row test id: no tier
  // fixes this row, so no tier's heading may gather it. The absence check went
  // vacuous the moment the sentence moved off the row, and a test that cannot
  // fail is worse than none.
  await expect(
    page.getByTestId('plan-blocked-other').getByTestId('plan-feature-submissions.notes'),
  ).toBeVisible();
  await expect(page.getByTestId('plan-blocked-other')).not.toContainText('Disponível no plano');
});

test('the keyboard ring of a default link leaves the sentence above it alone', async ({ page }) => {
  await page.goto('#/entitlements-plan');
  const link = page.getByTestId('plan-switch-submissions.notes').getByRole('link');
  await expect(link).toBeVisible();
  await page.keyboard.press('Tab');
  await link.press('Shift'); // focuses it, as a keyboard does, and opens nothing

  const ring = await link.evaluate((one) => {
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(one);
    const above = document.createRange();
    above.selectNodeContents(one.parentElement!.previousElementSibling!);
    const top = one.getBoundingClientRect().top - Number.parseFloat(outlineWidth) - Number.parseFloat(outlineOffset);
    return { outlineStyle, gap: top - above.getBoundingClientRect().bottom };
  });
  // `auto`, the browser's own, is drawn round the link's room to press too, which no box measures.
  expect(ring.outlineStyle).toBe('solid');
  // A pixel of slack: how far a font's letters stand from its line's edge varies.
  expect(ring.gap).toBeGreaterThanOrEqual(-1);
});

/** What takes a press on a default link, in px, and the other controls its room to press lies on. */
const pressRoom = (link: Locator) =>
  link.evaluate((one) => {
    one.scrollIntoView({ block: 'center' });
    const room = one.lastElementChild!.getBoundingClientRect();
    // A dialog's link has nothing to do with the page behind the dialog.
    const around = one.closest('[role="dialog"]') ?? document.body;
    const covered = new Set<string>();
    let height = 0;
    for (let y = Math.ceil(room.top); y < room.bottom; y += 1) {
      for (const part of [0.05, 0.5, 0.95]) {
        const under = document.elementsFromPoint(room.left + room.width * part, y);
        if (part === 0.5 && one.contains(under[0] ?? null)) height += 1;
        const control = under.map((each) => each.closest('a, button')).find((each) => each !== null && each !== one && around.contains(each));
        if (control) covered.add(control.textContent ?? '');
      }
    }
    return { height, covered: [...covered] };
  });

for (const root of [16, 20, 32]) {
  test(`a default link keeps its room to press off the controls around it, at a font size of ${root} px`, async ({ page }) => {
    await page.goto('#/entitlements-plan');
    const inRow = page.getByTestId('plan-switch-submissions.notes').getByRole('link');
    await expect(inRow).toBeVisible();
    await page.addStyleTag({ content: `html { font-size: ${root}px !important; }` });
    const row = await pressRoom(inRow);
    expect(row.covered).toEqual([]);
    expect(row.height).toBeGreaterThanOrEqual(39); // 40, less a part of a pixel at each edge

    await page.getByTestId('page-locked-upsell').click();
    await expect(page.getByTestId('upsell-planos-link')).toBeVisible();
    const upsell = await pressRoom(page.getByTestId('upsell-planos-link'));
    expect(upsell.covered).toEqual([]);
    expect(upsell.height).toBeGreaterThanOrEqual(39);

    // A press just inside the button's lower edge is the button's.
    const ask = page.getByTestId('upsell-cta');
    const { width, height } = (await ask.boundingBox())!;
    await ask.click({ position: { x: width / 2, y: height - 2.5 } });
    await expect(page.getByTestId('upsell-request-sent')).toBeVisible();
  });
}

test('an outgrown quota says everything keeps working', async ({ page }) => {
  await page.goto('#/entitlements-plan');

  // Four curators held against Shorts' ceiling of three: the feature IS in
  // the plan, so neither "not included" nor a bare "included" is honest.
  const row = page.getByTestId('plan-feature-screeners.invited');
  await expect(row).toContainText('Seu plano inclui 3 e você tem 4');
  await expect(row).toContainText('Todos continuam ativos');
});

test('asking for a tier files ONE lead, and it survives a reload', async ({ page }) => {
  await page.goto('#/entitlements-plan');

  await page.getByTestId('tier-cta-feature').click();
  await expect(page.getByTestId('plan-request-open')).toBeVisible();
  // One conversation per tenant: the ask button is gone, not re-offered.
  await expect(page.getByTestId('tier-cta-feature')).toHaveCount(0);

  // A real server holds the lead — the banner is still there after a reload,
  // which is exactly what an in-browser fixture could never prove.
  await page.reload();
  await expect(page.getByTestId('plan-request-open')).toBeVisible();
  await expect(page.getByTestId('tier-cta-feature')).toHaveCount(0);
});

test('a plan-gated page locks in-shell and funnels into the upgrade prompt', async ({ page }) => {
  await page.goto('#/entitlements-plan');

  // The cheapest tier does not include the jury room, so the gated host area
  // renders the package's lock — chrome intact — instead of the page.
  const lock = page.getByTestId('page-locked');
  await expect(lock).toBeVisible();
  await expect(lock).toHaveAttribute('data-feature', 'jury.deliberation');
  await expect(page.getByTestId('jury-area')).toHaveCount(0);

  // "Saiba mais" raises the single upsell surface every trigger lands on.
  await page.getByTestId('page-locked-upsell').click();
  await expect(page.getByTestId('upsell-modal')).toBeVisible();
  // The pitch names the commercial tier, resolved from the pricing cards.
  await expect(page.getByTestId('upsell-plan-name')).toContainText('Feature');

  // The CTA files the same lead the plan screen files.
  await page.getByTestId('upsell-cta').click();
  await expect(page.getByTestId('upsell-request-sent')).toBeVisible();
});

test('a gated HOST endpoint answers 402 with the body the interceptor parses', async ({
  request,
}) => {
  /* eslint-disable-next-line test-flakiness/no-unmocked-network -- see beforeEach */
  const denial = await request.get('/api/admin/harness/jury-demo');
  expect(denial.status()).toBe(402);
  const body = (await denial.json()) as Record<string, unknown>;
  expect(body).toMatchObject({
    code: 'entitlement_required',
    feature: 'jury.deliberation',
    reason: 'not-entitled',
    requiredPlan: 'feature',
  });
});
