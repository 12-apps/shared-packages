/**
 * What a slot of `SectionNav` says beyond its label: a name of its own, the name
 * a tracker knows it by, and what it opens.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import { SectionNav } from '../SectionNav';
import type { SectionNavProps } from '../SectionNav.types';

const nothing = (): void => undefined;
const icon = <svg />;
const NAMES = { accessibleName: 'Show the bill', trackingName: 'bill' };
const slot = { id: 'bill', label: 'Bill', icon, onSelect: nothing };
const groups = [{ id: 'rest', entries: [{ id: 'print', label: 'Print', icon, onSelect: nothing }] }];

const draw = (props: Partial<SectionNavProps>): void => {
  render(<SectionNav layout="bar" label="Table" destinations={[]} copy={EN_US_SECTION_NAV_COPY} {...props} />);
};
const named = (): HTMLElement => screen.getByRole('button', { name: 'Show the bill' });

describe.each(['bar', 'rail'] as const)('a slot of the %s', (layout) => {
  it('takes a name of its own, counts included, and a tracking name', () => {
    draw({ layout, destinations: [{ ...slot, ...NAMES, badge: 3 }] });
    expect(named()).toHaveAttribute('data-track', 'bill');
    expect(named()).toHaveTextContent('Bill');
  });

  it('takes both on a link', () => {
    draw({ layout, destinations: [{ id: 'bill', label: 'Bill', icon, href: '/bill', ...NAMES }] });
    expect(screen.getByRole('link', { name: 'Show the bill' })).toHaveAttribute('data-track', 'bill');
  });

  it.each([true, false])('says what it opens, and that open is %s, in place of being pressed', (open) => {
    draw({ layout, destinations: [{ ...slot, active: open, opens: { popup: 'dialog', open } }] });
    const button = screen.getByRole('button', { name: 'Bill' });
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).toHaveAttribute('aria-expanded', String(open));
    expect(button).not.toHaveAttribute('aria-pressed');
  });

  it('gives a primary action the same three', () => {
    draw({ layout, primary: { label: 'Bill', icon, onSelect: nothing, ...NAMES, opens: { popup: 'menu', open: true } } });
    expect(named()).toHaveAttribute('data-track', 'bill');
    expect(named()).toHaveAttribute('aria-haspopup', 'menu');
    expect(named()).toHaveAttribute('aria-expanded', 'true');
  });

  it('gives the names to a primary menu', () => {
    draw({ layout, primary: { label: 'Bill', icon, title: 'Bill', groups, ...NAMES } });
    expect(named()).toHaveAttribute('data-track', 'bill');
  });

  it('writes none of them on a slot that has none', () => {
    draw({ layout, destinations: [{ ...slot, active: true }], primary: { label: 'Pay', icon, onSelect: nothing } });
    for (const button of screen.getAllByRole('button')) {
      for (const name of ['data-track', 'aria-haspopup', 'aria-expanded']) expect(button).not.toHaveAttribute(name);
    }
    expect(screen.getByRole('button', { name: 'Bill' })).toHaveAttribute('aria-pressed', 'true');
  });
});

it('gives the names to the bar\'s `more`, which still says whether it is open', () => {
  draw({ more: { label: 'More', icon, title: 'More', groups, ...NAMES } });
  expect(named()).toHaveAttribute('data-track', 'bill');
  expect(named()).toHaveAttribute('aria-expanded', 'false');
});
