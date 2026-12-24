import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import type { ToggleOption } from './ToggleGroup.base';
import { ToggleGroup } from './ToggleGroup.native';
import type { ToggleGroupProps } from './ToggleGroup.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import type { Focusable } from '../../utility/TopLayer/TopLayer.base';

const OPTIONS: ToggleOption[] = [
  { value: 'pix', label: 'Pix' },
  { value: 'card', label: 'Cartão' },
  { value: 'cash', label: 'Dinheiro' },
];
const off = (...values: string[]): ToggleOption[] =>
  OPTIONS.map((option) => ({ ...option, disabled: values.includes(option.value) }));
const part = (value: string): HTMLElement => screen.getByTestId(`toggle-group-item-${value}`);

function drawn(props: Partial<ToggleGroupProps>) {
  const handle = React.createRef<Focusable>();
  const group = (more: Partial<ToggleGroupProps>) => (
    <UiProvider>
      <ToggleGroup variant="exclusive" options={OPTIONS} value="card" inputRef={handle} {...props} {...more} />
    </UiProvider>
  );
  const { rerender } = render(group({}));
  return { focus: () => act(() => handle.current?.focus()), again: (more: Partial<ToggleGroupProps>) => rerender(group(more)) };
}

describe('ToggleGroup inputRef (native)', () => {
  it.each([
    ['the chosen option', { value: 'card' }, 'card'],
    ['the first option when none is chosen', { value: '' }, 'pix'],
    ['the first that is on when the first is off and none is chosen', { value: '', options: off('pix') }, 'card'],
    ['the first that is on when the chosen one is off', { value: 'card', options: off('card') }, 'pix'],
  ] as const)('focuses %s', async (_case, props, expected) => {
    drawn(props as Partial<ToggleGroupProps>).focus();
    await waitFor(() => expect(part(expected)).toHaveFocus());
  });

  it('follows the choice after a render', async () => {
    const group = drawn({});
    group.again({ value: 'cash' });
    group.focus();
    await waitFor(() => expect(part('cash')).toHaveFocus());
  });

  it('takes no focus while the group is off, and takes it again once it is on', async () => {
    const group = drawn({});
    group.again({ disabled: true });
    group.focus();
    await waitFor(() => expect(document.body).toHaveFocus());
    group.again({ disabled: false });
    group.focus();
    await waitFor(() => expect(part('card')).toHaveFocus());
  });
});
