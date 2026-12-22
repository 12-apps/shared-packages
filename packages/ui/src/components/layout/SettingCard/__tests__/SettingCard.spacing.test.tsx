/**
 * The paddings and gaps the family reads from `SettingCard.metrics` (FUT-7888).
 *
 * The numbers moved out of the styles so native can read the same ones. Each is
 * pinned here as the CSS it must still come out as on the web.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_SETTING_CARD_COPY, EN_US_SETTING_SWITCH_COPY as COPY } from '../../../../en-US';
import { SettingCard } from '../SettingCard';
import { SettingGroup } from '../SettingGroup';
import { SettingToggle } from '../SettingToggle';
import { emittedCss } from './emitted-css';

afterEach(cleanup);

const cssOf = (element: Element | null): string => emittedCss(element as Element).replace(/\s+/g, '');

function renderToggle(variant: 'card' | 'row') {
  render(
    <SettingToggle title="Receipts" summary="Sent by email" checked={false} onChange={vi.fn()} copy={COPY} variant={variant} dataTestId="s" />,
  );
}

describe('what surrounds a setting', () => {
  it('pads a card 20px and spaces its lines 12px', () => {
    renderToggle('card');
    expect(cssOf(screen.getByTestId('s'))).toContain('gap:12px;padding:20px;');
  });

  it('pads a row 10px above and below, and spaces its lines 4px', () => {
    renderToggle('row');
    expect(cssOf(screen.getByTestId('s'))).toMatch(/gap:4px;padding:10px0(px)?;/);
  });
});

describe('inside a setting', () => {
  it('leaves 8px between the title and what stands beside it, and between the spinner and the switch', () => {
    renderToggle('card');
    const beside = screen.getByTestId('s-title').parentElement;
    expect(cssOf(beside)).toContain('gap:8px');
    // The header's far end: the flex line the spinner and the switch share.
    const control = beside?.nextElementSibling ?? null;
    expect(control).toContainElement(screen.getByRole('switch'));
    expect(cssOf(control)).toContain('gap:8px');
  });

  it('cuts the summary at two lines', () => {
    renderToggle('card');
    expect(cssOf(screen.getByTestId('s-summary'))).toContain('-webkit-line-clamp:2');
  });

  it("leaves 8px before the inactive hint's sentence, and lowers its glyph 2px", () => {
    render(
      <SettingGroup title="Delivery" checked={false} onChange={vi.fn()} copy={COPY} inactiveHint="Turn it on first" dataTestId="g">
        <span />
      </SettingGroup>,
    );
    const css = cssOf(screen.getByTestId('g-hint'));
    expect(css).toContain('gap:8px');
    expect(css).toContain('margin-top:0.125rem');
  });

  it('leaves 8px between Cancel and Save', () => {
    render(
      <SettingCard title="Timeout" copy={EN_US_SETTING_CARD_COPY} onSave={vi.fn()} dataTestId="c">
        <input aria-label="Minutes" />
      </SettingCard>,
    );
    fireEvent.click(screen.getByTestId('c-edit'));
    expect(cssOf(screen.getByTestId('c-save').parentElement)).toContain('gap:8px');
  });
});
