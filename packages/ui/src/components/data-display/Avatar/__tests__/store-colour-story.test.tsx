/** The story of a store's own colour, on the web: the fill behind the initials, over the ink of the accent (FUT-9320). */
import { composeStory } from '@storybook/react-vite';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import meta, { StoreColour } from '../Avatar.stories';

const Story = composeStory(StoreColour, meta);

it('draws one accent and two store colours, all under the same ink', () => {
  render(<Story />);
  const looks = screen.getAllByLabelText('Avatar').map((avatar) => getComputedStyle(avatar));
  expect(looks).toHaveLength(3);
  expect(looks.slice(1).map((look) => look.backgroundColor)).toEqual(['rgb(180, 40, 40)', 'rgb(20, 110, 80)']);
  expect(looks[0]?.backgroundColor).not.toBe(looks[1]?.backgroundColor);
  expect(new Set(looks.map((look) => look.color)).size).toBe(1);
});
