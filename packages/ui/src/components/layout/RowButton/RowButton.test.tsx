import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { RowButton } from './RowButton';
import { rowIsUnnamed } from './RowButton.name';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { Box } from '../Box/Box';
import { emittedCss } from '../SettingCard/__tests__/emitted-css';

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

describe('RowButton (web): its name (FUT-7256)', () => {
  it('is named by its content when it has no aria-label, and writes no attribute', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(
      <RowButton onClick={() => {}} dataTestId="table">
        <span>Mesa 4</span> <span>Livre</span>
      </RowButton>,
    );
    const row = screen.getByRole('button', { name: 'Mesa 4 Livre' });
    expect(row).toBe(screen.getByTestId('table'));
    expect(row).not.toHaveAttribute('aria-label');
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('keeps an aria-label over its content', () => {
    render(<RowButton aria-label="Open Mesa 4" onClick={() => {}}><span>Mesa 4</span></RowButton>);
    expect(screen.getByRole('button', { name: 'Open Mesa 4' })).toHaveAttribute('aria-label', 'Open Mesa 4');
  });

  it('warns in development for a row with neither a label nor content, once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = render(<RowButton onClick={() => {}} dataTestId="empty" />);
    rerender(<RowButton onClick={() => {}} dataTestId="empty">{'  '}</RowButton>);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('leaves the button unnamed');
    warn.mockRestore();
  });

  it('says nothing for a labelled row with no content', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<RowButton aria-label="Open" onClick={() => {}} />);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('tells an unnamed row from a named one', () => {
    expect(rowIsUnnamed(undefined, null)).toBe(true);
    expect(rowIsUnnamed('', [false, ' '])).toBe(true);
    expect(rowIsUnnamed('Open', null)).toBe(false);
    expect(rowIsUnnamed(undefined, 'Mesa 4')).toBe(false);
    expect(rowIsUnnamed(undefined, <span />)).toBe(false);
  });

  it('says nothing in production for an unnamed row', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<RowButton onClick={() => {}} dataTestId="empty" />);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
    vi.unstubAllEnvs();
  });
});

describe('RowButton (web): its data attributes (FUT-7200)', () => {
  it('writes the data attributes it is given, a marker with no value included', () => {
    render(<RowButton aria-label="Row" onClick={() => {}} data-foo="1" data-ui-overlay="" data-testid="row" />);
    const row = screen.getByRole('button', { name: 'Row' });
    expect(row).toHaveAttribute('data-foo', '1');
    expect(row).toHaveAttribute('data-ui-overlay', '');
    expect(row).toHaveAttribute('data-testid', 'row');
  });

  it('resolves its test id from the three spellings, in the same order, beside a data attribute', () => {
    const spellings = { 'data-foo': '1', 'data-testid': 'raw' };
    render(
      <>
        <RowButton aria-label="Raw" onClick={() => {}} {...spellings} />
        <RowButton aria-label="House" onClick={() => {}} {...spellings} dataTestId="house" />
        <RowButton aria-label="Native" onClick={() => {}} {...spellings} dataTestId="house" testID="native" />
      </>,
    );
    const ids = screen.getAllByRole('button').map((row) => [row.getAttribute('data-testid'), row.getAttribute('data-foo')]);
    expect(ids).toEqual([['raw', '1'], ['house', '1'], ['native', '1']]);
  });

  it('still drops what is outside its contract', () => {
    const onDoubleClick = vi.fn();
    const outside = { className: 'mine', title: 'Mine', id: 'mine', style: { color: 'red' }, sx: { color: 'red' }, 'aria-haspopup': 'menu', onDoubleClick, 'data-foo': '1' };
    render(<RowButton aria-label="Row" onClick={() => {}} {...outside} />);
    const row = screen.getByRole('button', { name: 'Row' });
    expect(row).toHaveAttribute('data-foo', '1');
    expect(row).not.toHaveClass('mine');
    for (const name of ['title', 'id', 'style', 'sx', 'aria-haspopup']) expect(row).not.toHaveAttribute(name);
    expect(row).not.toHaveStyle({ color: 'rgb(255, 0, 0)' });
    fireEvent.doubleClick(row);
    expect(onDoubleClick).not.toHaveBeenCalled();
  });
});

describe.each(['transparent', 'var(--h)'])('RowButton (web): a hover wash no colour can be read from, %s (FUT-8236)', (hover) => {
  const theme = createTheme({ palette: { action: { hover } } });
  const row = <RowButton aria-label="Row" onClick={() => {}}>Pix</RowButton>;

  it.each([
    ['on the page', row],
    ['on its own ground', <RowButton bg="primary" aria-label="Row" onClick={() => {}}>Pix</RowButton>],
    ['in a filled Box', <Box bg="primary">{row}</Box>],
  ])('draws the row and keeps the wash as it is, %s', (_where, part) => {
    render(<ThemeProvider theme={theme}>{part}</ThemeProvider>);
    expect(emittedCss(screen.getByRole('button', { name: 'Row' }))).toContain(`:hover:not(:disabled){background-color:${hover}`);
  });
});
