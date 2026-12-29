import assert from 'node:assert/strict';

import type { Page } from 'playwright';

type Edge = 'bottom' | 'top';
type Layer = { name: string; edge: Edge };

/**
 * Unlike each other and unlike any margin, so one edge read for the other
 * cannot pass. No side inset: it would resize the `screen` layers' content,
 * and they would be measured again for that.
 */
const INSETS = { top: 47, bottom: 34 };
/** Each layer's content, and its `margin={1.5}`, in px. */
const CONTENT = 80;
const MARGIN = 12;
/** The docked bar the `-docked` layer stands on, less the bar's own safe area, in px. */
const BAR = 52;

const line = (name: string, covered: number, reported: number): string => `${name} covers ${covered}, reported ${reported}`;

/** What each layer covers from its edge of the window, and the height it last reported: one line each. */
const read = async (page: Page, layers: Layer[]): Promise<string> => {
  const readings = await page.evaluate((all) => {
    const find = (id: string): Element => {
      const element = document.querySelector(`[data-testid="${id}"]`);
      if (!element) throw new Error(`no [data-testid="${id}"]`);
      return element;
    };
    return all.map(({ name, edge }) => {
      const box = find(name).getBoundingClientRect();
      const covered = edge === 'bottom' ? document.documentElement.clientHeight - box.top : box.bottom;
      return { name, covered: Math.round(covered), reported: Math.round(Number(find(`${name}-reported`).textContent)) };
    });
  }, layers);
  return readings.map(({ name, covered, reported }) => line(name, covered, reported)).join('\n');
};

const roomOf = (page: Page, edge: Edge): Promise<number> =>
  page.evaluate(
    (side) => Math.round(Number.parseFloat(document.documentElement.style.getPropertyValue(`--ui-fixed-layer-${side}`))),
    edge,
  );

/** Waits for the layers to be told, then checks each number, so a failure names the layer and both heights. */
async function assertFollowed(page: Page, layers: Layer[], insets: Record<Edge, number>): Promise<void> {
  const wanted = layers.map(({ name, edge }) => {
    // On the bar, which holds the inset: the layer is moved by it, and no taller.
    if (name.endsWith('-docked')) return line(name, BAR + insets[edge] + CONTENT, CONTENT);
    const height = CONTENT + insets[edge] + (name.endsWith('-margin') ? MARGIN : 0);
    return line(name, height, height);
  }).join('\n');
  const deadline = Date.now() + 5000;
  let now = await read(page, layers);
  while (now !== wanted && Date.now() < deadline) {
    // eslint-disable-next-line no-await-in-loop -- polling: each read follows the last
    await page.waitForTimeout(50);
    // eslint-disable-next-line no-await-in-loop -- see above
    now = await read(page, layers);
  }
  assert.equal(now, wanted);
  for (const edge of ['bottom', 'top'] as const) {
    // eslint-disable-next-line no-await-in-loop -- two reads of one page
    assert.equal(await roomOf(page, edge), CONTENT + insets[edge] + MARGIN, `the ${edge} room`);
  }
}

/**
 * Changes the safe-area insets under the shown layers, as a rotation or a
 * browser bar does, and back. Only the DevTools protocol can: no script in the
 * page sets `env()`. Selected by `parameters.safeAreaChange`.
 */
export async function runSafeAreaChange(page: Page, layers: Layer[]): Promise<void> {
  const session = await page.context().newCDPSession(page);
  try {
    await assertFollowed(page, layers, { top: 0, bottom: 0 });
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: INSETS });
    await assertFollowed(page, layers, INSETS);
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
    await assertFollowed(page, layers, { top: 0, bottom: 0 });
  } finally {
    // The runner plays a whole file in one page: the next story starts with no inset.
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
    await session.detach();
  }
}
