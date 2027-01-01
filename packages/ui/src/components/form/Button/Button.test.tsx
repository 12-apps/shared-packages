import { fireEvent, render, screen } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button';

describe('Button (web)', () => {
  it('defaults its test id to `button` and derives the children ids from it', () => {
    render(
      <>
        <Button loading>a</Button>
        <Button dataTestId="save" icon={<span>+</span>}>
          b
        </Button>
        <Button testID="go">c</Button>
      </>,
    );
    expect(screen.getByTestId('button')).toBeInTheDocument();
    expect(screen.getByTestId('button-loading')).toBeInTheDocument();
    expect(screen.getByTestId('save-icon')).toBeInTheDocument();
    expect(screen.getByTestId('go')).not.toHaveAttribute('testID');
  });

  it('stands at the field height for its size, and types and pads it from the shared metrics', () => {
    render(
      <>
        <Button size="xs" dataTestId="xs">x</Button>
        <Button size="md" dataTestId="md">x</Button>
        <Button size="xl" dataTestId="xl">x</Button>
      </>,
    );
    // The height is the theme's field height, a multiple of the default font
    // size (FUT-2555); the vertical padding goes so the label centres in it.
    expect(screen.getByTestId('xs')).toHaveStyle({ minHeight: '2rem', padding: '0px 0.5rem', fontSize: '0.75rem' });
    expect(screen.getByTestId('md')).toHaveStyle({ minHeight: '2.5rem', padding: '0px 1rem' });
    expect(screen.getByTestId('xl')).toHaveStyle({ minHeight: '3.5rem', padding: '0px 1.5rem', fontSize: '1.25rem' });
  });

  it('is square when it carries only an icon', () => {
    render(<Button dataTestId="close" icon={<span>x</span>} />);
    const style = window.getComputedStyle(screen.getByTestId('close'));
    // The field height on both sides, no padding round the glyph.
    expect(style.padding).toMatch(/^0(px)?$/);
    expect(style.minWidth).toBe('2.5rem');
    expect(style.minHeight).toBe('2.5rem');
  });

  /**
   * 12-74. The pixels were always right; the CLASS was not. Every button, xs
   * through xl, rendered `MuiButton-sizeMedium`, because our size went to `sx`
   * and MUI's `size` prop was never passed. So the DOM named a size the button
   * was not, a test could not read it, and devtools lied.
   */
  it('names its size in the rendered class, not just in its padding', () => {
    render(
      <>
        <Button size="xs" dataTestId="xs">x</Button>
        <Button size="sm" dataTestId="sm">x</Button>
        <Button size="md" dataTestId="md">x</Button>
        <Button size="lg" dataTestId="lg">x</Button>
        <Button size="xl" dataTestId="xl">x</Button>
      </>,
    );
    // Five of ours onto three of MUI's, and the heights above still prove the
    // steps are drawn apart.
    expect(screen.getByTestId('xs').className).toMatch(/MuiButton-sizeSmall/u);
    expect(screen.getByTestId('sm').className).toMatch(/MuiButton-sizeSmall/u);
    expect(screen.getByTestId('md').className).toMatch(/MuiButton-sizeMedium/u);
    expect(screen.getByTestId('lg').className).toMatch(/MuiButton-sizeLarge/u);
    expect(screen.getByTestId('xl').className).toMatch(/MuiButton-sizeLarge/u);
  });

  /**
   * The half of 12-74 that must NOT change. MUI writes 18/20/22 onto the icon
   * slot off its own `size`, so forwarding `size` would have moved any glyph
   * that takes its size by inheritance — a design decision arriving as a side
   * effect of a class-name fix. `BUTTON_ICON_GLYPH_SIZE` pins the slot to what
   * shipped before; the element read below is that slot, which is what the
   * glyph inherits from.
   */
  it('holds the icon slot still across every size', () => {
    render(
      <>
        <Button size="xs" dataTestId="xs" icon={<span>+</span>}>x</Button>
        <Button size="xl" dataTestId="xl" icon={<span>+</span>}>x</Button>
      </>,
    );
    // The SLOT, not the glyph inside it: jsdom's `getComputedStyle` does not
    // resolve an inherited `font-size`, so the child reads back empty whatever
    // the slot says. The slot is the element MUI writes its 18/20/22 onto and
    // the one the glyph inherits from, so pinning it is the mechanism; that the
    // glyph then follows was measured in a browser (see `Button.metrics.ts`).
    for (const id of ['xs', 'xl']) {
      expect(window.getComputedStyle(screen.getByTestId(`${id}-icon`)).fontSize).toBe('1.25rem');
    }
  });

  /**
   * 12-70. `component` used to be a bare `React.ElementType`, which accepted
   * the component and threw its props away — so a router `Link`'s `to`
   * typechecked nowhere even though it reached the DOM intact. A host wanting a
   * navigation painted as a button had to pick between a type assertion and
   * losing the `href`.
   *
   * The runtime half is asserted here; the TYPE half is asserted by this file
   * compiling at all, since `to` below exists only on `Destination`.
   */
  it('renders as the component it is given, with that component\'s own props', () => {
    // Shaped like a router `Link`: it reads `to`, and passes everything else it
    // was handed straight to the anchor — which is how the button's own
    // `data-testid`, `className` and handlers survive the swap.
    interface DestinationProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
      to: string;
    }
    const Destination = React.forwardRef<HTMLAnchorElement, DestinationProps>(
      ({ to, children, ...rest }, ref) => (
        <a {...rest} ref={ref} href={to} data-kind="destination">
          {children}
        </a>
      ),
    );
    Destination.displayName = 'Destination';

    render(
      <Button component={Destination} to="/account/compras/42" dataTestId="track">
        Acompanhar pedido
      </Button>,
    );

    const el = screen.getByTestId('track');
    expect(el.tagName).toBe('A');
    expect(el).toHaveAttribute('href', '/account/compras/42');
    expect(el).toHaveAttribute('data-kind', 'destination');
    // Still the design system's button, not a bare anchor.
    expect(el.className).toMatch(/MuiButton-root/u);
  });

  // FUT-5466: loading answers this button's own press, so it no longer sets a
  // native `disabled` (that moved keyboard focus to <body>). It looks and
  // reads busy (`aria-disabled`, `aria-busy`) and a press does nothing.
  it('fires onClick, and while loading stays focusable and ignores a press', () => {
    const onClick = vi.fn();
    const { rerender } = render(
      <Button dataTestId="b" onClick={onClick}>
        x
      </Button>,
    );
    fireEvent.click(screen.getByTestId('b'));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(
      <Button dataTestId="b" onClick={onClick} loading>
        x
      </Button>,
    );
    const busy = screen.getByTestId('b');
    expect(busy).not.toBeDisabled();
    expect(busy).toHaveAttribute('aria-disabled', 'true');
    expect(busy).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(busy);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

/**
 * THE ONE BUTTON A PALE-BRANDED STORE COULD NOT READ (FUT-1924).
 *
 * `gradient` stated `color: '#fff'` outright while every other filled variant
 * read `palette.contrastText`. A white-labelled host handing the library a pale
 * brand therefore got dark ink on its solid buttons and white ink on its
 * gradient one — in LIGHT mode, before dark mode existed anywhere.
 *
 * The gradient is also not one colour, which is why the fix is not simply
 * `contrastText`: `primary` runs `primary.main → secondary.main`, and an ink
 * chosen against the first says nothing about the second.
 */
describe('Button — the gradient variant takes its ink from the palette', () => {
  const brand = (main: string, secondary: string) =>
    createTheme({ palette: { primary: { main }, secondary: { main: secondary } } });

  it('stops writing white over a pale brand', () => {
    // A real seeded tenant's hex: white on it is 1.76:1.
    render(
      <ThemeProvider theme={brand('#7ED957', '#B2FF59')}>
        <Button variant="gradient" dataTestId="pale">
          Pagar
        </Button>
      </ThemeProvider>,
    );

    expect(screen.getByTestId('pale')).toHaveStyle({ color: 'rgba(0, 0, 0, 0.87)' });
  });

  it('leaves a dark brand white, which is what it always was', () => {
    render(
      <ThemeProvider theme={brand('#1A237E', '#311B92')}>
        <Button variant="gradient" dataTestId="dark">
          Pagar
        </Button>
      </ThemeProvider>,
    );

    // The half that proves this is a correction rather than a repaint.
    expect(screen.getByTestId('dark')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
  });

  it('pins what the DEFAULT palette gets, because ONE of five changes', () => {
    /*
      Every other case here builds a theme by hand, which is how a library
      changes its own stock appearance without anybody noticing. Measured on
      MUI's `createTheme()`, whose `contrastText` is white for all five:

        primary   #1976d2 → #9c27b0   white 4.61  dark 3.34   white  (unchanged)
        secondary #9c27b0 → #1976d2   white 4.61  dark 3.34   white  (unchanged)
        success   #4caf50 → #1b5e20   white 2.78  dark 2.66   white  (unchanged)
        warning   #ff9800 → #e65100   white 2.16  dark 5.54   DARK   (was white)
        danger    #ef5350 → #c62828   white 3.49  dark 3.74   white  (unchanged)

      TWO used to change here, and `danger` was the one that should not have
      (FUT-2066). It is bought for **0.25 of a contrast point**, with neither
      ink clearing AA either way, and what it buys is a destructive button
      repainted from white-on-red to black-on-red for every consumer on the
      stock palette. `INK_CHANGE_MARGIN` is what tells that apart from
      `warning`, where white sits at 2.16:1 on an orange and the 3.38-point
      gain is the defect FUT-1924 exists for.

      `success` is the row the ticket thought a margin would break, and it is
      worth keeping the correction: the table's `#4caf50` is `success.LIGHT`,
      where the gradient starts. `contrastText` answers for `success.main`,
      `#2e7d32`, where white is 5.7:1 — so the incumbent is white, this row
      never had a margin to lose, and it reads `white` under both rules.
    */
    render(
      <>
        <Button variant="gradient" color="danger" dataTestId="danger">x</Button>
        <Button variant="gradient" color="warning" dataTestId="warning">x</Button>
        <Button variant="gradient" color="primary" dataTestId="primary">x</Button>
      </>,
    );

    expect(screen.getByTestId('danger')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
    expect(screen.getByTestId('warning')).toHaveStyle({ color: 'rgba(0, 0, 0, 0.87)' });
    expect(screen.getByTestId('primary')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
  });

  it('holds a pale brand to the floor, margin or no margin (FUT-1924)', () => {
    /*
      THE CASE THE MARGIN MUST NOT WEAKEN.

      FUT-1924's defect was a stated `#fff` over a surface the tenant picks. A
      margin that let an unreadable incumbent stand would reintroduce it from
      the other side — so `INK_CHANGE_FLOOR` is not decoration: this palette
      states `contrastText: '#fff'` outright over a pale lime, which is 1.4:1
      and under any margin's radar, and the ink still has to move.
    */
    const pale = createTheme({
      palette: { primary: { main: '#D9F99D', light: '#ECFCCB', dark: '#BEF264', contrastText: '#fff' } },
    });
    render(
      <ThemeProvider theme={pale}>
        <Button variant="gradient" color="primary" dataTestId="pale">x</Button>
      </ThemeProvider>,
    );

    expect(screen.getByTestId('pale')).toHaveStyle({ color: 'rgba(0, 0, 0, 0.87)' });
  });

  it('is decided by the stop the gradient REACHES, not only where it starts', () => {
    /*
      A store's deep green running into its own lighter one. `primary.main`
      alone takes white and is right to — 5.12:1, against 4.10:1 for dark ink.
      The bar ends on `#4caf50`, where that white is 2.78:1, and dark ink's
      worst across the pair is still 4.10:1. The `solid` button in this palette
      keeps its white label; the gradient one cannot.
    */
    render(
      <ThemeProvider theme={brand('#2E7D32', '#4caf50')}>
        <Button variant="gradient" dataTestId="mixed">
          Pagar
        </Button>
        <Button variant="solid" dataTestId="solid">
          Pagar
        </Button>
      </ThemeProvider>,
    );

    expect(screen.getByTestId('mixed')).toHaveStyle({ color: 'rgba(0, 0, 0, 0.87)' });
    expect(screen.getByTestId('solid')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
  });
});

describe('Button — a neutral outline writes in the theme\'s text ink', () => {
  const inMode = (mode: 'light' | 'dark') => createTheme({ palette: { mode } });

  it.each(['light', 'dark'] as const)('takes text.primary in %s mode, so it reads on either ground', (mode) => {
    const theme = inMode(mode);
    render(
      <ThemeProvider theme={theme}>
        <Button variant="outline" color="neutral" dataTestId={`neutral-${mode}`}>
          Descartar
        </Button>
      </ThemeProvider>,
    );
    expect(screen.getByTestId(`neutral-${mode}`)).toHaveStyle({ color: theme.palette.text.primary });
  });

  it('leaves a coloured outline its colour', () => {
    const theme = inMode('light');
    render(
      <ThemeProvider theme={theme}>
        <Button variant="outline" color="primary" dataTestId="coloured">
          Ver
        </Button>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('coloured')).toHaveStyle({ color: theme.palette.primary.main });
  });
});

/**
 * FUT-6094: a scale station's card reader types into a focused field, so a
 * touch on an action button must not take the focus from it.
 */
describe('Button — keepFocus leaves the focus where it was', () => {
  it('keepFocus: cancels the mousedown that would move focus, and still clicks', () => {
    const onClick = vi.fn();
    const onMouseDown = vi.fn();
    render(
      <>
        <input data-testid="reader" />
        <Button dataTestId="keeps" keepFocus onClick={onClick} onMouseDown={onMouseDown}>
          Pesar
        </Button>
        <Button dataTestId="takes">Pesar</Button>
      </>,
    );
    // fireEvent returns false when a handler called preventDefault.
    expect(fireEvent.mouseDown(screen.getByTestId('keeps'))).toBe(false);
    expect(onMouseDown).toHaveBeenCalledTimes(1);
    expect(onMouseDown.mock.calls[0]?.[0].defaultPrevented).toBe(true);
    fireEvent.click(screen.getByTestId('keeps'));
    expect(onClick).toHaveBeenCalledTimes(1);
    // Without the prop the mousedown keeps its default.
    expect(fireEvent.mouseDown(screen.getByTestId('takes'))).toBe(true);
    expect(screen.getByTestId('keeps')).not.toHaveAttribute('keepFocus');
  });

  it('keepFocus: the button stays enabled (Tab and Enter are pinned by the story)', () => {
    render(
      <Button dataTestId="keeps" keepFocus>
        Pesar
      </Button>,
    );
    const button = screen.getByTestId('keeps');
    expect(button).not.toBeDisabled();
    expect(button).not.toHaveAttribute('aria-disabled');
  });
});

/**
 * FUT-6094: `underline` underlines the label in the button's own type, so a
 * text action can stay a plain string (its accessible name).
 */
describe('Button — underline', () => {
  /** Every CSS rule emotion wrote for this element's classes. */
  const rulesFor = (element: HTMLElement): string[] => {
    const classes = Array.from(element.classList).filter((c) => c.startsWith('css-'));
    return Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .map((rule) => rule.cssText)
      .filter((text) => classes.some((c) => text.includes(`.${c}`)));
  };

  it('underlines the label and keeps it a plain string with the plain button type', () => {
    render(
      <>
        <Button variant="text" dataTestId="plain">
          Desfazer
        </Button>
        <Button variant="text" underline dataTestId="under">
          Desfazer
        </Button>
      </>,
    );
    const plain = screen.getByTestId('plain');
    const under = screen.getByTestId('under');
    expect(under).toHaveStyle({ textDecoration: 'underline' });
    expect(plain).not.toHaveStyle({ textDecoration: 'underline' });
    expect(under).toHaveAccessibleName('Desfazer');
    expect(under.firstChild?.nodeType).toBe(Node.TEXT_NODE);
    expect(under).not.toHaveAttribute('underline');
    const type = (el: HTMLElement) => {
      const s = window.getComputedStyle(el);
      return [s.fontWeight, s.letterSpacing, s.lineHeight, s.fontSize, s.color];
    };
    expect(type(under)).toEqual(type(plain));
  });

  it('keeps the underline on hover, where MUI writes text-decoration: none', () => {
    render(
      <Button variant="text" underline dataTestId="under">
        Desfazer
      </Button>,
    );
    const hover = rulesFor(screen.getByTestId('under')).filter((rule) => rule.includes(':hover'));
    expect(hover.some((rule) => /text-decoration:\s*none/.test(rule))).toBe(true);
    const last = hover.filter((rule) => /text-decoration:/.test(rule)).at(-1);
    expect(last).toMatch(/text-decoration:\s*underline/);
  });

  it('greys with a disabled button, like the plain disabled one', () => {
    render(
      <>
        <Button variant="text" disabled dataTestId="plain-off">
          Desfazer
        </Button>
        <Button variant="text" underline disabled dataTestId="under-off">
          Desfazer
        </Button>
        <Button variant="text" underline dataTestId="under-on">
          Desfazer
        </Button>
      </>,
    );
    const off = screen.getByTestId('under-off');
    expect(off).toBeDisabled();
    expect(off).toHaveStyle({ textDecoration: 'underline' });
    const color = (id: string) => window.getComputedStyle(screen.getByTestId(id)).color;
    expect(color('under-off')).toBe(color('plain-off'));
    expect(color('under-off')).not.toBe(color('under-on'));
  });

  it('busy: the spinner stands over the transparent label', () => {
    render(
      <Button variant="text" underline loading dataTestId="busy">
        Desfazer
      </Button>,
    );
    expect(screen.getByTestId('busy-loading')).toBeInTheDocument();
    expect(screen.getByTestId('busy-busy-label')).toHaveStyle({ opacity: '0' });
    expect(screen.getByTestId('busy-busy-label')).toHaveTextContent('Desfazer');
  });

  it('fills its container through MUI with fullWidth, and only then (FUT-7072)', () => {
    render(
      <>
        <Button dataTestId="hug">Depois</Button>
        <Button dataTestId="wide" fullWidth>Entrar</Button>
      </>,
    );
    expect(screen.getByTestId('wide')).toHaveClass('MuiButton-fullWidth');
    expect(screen.getByTestId('hug')).not.toHaveClass('MuiButton-fullWidth');
  });
});

/**
 * `inline`: a text action inside a sentence takes the sentence's type on its
 * baseline, and on a phone or a touch screen its own 40px line.
 */
describe('Button — inline', () => {
  const rulesFor = (element: HTMLElement): string[] => {
    const classes = Array.from(element.classList).filter((c) => c.startsWith('css-'));
    return Array.from(document.styleSheets)
      .flatMap((sheet) => Array.from(sheet.cssRules))
      .map((rule) => rule.cssText)
      .filter((text) => classes.some((c) => text.includes(`.${c}`)));
  };

  it("takes the sentence's type with no padding and no minimum width, on the baseline", () => {
    render(
      <Button variant="text" size="sm" inline underline dataTestId="copy">
        Copiar endereço
      </Button>,
    );
    const copy = screen.getByTestId('copy');
    expect(copy).toHaveStyle({ minWidth: '0', verticalAlign: 'baseline', textDecoration: 'underline' });
    expect(copy).not.toHaveAttribute('inline');
    const own = rulesFor(copy).join('\n');
    expect(own).toMatch(/padding:\s*0(px)?;/);
    expect(own).toMatch(/font:\s*inherit/);
    expect(copy).toHaveAccessibleName('Copiar endereço');
  });

  it('takes its own 40px line, as wide as its label, under md or on a coarse pointer', () => {
    render(
      <Button variant="text" size="sm" inline dataTestId="copy">
        Copiar endereço
      </Button>,
    );
    const phone = rulesFor(screen.getByTestId('copy')).find((rule) => rule.includes('(pointer: coarse)'));
    expect(phone).toMatch(/@media \(max-width:899\.95px\), ?\(pointer: coarse\)/);
    expect(phone).toMatch(/display:\s*flex/);
    expect(phone).toMatch(/width:\s*fit-content/);
    expect(phone).toMatch(/min-height:\s*2\.5rem/);
  });

  it('minTapWidth: a short label keeps that width there, and nothing changes beside a mouse', () => {
    render(
      <>
        <Button variant="text" size="sm" inline dataTestId="bare">
          Sul
        </Button>
        <Button variant="text" size="sm" inline minTapWidth={40} dataTestId="wide">
          Sul
        </Button>
        <Button variant="text" size="sm" minTapWidth={40} dataTestId="not-inline">
          Sul
        </Button>
        <Button variant="text" size="sm" dataTestId="plain">
          Sul
        </Button>
      </>,
    );
    const wide = screen.getByTestId('wide');
    const isPhone = (rule: string) => rule.includes('(pointer: coarse)');
    const own = (id: string) => rulesFor(screen.getByTestId(id));
    expect(own('wide').find(isPhone)).toMatch(/min-width:\s*2\.5rem/);
    expect(own('bare').find(isPhone)).not.toMatch(/min-width/);
    expect(getComputedStyle(wide).minWidth).toBe(getComputedStyle(screen.getByTestId('bare')).minWidth);
    expect(wide).not.toHaveAttribute('mintapwidth');
    // Only an inline button reads it: any other draws the very class it draws without it.
    expect(screen.getByTestId('not-inline').className).toBe(screen.getByTestId('plain').className);
  });

  it("leaves a plain button its size's padding", () => {
    render(
      <Button variant="text" size="sm" dataTestId="plain">
        Copiar endereço
      </Button>,
    );
    expect(rulesFor(screen.getByTestId('plain')).join('\n')).not.toMatch(/pointer: coarse/);
  });
});
