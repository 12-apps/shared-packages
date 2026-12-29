import { render, screen } from '@testing-library/react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { describe, expect, it } from 'vitest';

import { SectionNav } from './SectionNav.native';
import type { SectionNavProps } from './SectionNav.types.native';
import { EN_US_SECTION_NAV_COPY } from '../../../en-US.navigation';
import { Icon } from '../../../icons/Icon.native';
import AddGlyph from '../../../icons/glyphs/Add';
import { UiProvider } from '../../../provider/UiProvider.native';

const nothing = (): void => undefined;
const icon = <Icon glyph={AddGlyph} />;
const NAMES = { accessibleName: 'Show the bill', trackingName: 'bill' };
const slot = { id: 'bill', label: 'Bill', icon, onSelect: nothing };

const draw = (props: Partial<SectionNavProps>): void => {
  render(
    <UiProvider>
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 0, left: 0 }}>
        <SectionNav layout="bar" label="Table" destinations={[]} copy={EN_US_SECTION_NAV_COPY} {...props} />
      </SafeAreaInsetsContext.Provider>
    </UiProvider>,
  );
};
const named = (): HTMLElement => screen.getByRole('button', { name: 'Show the bill' });

describe('a slot of the native bar', () => {
  it('takes a name of its own, counts included, and a tracking name', () => {
    draw({ destinations: [{ ...slot, ...NAMES, badge: 3 }] });
    expect(named()).toHaveAttribute('data-track', 'bill');
    expect(named()).toHaveTextContent('Bill');
  });

  it.each([true, false])('says that what it opens is open: %s, in place of being pressed', (open) => {
    draw({ destinations: [{ ...slot, active: open, opens: { popup: 'dialog', open } }] });
    const button = screen.getByRole('button', { name: 'Bill' });
    expect(button).toHaveAttribute('aria-expanded', String(open));
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    expect(button).not.toHaveAttribute('aria-pressed');
    expect(button).not.toHaveAttribute('aria-selected');
  });

  it('gives the raised action the same three', () => {
    draw({ primary: { label: 'Bill', icon, onSelect: nothing, ...NAMES, opens: { popup: 'menu', open: true } } });
    expect(named()).toHaveAttribute('data-track', 'bill');
    expect(named()).toHaveAttribute('aria-expanded', 'true');
  });

  it('writes none of them on a slot that has none', () => {
    draw({ destinations: [slot], primary: { label: 'Pay', icon, onSelect: nothing } });
    for (const button of screen.getAllByRole('button')) {
      for (const name of ['data-track', 'aria-haspopup', 'aria-expanded']) expect(button).not.toHaveAttribute(name);
    }
  });
});
