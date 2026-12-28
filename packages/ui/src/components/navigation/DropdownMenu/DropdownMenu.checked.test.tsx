/**
 * The web `DropdownMenu`'s checkable items (FUT-7904): `checked` makes an item
 * a `menuitemcheckbox` announced with its state, as the native menu does.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { DropdownMenu } from './DropdownMenu';
import type { DropdownMenuItem } from './DropdownMenu.types';

const items: DropdownMenuItem[] = [
  { id: 'on', label: 'Shown', checked: true },
  { id: 'off', label: 'Hidden', checked: false },
  { id: 'plain', label: 'Plain' },
];

describe('DropdownMenu (web), checkable items', () => {
  it('announces a checked item and an unchecked one as menuitemcheckbox, a plain one as menuitem', () => {
    render(<DropdownMenu items={items} trigger={<button type="button">More</button>} />);
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('menuitemcheckbox', { name: 'Shown' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Hidden' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('menuitem', { name: 'Plain' })).not.toHaveAttribute('aria-checked');
  });
});
