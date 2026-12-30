// @vitest-environment node
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, onTestFinished } from 'vitest';
import { builtinEnvironments } from 'vitest/environments';

import { Box } from './Box';

/** `divided`, `share` and `hideWhenEmpty` as a server sends them: written where there is no `document`, then read in a page before any script runs. */

const Nothing = (): null => null;

/** The markup in a page. The page is made after the render, so the styles are the ones a server writes. */
async function show(markup: () => React.JSX.Element): Promise<(id: string) => CSSStyleDeclaration> {
  expect(typeof document).toBe('undefined');
  const html = renderToStaticMarkup(markup());
  const page = await builtinEnvironments.jsdom.setup(globalThis, {});
  onTestFinished(() => page.teardown(globalThis));
  const body = document.createElement('main');
  body.innerHTML = html;
  document.body.append(body);
  return (id) => {
    const node = body.querySelector(`[data-testid="${id}"]`);
    if (node === null) throw new Error(`no ${id} in the markup`);
    return getComputedStyle(node);
  };
}

describe('Box (web): the group props in the markup of a server', () => {
  it('a rule before each drawn child but the first, whatever styles stand between them', async () => {
    const styleOf = await show(() => (
      <Box divided direction="column" dataTestId="box">
        <Box hideWhenEmpty dataTestId="empty"><Nothing /></Box>
        <Box p={1} dataTestId="a">a</Box><Box p={2} dataTestId="b">b</Box><Box p={3} dataTestId="c">c</Box>
      </Box>
    ));
    expect(document.querySelector('[data-testid="box"] > style')).not.toBeNull();
    expect(['a', 'b', 'c'].filter((id) => styleOf(id).borderTopStyle === 'solid')).toEqual(['b', 'c']);
    expect(styleOf('empty').display).toBe('none');
  });

  it('every child shares the room, and a box with one is drawn', async () => {
    const styleOf = await show(() => <Box hover={{ bg: 'hover' }} share="equal" hideWhenEmpty direction="row" dataTestId="box"><Box p={1} dataTestId="a">a</Box><Box p={2} dataTestId="b">b</Box></Box>);
    expect([styleOf('box').display, styleOf('a').flexGrow, styleOf('b').flexGrow]).toEqual(['flex', '1', '1']);
  });
});
