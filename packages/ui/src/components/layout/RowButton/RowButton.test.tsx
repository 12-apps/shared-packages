import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RowButton } from './RowButton';

describe('RowButton (web)', () => {
  it('is one button named by its label, laid out by the box props, its own chrome reset', () => {
    const onClick = vi.fn();
    render(
      <RowButton aria-label="Open printer" onClick={onClick} dataTestId="row" direction="row" gap={1} py={1.25} bordered="top">
        <span>Printer</span>
      </RowButton>,
    );
    const row = screen.getByRole('button', { name: 'Open printer' });
    expect(row).toHaveAttribute('type', 'button');
    expect(row).toHaveStyle({ display: 'flex', flexDirection: 'row', gap: '8px', paddingTop: '10px', borderTopWidth: '1px', textAlign: 'start' });
    fireEvent.click(screen.getByText('Printer'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('resets the button border and ground when the row sets none', () => {
    render(<RowButton aria-label="x" onClick={() => {}} dataTestId="plain" />);
    expect(screen.getByTestId('plain')).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0)', padding: '0px' });
  });

  it('does nothing while disabled', () => {
    const onClick = vi.fn();
    render(<RowButton aria-label="x" onClick={onClick} disabled dataTestId="off" />);
    fireEvent.click(screen.getByTestId('off'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('says aria-pressed as a toggle, and nothing as a plain button', () => {
    render(
      <>
        <RowButton aria-label="Item 1" onClick={() => {}} pressed dataTestId="on" />
        <RowButton aria-label="Item 2" onClick={() => {}} pressed={false} dataTestId="off" />
        <RowButton aria-label="Item 3" onClick={() => {}} dataTestId="button" />
      </>,
    );
    expect(screen.getByTestId('on')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('off')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('button')).not.toHaveAttribute('aria-pressed');
  });

  it('keeps a plain card\'s look: its ground and radius, no wash, its own ring', () => {
    render(
      <RowButton aria-label="Item" onClick={() => {}} pressed plain bg="paper" radius={14} outline={{ width: 2 }} focusRing={{ width: 3 }} dataTestId="card" />,
    );
    const card = screen.getByTestId('card');
    expect(card).toHaveStyle({ borderRadius: '14px', outlineWidth: '2px', outlineOffset: '0px' });
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
    const own = Array.from(card.classList, (name) => css.match(new RegExp(`\\.${name}[^{]*\\{[^}]*\\}`, 'gu'))?.join('') ?? '').join('');
    // The card's ring under the keyboard, and no hover wash or row ring of its own.
    expect(own).toMatch(/:focus-visible\{outline-width:3px;outline-style:solid;outline-color:[^;]+;outline-offset:0px;\}/u);
    expect(own).not.toContain(':hover');
    expect(own).not.toContain('border-radius:4px');
  });

  it('draws its own ring and wash unless plain, and a named ring over its own', () => {
    render(<RowButton aria-label="Row" onClick={() => {}} focusRing={{ width: 3 }} dataTestId="named" />);
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
    const named = screen.getByTestId('named');
    const own = Array.from(named.classList, (name) => css.match(new RegExp(`\\.${name}[^{]*\\{[^}]*\\}`, 'gu'))?.join('') ?? '').join('');
    expect(own).toContain(':hover');
    expect(own).toMatch(/:focus-visible\{outline-width:3px;/u);
    expect(own).not.toMatch(/:focus-visible\{outline:/u);
  });
});

