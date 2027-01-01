// @vitest-environment jsdom
/**
 * The default link in a browser, as the page gets it: its elements and every
 * style rule they name. The press layer is marked for a device (FUT-9595), and
 * a browser is given nothing for that: the link is read against the same link
 * written as it was before the mark.
 */
import { Box } from '@12-apps/ui/layout/Box';
import { BoxLink } from '@12-apps/ui/layout/BoxLink';
import { Text } from '@12-apps/ui/typography/Text';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { linkTarget } from '../link-target';
import { SurfaceLink } from '../surface-link';
import type { ResolvedWebConfig } from '../web-config';

const CONFIG = { LinkComponent: undefined } as ResolvedWebConfig;
const ROOM = { sm: { top: 'px(-16)', bottom: 'px(-8)' }, md: { top: 'px(-8)', bottom: 'px(-8)' } } as const;

afterEach(cleanup);

/** Every rule on the page that one of the link's own classes selects, in the order written. */
function rulesOf(link: Element): string[] {
  const classes = [link, ...link.querySelectorAll('*')].flatMap((node) => [...node.classList]);
  return [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .map((rule) => rule.cssText)
    .filter((text) => classes.some((name) => text.includes(`.${name}`)));
}

/** The one link on the page: what it is made of, the rules it names, and the look of its press layer. */
function read(page: ReactElement) {
  render(page);
  const link = screen.getByRole('link');
  const layer = link.lastElementChild as HTMLElement;
  const { position, top, bottom, left, right } = getComputedStyle(layer);
  const found = { html: link.outerHTML, rules: rulesOf(link), layer: { position, top, bottom, left, right }, marks: layer.attributes.length };
  cleanup();
  return found;
}

/** The default link as it was written before the press layer was marked. */
const before = (size: 'sm' | 'md') => (
  <BoxLink underline="none" position="relative" focusRing={{ width: 2, offset: 0 }} {...linkTarget('/acme/plans')}>
    <Text as="span" size={size} color="primary" underline>
      See every plan
    </Text>
    <Box position="absolute" {...ROOM[size]} left={0} right={0} />
  </BoxLink>
);

const now = (size: 'sm' | 'md') => (
  <SurfaceLink config={CONFIG} size={size} to="/acme/plans">
    See every plan
  </SurfaceLink>
);

describe.each([
  ['sm', '-16px', '-8px'],
  ['md', '-8px', '-8px'],
] as const)('the default %s link in a browser', (size, top, bottom) => {
  it('is the elements and the style rules it was before the mark', () => {
    const drawn = read(now(size));
    const was = read(before(size));
    expect(drawn.html).toBe(was.html);
    expect(drawn.rules).toEqual(was.rules);
    expect(drawn.rules.some((rule) => rule.includes(':focus-visible') && rule.includes('outline-width: 2px'))).toBe(true);
  });

  it(`keeps its press layer ${top} over the words and ${bottom} under, edge to edge`, () => {
    expect(read(now(size)).layer).toEqual({ position: 'absolute', top, bottom, left: '0rem', right: '0rem' });
  });

  it('hands the browser no mark of the press layer', () => {
    const drawn = read(now(size));
    expect(drawn.html.toLowerCase()).not.toContain('presslayer');
    // The layer's class, and nothing else.
    expect(drawn.marks).toBe(1);
  });
});
