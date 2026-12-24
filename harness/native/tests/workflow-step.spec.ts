import { expect, test, type Page } from '@playwright/test';

/**
 * The published native `WorkflowStep`, rendered through react-native-web: a
 * progressbar whose indicators are buttons a browser presses with a click,
 * Enter or Space, a disabled step out of reach, and titles cut to their own
 * step's box at 320px and 390px.
 */
async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByTestId('section-workflow-step')).toBeVisible();
}

test.describe('the native WorkflowStep', () => {
  test('says where the workflow is, and moves there on a click, Enter or Space', async ({ page }) => {
    await open(page);
    const bar = page.getByTestId('workflow');
    await expect(bar).toHaveAttribute('role', 'progressbar');
    await expect(bar).toHaveAttribute('aria-valuetext', 'Step 2 of 4: Pedido');
    await expect(page.getByTestId('workflow-indicator-1')).toHaveAttribute('aria-current', 'step');

    await page.getByTestId('workflow-indicator-3').click();
    await expect(bar).toHaveAttribute('aria-valuenow', '3');

    await page.getByTestId('workflow-indicator-0').press('Enter');
    await expect(bar).toHaveAttribute('aria-valuenow', '0');

    await page.getByTestId('workflow-indicator-1').press(' ');
    await expect(bar).toHaveAttribute('aria-valuenow', '1');
    await expect(page.getByTestId('workflow-indicator-1')).toHaveAttribute('aria-current', 'step');
  });

  test('keeps a disabled step out of the tab order and out of reach', async ({ page }) => {
    await open(page);
    const disabled = page.getByTestId('workflow-indicator-2');
    await expect(disabled).toBeDisabled();
    await page.getByTestId('workflow-indicator-1').press('Tab');
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(page.getByTestId('workflow-indicator-3')).toBeFocused();
    await disabled.click({ force: true });
    await expect(page.getByTestId('workflow')).toHaveAttribute('aria-valuenow', '1');
  });

  test('draws the ring only for a keyboard focus', async ({ page }) => {
    await open(page);
    const first = page.getByTestId('workflow-indicator-0');
    await first.click();
    await expect(first).toHaveCSS('outline-width', '0px');
    await page.getByTestId('workflow-indicator-1').press('Shift+Tab');
    // eslint-disable-next-line test-flakiness/no-focus-check -- Playwright's auto-retrying toBeFocused() IS the recommended form; the rule flags the matcher itself.
    await expect(first).toBeFocused();
    await expect(first).toHaveCSS('outline-width', '2px');
  });

  test('keeps its text inside a 320px phone, with no sideways scroll', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await open(page);
    const section = page.getByTestId('section-workflow-step');
    await section.scrollIntoViewIfNeeded();
    for (const id of ['workflow', 'workflow-vertical']) {
      const box = await page.getByTestId(id).boundingBox();
      expect(box && box.x + box.width).toBeLessThanOrEqual(320);
      // eslint-disable-next-line test-flakiness/no-viewport-dependent -- the point: nothing overflows the width under test, which the test itself sets.
      expect(await page.getByTestId(id).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    }
    await expect(page.getByTestId('workflow-vertical')).toHaveAttribute('aria-valuenow', '2');
    await section.screenshot({ path: 'test-results/utility-workflow-step.png' });
  });

  for (const width of [320, 390]) {
    test(`draws no title over an indicator or a rule at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await open(page);
      await page.getByTestId('section-workflow-step').scrollIntoViewIfNeeded();
      const overlaps = await page.getByTestId('workflow').evaluate((bar) => {
        const boxOf = (el: Element) => el.getBoundingClientRect();
        const pick = (kind: string) => Array.from(bar.querySelectorAll(`[data-testid^="workflow-${kind}-"]`));
        const titles = pick('content').map((content) => content.firstElementChild!);
        const marks = [...pick('indicator'), ...pick('connector')];
        const hits: string[] = [];
        for (const title of titles) {
          const t = boxOf(title);
          for (const mark of marks) {
            const m = boxOf(mark);
            if (t.left < m.right && m.left < t.right && t.top < m.bottom && m.top < t.bottom) hits.push(`${title.textContent} over ${mark.getAttribute('data-testid')}`);
          }
        }
        return { hits, titles: titles.length, marks: marks.length };
      });
      expect(overlaps).toEqual({ hits: [], titles: 4, marks: 7 });
    });
  }
});
