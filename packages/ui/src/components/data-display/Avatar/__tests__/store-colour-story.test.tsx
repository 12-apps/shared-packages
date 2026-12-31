/** The story of a store's own colour, on the web: the fill behind the initials, under an ink that reads on it (FUT-9320). */
import { composeStory } from '@storybook/react-vite';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import meta, { StoreColour } from '../Avatar.stories';

const Story = composeStory(StoreColour, meta);

/** The ratio the eye gets: a see-through ink is laid on its ground first. */
const ratio = (ink: string, ground: string): number =>
  getContrastRatio(blend(ground, ink, decomposeColor(ink).values[3] ?? 1), ground);

it('draws one accent and four store colours, each under initials at 4.5:1', () => {
  render(<Story />);
  const looks = screen.getAllByLabelText('Avatar').map((avatar) => getComputedStyle(avatar));
  expect(looks).toHaveLength(5);
  expect(looks.slice(1).map((look) => look.backgroundColor)).toEqual(['rgb(180, 40, 40)', 'rgb(20, 110, 80)', 'rgb(255, 212, 0)', 'rgb(233, 30, 99)']);
  expect(looks[0]?.backgroundColor).not.toBe(looks[1]?.backgroundColor);
  for (const { color, backgroundColor } of looks) expect(ratio(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
});
