import assert from 'node:assert/strict';

import type { Page } from 'playwright';

type Named = { testId: string; name: string; description: string };

// Compared as text: the runner's page hands back arrays of another realm, which a deep equal refuses.
const line = ({ testId, name, description }: Named): string => `${testId}: name "${name}", description "${description}"`;

/**
 * What the browser hands a screen reader for each element, its name and its
 * description. Only the DevTools protocol can say: no script in the page reads
 * the accessibility tree, and jsdom works a description out its own way.
 * Selected by `parameters.accessibleNames`.
 */
export async function runAccessibleNames(page: Page, wanted: Named[]): Promise<void> {
  const session = await page.context().newCDPSession(page);
  try {
    const { root } = await session.send('DOM.getDocument');
    const found = await Promise.all(
      wanted.map(async ({ testId }) => {
        const { nodeId } = await session.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-testid="${testId}"]` });
        assert.ok(nodeId, `no [data-testid="${testId}"]`);
        const { nodes } = await session.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
        return line({ testId, name: nodes[0]?.name?.value ?? '', description: nodes[0]?.description?.value ?? '' });
      }),
    );
    assert.equal(found.join('\n'), wanted.map(line).join('\n'));
  } finally {
    await session.detach();
  }
}
