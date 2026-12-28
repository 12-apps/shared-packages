// @vitest-environment jsdom
/**
 * The room the switcher's trigger gives its name (FUT-9279, FUT-9274): on a
 * phone, a `named` trigger is the name as a line of its own, so the whole name
 * shows where the bar has room for it; and a suffix, however long, gives way
 * inside the trigger before the name does, never past the trigger's box.
 */
import StorefrontOutlined from '@12-apps/ui/icons/glyphs/StorefrontOutlined';
import { Text } from '@12-apps/ui/typography/Text';
import { cleanup, render, screen, within } from '@testing-library/react';
import { createRef, type ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SwitcherTrigger } from '../network/screen/switcher-trigger';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** A window this wide, as `matchMedia`'s `max-width` queries read it. */
function stubWidth(width: number): void {
  vi.stubGlobal('matchMedia', (query: string) => {
    const max = /max-width:\s*([\d.]+)px/u.exec(query);
    const matches = max ? width <= Number(max[1]) : false;
    return { matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined } as unknown as MediaQueryList;
  });
}

type TriggerProps = ComponentProps<typeof SwitcherTrigger>;

function mountTrigger(props: Partial<TriggerProps> = {}): HTMLElement {
  render(
    <SwitcherTrigger
      name="Default Client"
      nameSuffix={undefined}
      tooltip="Default Client"
      label="Default Client, switch"
      shape="named"
      icon={undefined}
      iconGlyph={StorefrontOutlined}
      size={undefined}
      open={false}
      anchor={createRef()}
      onToggle={() => undefined}
      {...props}
    />,
  );
  return screen.getByTestId('switcher-trigger');
}

/** The font size `@12-apps/ui` draws a caption at. */
function captionSize(): string {
  const { getByTestId, unmount } = render(
    <Text variant="caption" dataTestId="caption">
      x
    </Text>,
  );
  const size = getComputedStyle(getByTestId('caption')).fontSize;
  unmount();
  return size;
}

const ZERO = ['0', '0px', '0rem'];

describe('the trigger name on a phone (FUT-9279)', () => {
  it('draws a named trigger as a line on the narrowest phone: no box, no inline padding, no glyph, the name a caption, uncut', () => {
    stubWidth(320);
    const caption = captionSize();
    const button = mountTrigger();
    const style = getComputedStyle(button);
    expect(ZERO).toContain(style.paddingLeft);
    expect(ZERO).toContain(style.paddingRight);
    // A bare line: no raised box's shadow.
    expect(style.boxShadow).not.toContain('rgba');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and the trigger is already drawn.
    expect(within(button).queryByTestId('switcher-trigger-glyph')).toBeNull();
    const name = within(button).getByTestId('switcher-trigger-name');
    expect(name.textContent).toBe('Default Client');
    expect(getComputedStyle(name).fontSize).toBe(caption);
  });

  it('keeps the boxed trigger, with its padding and glyph, above the phone', () => {
    stubWidth(1280);
    const button = mountTrigger();
    expect(ZERO).not.toContain(getComputedStyle(button).paddingLeft);
    expect(getComputedStyle(button).boxShadow).toContain('rgba');
    expect(within(button).getByTestId('switcher-trigger-glyph')).toBeTruthy();
  });
});

describe('the trigger suffix (FUT-9274)', () => {
  const SUFFIX = ' · a suffix of thirty letters'.padEnd(30, 's');

  it.each([320, 1280])('at %i px, a 30-character suffix gives way inside the trigger before the name', (width) => {
    stubWidth(width);
    expect(SUFFIX).toHaveLength(30);
    const button = mountTrigger({ nameSuffix: SUFFIX });
    const name = within(button).getByTestId('switcher-trigger-name');
    const suffix = within(button).getByTestId('switcher-trigger-suffix');
    const holder = suffix.parentElement as HTMLElement;
    // It may shrink to nothing, so it never pushes past the row's cap and the trigger's box.
    expect(getComputedStyle(holder).flexShrink).not.toBe('0');
    expect(ZERO).toContain(getComputedStyle(holder).minWidth);
    expect(getComputedStyle(suffix).whiteSpace).toBe('nowrap');
    expect(getComputedStyle(suffix).textOverflow).toBe('ellipsis');
    // The name first: the suffix yields far faster than the name.
    expect(Number(getComputedStyle(holder).flexShrink)).toBeGreaterThan(Number(getComputedStyle(name).flexShrink || '1'));
    expect(name.textContent).toBe('Default Client');
  });
});
