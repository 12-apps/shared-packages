/** The two menus a web `SectionNav` opens over the page read at the number the theme declares (FUT-8241). */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { MENU, navWith, rail } from './section-nav-menus.cases';
import { SETTINGS } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { pageIn, readingsUnder, type State } from '../../../../test-utils/__tests__/painted-words';

const STATES: readonly (readonly State[])[] = [[], ['hover'], ['focus-visible'], ['hover', 'active']];
const MENUS = [
  ['the sheet of a bar', navWith({ layout: 'bar', more: MENU }), 'section-nav-more', 'section-nav-more-sheet'],
  ['the create menu of a rail', rail({ more: undefined }), 'section-nav-primary', 'section-nav-primary-menu'],
] as const;

describe.each(SETTINGS)('$name', ({ theme, text, nonText }) => {
  afterEach(cleanup);

  it.each(MENUS)('%s reads at rest, hovered, focused and pressed', (_, nav, opener, opened) => {
    render(webShell.wrap(theme, nav));
    fireEvent.click(screen.getByTestId(opener));
    const root = screen.getByTestId(opened);
    const page = { ground: theme.palette.background.default, ink: theme.palette.text.primary };
    const rows = STATES.flatMap((states) => readingsUnder(root, page, pageIn(states)).map((row) => ({ ...row, states })));
    expect(rows.filter(({ words }) => /^(Lit|Idle) (row|tile)$/u.test(words))).toHaveLength(4 * STATES.length);
    const faint = rows.filter(({ off, ratio, best, mark }) => !off && ratio < Math.min(mark ? nonText : text, best) - 0.005);
    expect(faint.map(({ states, words, ink, grounds, ratio }) => `${states.join('+')} "${words}" ${ratio.toFixed(2)}: ${ink} on ${grounds.join(' / ')}`)).toEqual([]);
  });
});
