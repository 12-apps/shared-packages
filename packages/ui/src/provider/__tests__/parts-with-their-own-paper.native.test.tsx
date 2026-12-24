/**
 * A PART THAT PAINTS THE PAGE'S PAPER LOOKS THE SAME ON A FILLED SURFACE AS ON THE PAGE (FUT-8028).
 *
 * The settings parts, the bottom bar and the list under a field: their own words and marks, and what the
 * host puts in them, are drawn on that paper, never in the inks of the surface around it.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CreatableSelect } from '../../components/form/CreatableSelect/index.native';
import { Box } from '../../components/layout/Box/Box.native';
import { Card } from '../../components/layout/Card/Card.native';
import { SettingCard, SettingGroup, SettingToggle } from '../../components/layout/SettingCard/index.native';
import { SectionNav } from '../../components/navigation/SectionNav/index.native';
import { Text } from '../../components/typography/Text/Text.native';
import { EN_US_SECTION_NAV_COPY } from '../../en-US.navigation';
import { Icon } from '../../icons/Icon.native';
import { PT_BR_SETTING_CARD_COPY } from '../../pt-BR';
import { resolveContrast } from '../../tokens/contrast';
import { worstRatio } from '../../tokens/hold-contrast';
import { UiProvider } from '../UiProvider.native';

const host = <Text color="primary">Host words</Text>;
const switched = { title: 'Alerts', copy: PT_BR_SETTING_CARD_COPY, onChange: vi.fn(), testID: 'part' };
const PARTS: Record<string, ReactElement> = {
  'SettingCard, closed': <SettingCard title="Session" summary="30 minutes" copy={PT_BR_SETTING_CARD_COPY} onSave={vi.fn()} closedPreview={host} testID="part">{host}</SettingCard>,
  'SettingGroup, off': <SettingGroup {...switched} checked={false} inactiveHint="Turn it on first">{host}</SettingGroup>,
  SettingToggle: <SettingToggle {...switched} checked />,
  SectionNav: <SectionNav layout="bar" label="Bar" copy={EN_US_SECTION_NAV_COPY} dataTestId="part" destinations={[{ id: 'a', label: 'A', icon: <Icon name="Add" />, active: true, onSelect: vi.fn() }, { id: 'b', label: 'B', icon: host, onSelect: vi.fn() }]} />,
  'the list under a field': <CreatableSelect label="Bank" options={[{ value: 'a', label: 'Alfa' }, { value: 'b', label: 'Beta' }]} value="a" onChange={vi.fn()} createOptionLabel={(typed) => typed} dataTestId="field" />,
};
const AROUND: Record<string, (part: ReactElement) => ReactElement> = {
  'an inverse Box': (part) => <Box bg="inverse">{part}</Box>,
  'a Box in the brand': (part) => <Box bg="primary">{part}</Box>,
  'a gradient Card': (part) => <Card variant="gradient">{part}</Card>,
  'a clickable gradient Card': (part) => <Card variant="gradient" interactive>{part}</Card>,
};

/** Every colour each element of the part is drawn in, in the order of the tree. */
const coloursOf = (part: ReactElement, mode: 'light' | 'dark'): string[] => {
  const { unmount } = render(<UiProvider theme={{ mode }}>{part}</UiProvider>);
  const arrow = screen.queryByTestId('field-arrow');
  if (arrow) fireEvent.click(arrow);
  const root = arrow ? screen.getByRole('listbox').parentElement! : screen.getByTestId('part');
  const read = [root, ...root.querySelectorAll('*')].map((element) => {
    const { color, backgroundColor, borderTopColor, fill } = getComputedStyle(element);
    return [element.tagName, element.textContent, color, backgroundColor, borderTopColor, fill, element.getAttribute('fill')].join(' ');
  });
  unmount();
  return read;
};

afterEach(() => {
  vi.clearAllMocks();
});

describe.each(['light', 'dark'] as const)('%s', (mode) => {
  describe.each(Object.keys(AROUND))('in %s', (around) => {
    it.each(Object.keys(PARTS))('%s is drawn as on the page', (name) => {
      const part = PARTS[name]!;
      expect(coloursOf(AROUND[around]!(part), mode)).toEqual(coloursOf(part, mode));
    });
  });
});

/** The ink of an outlined Chip in the pill of a card, and the paper that card lays. */
const pillOf = (color: 'info' | 'primary', around: (part: ReactElement) => ReactElement): { ink: string; paper: string } => {
  const card = <SettingCard title="Session" status={{ label: 'Pill', color }} copy={PT_BR_SETTING_CARD_COPY} onSave={vi.fn()} testID="part">{host}</SettingCard>;
  const { unmount } = render(<UiProvider theme={{ mode: 'light' }}>{around(card)}</UiProvider>);
  const read = { ink: getComputedStyle(screen.getByText('Pill')).color, paper: getComputedStyle(screen.getByTestId('part')).backgroundColor };
  unmount();
  return read;
};

describe.each(['an inverse Box', 'a Box in the brand'])('a word back on the paper of a card in %s', (around) => {
  it('is held at the ratio the theme asks where its own colour misses it', () => {
    const { ink, paper } = pillOf('info', AROUND[around]!);
    const { text } = resolveContrast(undefined);
    expect(worstRatio(ink, [paper], text)).toBeGreaterThanOrEqual(text);
  });

  it('stays the colour of the page where that one holds', () => {
    expect(pillOf('primary', AROUND[around]!)).toEqual(pillOf('primary', (part) => part));
  });
});
