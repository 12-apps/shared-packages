/** A native slot under a finger: its word reads on the ground the press lays there, whatever the theme's wash is (FUT-8241). */
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { laid, strong } from './section-nav-strong.cases';
import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import { Icon } from '../../../../icons/Icon.native';
import AddGlyph from '../../../../icons/glyphs/Add';
import { SETTINGS } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { pageIn } from '../../../../test-utils/__tests__/painted-words';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { SectionNav } from '../SectionNav.native';

afterEach(cleanup);

it.each(SETTINGS)('the word of a pressed slot reads, $name', ({ theme: own, text }) => {
  const theme = strong(own);
  render(
    nativeShell.wrap(
      theme,
      <SectionNav layout="bar" label="bar" destinations={[{ id: 'idle', label: 'Idle', icon: <Icon glyph={AddGlyph} />, onSelect: () => undefined }]} copy={EN_US_SECTION_NAV_COPY} />,
    ),
  );
  nativeShell.enter('active', document.body);
  const word = [...document.querySelectorAll('[data-testid="section-nav-dest-idle"] *')].find(({ childNodes }) => childNodes[0]?.nodeValue === 'Idle');
  const ink = word ? (pageIn(['active']).inherited(word, 'color') ?? '') : '';
  expect(exactSeen(ink, laid(theme, theme.palette.action.hover))).toBeGreaterThanOrEqual(text - 0.005);
});
