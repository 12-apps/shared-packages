import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { TargetCard } from './TargetCard';

/** Every CSS rule emotion wrote, as one text: jsdom resolves no `:hover`, `:has` or `::after`. */
const css = (): string =>
  [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules].map((rule) => rule.cssText)).join('\n');

/** The declarations of the rule for one of this element's own classes followed by `suffix`. */
function ruleFor(element: Element, suffix: string): string {
  const classes = [...element.classList];
  const rule = css()
    .split('\n')
    .find((line) => classes.some((name) => line.startsWith(`.${name}${suffix} {`)));
  return rule ?? '';
}

function renderCard(onClick: () => void = vi.fn(), ref?: React.Ref<HTMLButtonElement>): void {
  render(
    <ul>
      <TargetCard ref={ref} as="li" heading="Printers" onClick={onClick} dataTestId="card" icon={<svg data-testid="icon" />}>
        <p>Two connected</p>
      </TargetCard>
    </ul>,
  );
}

describe('TargetCard (web)', () => {
  it('keeps the heading, holding the one button and tab stop, as the element asked for', () => {
    renderCard();
    const heading = screen.getByRole('heading', { level: 2, name: 'Printers' });
    const button = screen.getByRole('button', { name: 'Printers' });
    expect(heading).toContainElement(button);
    expect(button).toHaveAttribute('type', 'button');
    expect(screen.getByTestId('card').tagName).toBe('LI');
    expect(screen.getByTestId('card-open')).toBe(button);
    const focusable = screen.getByTestId('card').querySelectorAll('a, button, input, [tabindex]');
    expect([...focusable]).toEqual([button]);
  });

  it('takes the heading level it is given', () => {
    render(<TargetCard heading="Printers" headingLevel="h3" onClick={vi.fn()} />);
    expect(screen.getByRole('heading', { level: 3, name: 'Printers' })).toBeInTheDocument();
  });

  it('runs onClick once for a press, and hands the button to ref', () => {
    const onClick = vi.fn();
    const ref = React.createRef<HTMLButtonElement>();
    renderCard(onClick, ref);
    expect(ref.current).toBe(screen.getByRole('button', { name: 'Printers' }));
    fireEvent.click(screen.getByRole('button', { name: 'Printers' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('stretches the button over the card, above its content, on the card\'s corner', () => {
    renderCard();
    const after = ruleFor(screen.getByRole('button'), '::after');
    expect(after).toContain('position: absolute');
    expect(after).toContain('inset: 0');
    expect(after).toContain('z-index: 1');
    expect(after).toContain('border-radius: 12px');
    expect(screen.getByTestId('card')).toHaveStyle({ position: 'relative', borderRadius: '12px' });
  });

  it('gives the button a 40px target of its own and gives the growth back to the line', () => {
    renderCard();
    const button = screen.getByRole('button');
    expect(button).toHaveStyle({ minHeight: '2.5rem', minWidth: '2.5rem' });
    const own = ruleFor(button, '');
    expect(own).toContain('box-sizing: border-box');
    expect(own).toContain('padding-block: max(0px, calc((2.5rem - 1lh) / 2))');
    expect(own).toContain('margin-block: min(0px, calc((1lh - 2.5rem) / 2))');
  });

  it('turns the card\'s border primary on hover, on every pointer, and rings the card for the keyboard', () => {
    renderCard();
    const card = screen.getByTestId('card');
    expect(ruleFor(card, ':hover')).toContain('border-color: #1976d2');
    expect(css()).not.toContain('(hover: hover)');
    const ring = ruleFor(card, ':has(:focus-visible)');
    expect(ring).toContain('outline: 0.125rem solid #1976d2');
    expect(ring).toContain('outline-offset: 0.125rem');
  });

  it('draws a bordered paper column, and takes each part from the box props instead', () => {
    render(
      <>
        <TargetCard heading="A" onClick={vi.fn()} dataTestId="default" />
        <TargetCard heading="B" onClick={vi.fn()} dataTestId="own" p={3} radius={4} gap={undefined} />
      </>,
    );
    expect(screen.getByTestId('default')).toHaveStyle({
      borderTopWidth: '1px', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '0rem', borderRadius: '12px',
    });
    expect(screen.getByTestId('own')).toHaveStyle({ paddingTop: '24px', borderRadius: '4px', gap: '6px' });
    expect(screen.getByTestId('default-open')).toBeInTheDocument();
  });

  it('hides the icon from assistive technology and leaves the rest of the text readable', () => {
    renderCard();
    expect(screen.getByTestId('icon').parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Two connected').closest('[aria-hidden]')).toBeNull();
  });

  it('breaks a word longer than the card inside its heading', () => {
    renderCard();
    expect(screen.getByRole('heading')).toHaveStyle({ overflowWrap: 'anywhere' });
  });

  it.each([
    ['raised', 'rgb(255, 0, 0)'],
    ['sunken', 'rgb(0, 128, 0)'],
  ] as const)('paints bg="%s" from the surfaces the host\'s theme names', (bg, colour) => {
    const theme = createTheme({ uiSurfaces: { raised: 'rgb(255, 0, 0)', sunken: 'rgb(0, 128, 0)' } });
    render(
      <ThemeProvider theme={theme}>
        <TargetCard heading="Printers" onClick={vi.fn()} bg={bg} dataTestId="card" />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('card')).toHaveStyle({ backgroundColor: colour });
  });
});

/**
 * Compiled by `pnpm check-types`: the card draws no Android elevation, so it takes none (FUT-8111).
 */
export function refused(): React.ReactElement {
  return (
    // @ts-expect-error `androidElevation` is a `Box`'s, not a card's
    <TargetCard heading="x" onClick={() => undefined} androidElevation={8} />
  );
}
