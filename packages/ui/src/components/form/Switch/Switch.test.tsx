/**
 * THE SWITCH'S NAME, ITS TARGET, AND THE INK ON ITS TRACK.
 *
 * Two defects, one component, and both were invisible to a grep of the callers:
 * every consumer passed a `label` and the label was right there in the source.
 * Only the rendered tree disagreed (FUT-1905, FUT-1924).
 *
 *   - The label was a `<p>` rendered as the input's SIBLING. No `for`, no `id`,
 *     no `aria-labelledby` — so the control announced as "checkbox, checked"
 *     with no name, and the words beside it did nothing when clicked.
 *   - The thumb, the `on` wording and the on-icon all stated `#fff`, over a
 *     track painted `palette.main` — the one surface a white-labelled host
 *     picks. A pale brand got a white knob on a pale bar: the switch reads as
 *     OFF while it is on, which is a state a user misreads rather than a colour
 *     they dislike.
 *
 * The ink cases assert the EMITTED CSS rather than `getComputedStyle`, for the
 * reason `field-contrast.test.tsx` sets out at length: the thumb's colour is
 * declared by a descendant rule and jsdom does not resolve that cascade
 * reliably. What is worth pinning is the declaration the component makes.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Switch } from './Switch';
import { IOS_THUMB_SHADOW, TAP_TARGET_MIN, iosTrackShadow } from './Switch.metrics';
import { checkedPaint, onTrackInk, switchSx } from './Switch.styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';

/** A real seeded tenant's brand: 1.76:1 against white, which is the whole point. */
const PALE_BRAND = '#7ED957';
const DARK_BRAND = '#1A237E';

/** MUI's own dark ink, which is what a pale fill has to be labelled with. */
const DARK_INK = 'rgba(0, 0, 0, 0.87)';

const themed = (main: string): Theme => createTheme({ palette: { primary: { main } } });

/** Every rule emotion has put in the document, as one string. */
function emittedCss(): string {
  return Array.from(document.querySelectorAll('style'))
    .map((tag) => tag.textContent ?? '')
    .join('\n');
}

/**
 * The declarations THIS render added, split into rules.
 *
 * The delta matters: emotion never removes a rule, so a component asserted
 * against the whole document passes on a colour a sibling emitted three cases
 * earlier.
 */
function rulesAddedBy(paint: () => void): string[] {
  const before = emittedCss().length;
  paint();
  return emittedCss().slice(before).split('}');
}

/**
 * The `background-color` the added rules give the thumb, in one of its states.
 *
 * Matched on the whole rule rather than "the first one mentioning the thumb":
 * the hover rule names `.MuiSwitch-thumb` too, declares no colour, and comes
 * first — a `find` without the `background-color` clause reads it and reports
 * `undefined` for a component that is painting correctly.
 */
function thumbFill(rules: string[], state: 'checked' | 'resting'): string | undefined {
  const rule = rules.find((candidate) => {
    const [selector = ''] = candidate.split('{');
    const checked = selector.includes('.Mui-checked');

    return (
      candidate.includes('.MuiSwitch-thumb{') &&
      candidate.includes('background-color') &&
      checked === (state === 'checked')
    );
  });

  return rule?.match(/background-color:([^;]+)/u)?.[1];
}

/** The thumb's fill while checked, from the rules THIS render added. */
function checkedThumbFill(paint: () => void): string | undefined {
  return thumbFill(rulesAddedBy(paint), 'checked');
}

/**
 * The `border-color` the added rules give the CHECKED thumb.
 *
 * `glass` is the one variant that keeps its fill, so its separation from the
 * track lives on the edge and the fill helper above reports `undefined` for it
 * — a case written against `checkedThumbFill` would pass on a component
 * painting nothing at all.
 */
function checkedThumbBorder(paint: () => void): string | undefined {
  const rule = rulesAddedBy(paint).find((candidate) => {
    const [selector = ''] = candidate.split('{');

    return (
      candidate.includes('.MuiSwitch-thumb{') &&
      candidate.includes('border-color') &&
      selector.includes('.Mui-checked')
    );
  });

  return rule?.match(/border-color:([^;]+)/u)?.[1];
}

describe('the label names the control (FUT-1905)', () => {
  it('gives the checkbox its accessible name from the visible words', () => {
    render(<Switch label="Modo escuro" />);

    expect(screen.getByRole('checkbox', { name: 'Modo escuro' })).toBeInTheDocument();
  });

  it('toggles when the LABEL is clicked, not only the knob', () => {
    const onChange = vi.fn();
    render(<Switch label="Modo escuro" onChange={onChange} />);

    fireEvent.click(screen.getByText('Modo escuro'));

    // The affordance every other labelled control on the web has, and the one
    // this component did not: before the fix the words were decoration.
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('points the label at the input it actually names', () => {
    render(<Switch label="Modo escuro" dataTestId="dark" />);

    const input = screen.getByTestId('dark');
    expect(screen.getByTestId('dark-label')).toHaveAttribute('for', input.getAttribute('id'));
    expect(input.getAttribute('id')).toBeTruthy();
  });

  it('does not let two switches share one id', () => {
    render(
      <>
        <Switch label="Ativo" dataTestId="a" />
        <Switch label="Ativo" dataTestId="b" />
      </>,
    );

    // A `dataTestId`-derived id would look unique until two call sites reused a
    // test id — and then the second label would toggle the FIRST control.
    expect(screen.getByTestId('a').getAttribute('id')).not.toBe(
      screen.getByTestId('b').getAttribute('id'),
    );
  });

  it('honours an id the caller chose', () => {
    render(<Switch label="Modo escuro" id="theme-mode" dataTestId="dark" />);

    expect(screen.getByTestId('dark')).toHaveAttribute('id', 'theme-mode');
    expect(screen.getByTestId('dark-label')).toHaveAttribute('for', 'theme-mode');
  });

  it('keeps the test id when the caller passes inputProps of its own', () => {
    // The bug that made the id wiring possible in the first place: `inputProps`
    // was written BEFORE `{...props}`, so a caller passing any of its own
    // replaced the whole object — losing the test id every spec finds this
    // control by, and any id the label pointed at.
    render(<Switch label="Modo escuro" dataTestId="dark" inputProps={{ name: 'dark-mode' }} />);

    const input = screen.getByTestId('dark');
    expect(input).toHaveAttribute('name', 'dark-mode');
    expect(input.getAttribute('id')).toBeTruthy();
  });
});

describe('the description, which is not part of the name', () => {
  it('is pointed at by aria-describedby rather than folded into the label', () => {
    render(<Switch label="Modo escuro" description="Segue o tema do seu sistema" dataTestId="dark" />);

    const input = screen.getByTestId('dark');
    // Named by the label alone — a two-line explanation read out as the
    // control's NAME is worse than no description at all.
    expect(screen.getByRole('checkbox', { name: 'Modo escuro' })).toBe(input);
    expect(document.getElementById(input.getAttribute('aria-describedby') ?? '')).toHaveTextContent(
      'Segue o tema do seu sistema',
    );
  });

  it('announces the helper line, which is where an error lands', () => {
    render(
      <Switch label="Modo escuro" error helperText="Indisponível nesta loja" dataTestId="dark" />,
    );

    const described = screen.getByTestId('dark').getAttribute('aria-describedby') ?? '';
    // Without this the control announced as "checkbox, checked" and nothing
    // else: the sentence saying WHY was on screen and out of the tree.
    expect(document.getElementById(described)).toHaveTextContent('Indisponível nesta loja');
  });

  it("keeps a caller's aria-describedby in EITHER spelling", () => {
    /*
      Top-level and inside `inputProps` are a choice of spelling, not of
      meaning. The first round of this fix read only the top-level one, so a
      caller writing it in `inputProps` had it silently dropped — trading the
      omission this component was being fixed for, for a different one.
    */
    render(
      <Switch
        label="Modo escuro"
        description="Segue o tema do seu sistema"
        inputProps={{ 'aria-describedby': 'caller-hint' }}
        dataTestId="dark"
      />,
    );

    expect(screen.getByTestId('dark').getAttribute('aria-describedby')).toMatch(/^caller-hint /u);
  });

  it("lets a caller's own inputProps keys win, which is what they did before", () => {
    // The fix for a clobber must not become a clobber the other way: every key
    // the component merely DEFAULTS stays overridable.
    render(
      <Switch
        label="Modo escuro"
        dataTestId="dark"
        // `data-testid` is not on `InputHTMLAttributes`, which is exactly why a
        // caller reaches for `inputProps` to set it.
        inputProps={{ 'data-testid': 'mine' } as React.InputHTMLAttributes<HTMLInputElement>}
      />,
    );

    expect(screen.getByTestId('mine')).toBeInTheDocument();
  });

  it("keeps a caller's own aria-describedby alongside it", () => {
    render(
      <Switch
        label="Modo escuro"
        description="Segue o tema do seu sistema"
        aria-describedby="hint"
        dataTestId="dark"
      />,
    );

    expect(screen.getByTestId('dark').getAttribute('aria-describedby')).toMatch(/^hint /u);
  });
});

describe('the disabled control', () => {
  it('does not dress its label as clickable', () => {
    // The label toggles nothing while the control is disabled, so the cursor
    // that promises otherwise is a lie the pointer tells before the click.
    render(<Switch label="Modo escuro" disabled dataTestId="dark" />);

    expect(screen.getByTestId('dark-label')).not.toHaveStyle({ cursor: 'pointer' });
  });

  it('still dresses an enabled one', () => {
    render(<Switch label="Modo escuro" dataTestId="live" />);

    expect(screen.getByTestId('live-label')).toHaveStyle({ cursor: 'pointer' });
  });
});

describe('the tap target (FUT-1905 §2)', () => {
  it('gives the label the floor no switch size can reach', () => {
    // `SWITCH_SIZES.xl` is 34px tall, so this cannot be bought by passing a
    // bigger `size` — the label is what clears 40.
    render(<Switch label="Modo escuro" dataTestId="dark" />);

    // `TAP_TARGET_MIN` px through the type scale: its rem at the default 16px root.
    expect(screen.getByTestId('dark-label')).toHaveStyle({ minHeight: `${TAP_TARGET_MIN / 16}rem` });
  });

  it('leaves the row alone where a description already makes it taller', () => {
    render(<Switch label="Modo escuro" description="uma explicação" dataTestId="dark" />);

    expect(screen.getByTestId('dark-label')).not.toHaveStyle({ minHeight: `${TAP_TARGET_MIN / 16}rem` });
  });
});

describe('the glass thumb separates from a tenant track (FUT-2067)', () => {
  /*
    THE EXEMPTION THAT DID NOT HOLD.

    FUT-1924 left `glass` alone on the argument that a translucent thumb MEANS
    to show the track through itself, so painting it opaque would repaint the
    variant. The fill is still not touched — but `SWITCH_GLASS.thumbAlpha` is
    0.9, so the knob is nine parts paper to one part track, and on a pale brand
    that composites to within about 1.1:1 of the bar it sits on. "You can see
    the track through it" was a claim about a number that does not say it.

    So the edge does the separating, at the same ink the opaque thumb gets.
  */
  it('outlines a PALE brand in the ink that reads on it', () => {
    const border = checkedThumbBorder(() => {
      render(
        <ThemeProvider theme={themed(PALE_BRAND)}>
          <Switch checked glass />
        </ThemeProvider>,
      );
    });

    expect(border).toBe(DARK_INK);
  });

  it('leaves a DARK brand white, so this is a correction and not a repaint', () => {
    const border = checkedThumbBorder(() => {
      render(
        <ThemeProvider theme={themed(DARK_BRAND)}>
          <Switch checked glass />
        </ThemeProvider>,
      );
    });

    expect(border).toBe('#fff');
  });

  it('still does not repaint the glass fill', () => {
    // The half the exemption was right about. If this ever reports a colour,
    // the variant has been turned into the opaque one under a different name.
    const fill = checkedThumbFill(() => {
      render(
        <ThemeProvider theme={themed(PALE_BRAND)}>
          <Switch checked glass />
        </ThemeProvider>,
      );
    });

    expect(fill).toBeUndefined();
  });

  it('keeps the quiet hairline at REST, where no tenant colour is involved', () => {
    // The resting track is `action.disabled` washed over the page. Deriving an
    // outline from a colour the tenant did not choose would be a repaint with
    // nothing to fix, which is the same split `checkedInk` makes for the fill.
    const border = checkedThumbBorder(() => {
      render(
        <ThemeProvider theme={themed(PALE_BRAND)}>
          <Switch glass />
        </ThemeProvider>,
      );
    });

    expect(border).toBeUndefined();
  });
});

describe('the ink on a tenant-coloured track (FUT-1924)', () => {
  it('labels a PALE brand with dark ink', () => {
    const fill = checkedThumbFill(() => {
      render(
        <ThemeProvider theme={themed(PALE_BRAND)}>
          <Switch checked />
        </ThemeProvider>,
      );
    });

    expect(fill).toBe(DARK_INK);
  });

  it('leaves a DARK brand white, which is what it always was', () => {
    const fill = checkedThumbFill(() => {
      render(
        <ThemeProvider theme={themed(DARK_BRAND)}>
          <Switch checked />
        </ThemeProvider>,
      );
    });

    // The half that proves this is a correction and not a repaint: a brand the
    // white knob was always right on keeps it.
    expect(fill).toBe('#fff');
  });

  it('hands the on-icon the same ink as the thumb it sits beside', () => {
    // The icons are drawn as components rather than styles, so they reach the
    // decision through `onTrackInk` — a second copy of the rule would be a
    // second thing to get wrong.
    expect(onTrackInk(themed(PALE_BRAND), {})).toBe(DARK_INK);
    expect(onTrackInk(themed(DARK_BRAND), {})).toBe('#fff');
  });

  it('reads the whole gradient BAR, not the colour at the middle of it', () => {
    /*
      `gradient` paints the track `light → main → dark`, so the thumb travels
      over all three. Judged by `main` alone this teal takes dark ink, at
      4.86:1 — and the bar's own dark end is `rgb(0, 95, 86)`, where that same
      ink is 2.78:1. The three stops and their one ink are calculated together,
      so whichever ink it is reads on every stop the bar really paints.
    */
    const teal = themed('#00897b');
    const { fills, ink } = checkedPaint(teal, { gradient: true }, teal.palette.primary);

    expect(onTrackInk(teal, { gradient: true })).toBe(ink);
    expect(fills).toHaveLength(3);
    for (const fill of fills) expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(4.5);
  });

  it('keeps the RESTING thumb white, over a track no tenant picked', () => {
    /*
      The same pale brand on a DARK page, which is a theme no case above has
      rendered — emotion emits a rule once per hash, so re-rendering a
      combination already on screen adds nothing to the delta and the rule would
      be looked for in an empty string.
    */
    const rules = rulesAddedBy(() => {
      render(
        <ThemeProvider theme={createTheme({ palette: { mode: 'dark', primary: { main: PALE_BRAND } } })}>
          <Switch />
        </ThemeProvider>,
      );
    });
    // The resting track is `action.disabled` washed over the page, which no
    // tenant chooses — so this one was never the defect, and a fix that
    // repainted it would be a redesign wearing a bug fix's clothes.
    expect(thumbFill(rules, 'resting')).toBe('#fff');
  });
});

describe('the words of the `label` variant', () => {
  it('shows only the word of the state it is in, the on one in the ink of the fill', () => {
    const theme = themed(PALE_BRAND);
    const sx = switchSx(theme, { customVariant: 'label', onText: 'ON', offText: 'OFF' });
    const resting = sx['& .MuiSwitch-track'] as CSSObject;
    const base = sx['& .MuiSwitch-switchBase'] as CSSObject;
    const checked = (base['&.Mui-checked'] as CSSObject)['& + .MuiSwitch-track'] as CSSObject;

    expect(resting['&::before']).toBeUndefined();
    expect(resting['&::after']).toMatchObject({ content: '"OFF"', color: theme.palette.text.secondary });
    expect(checked['&::before']).toMatchObject({ content: '"ON"', color: DARK_INK });
    // The thumb covers only part of the off word, and its grey is for the resting track.
    expect(checked['&::after']).toEqual({ content: '""' });
  });
});

describe.each(['light', 'dark'] as const)('the gradient of the checked track, %s', (mode) => {
  it.each([4.5, 7].flatMap((text) => [undefined, '#0E9F6E', '#D42B1F', '#1565C0'].map((primary) => ({ text, primary }))))(
    'holds $text under the thumb and the word at each stop, $primary',
    ({ text, primary }) => {
      const theme = createTheme(
        muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })),
      );
      const base = switchSx(theme, { gradient: true })['& .MuiSwitch-switchBase'] as CSSObject;
      const checked = base['&.Mui-checked'] as CSSObject;
      const track = checked['& + .MuiSwitch-track'] as CSSObject;
      const stops = String(track.background).match(/#[0-9a-f]{3,8}|rgba?\([^)]*\)/gi) ?? [];

      expect(stops).toHaveLength(3);
      for (const stop of stops) expect(exactSeen(String(checked.color), stop)).toBeGreaterThanOrEqual(text);
    },
  );
});

describe('the iOS shadows scale with the type like every other length (FUT-2598)', () => {
  /** The `box-shadow` the web gives the iOS thumb and track under `theme`. */
  const iosShadows = (theme: Theme) => {
    const sx = switchSx(theme, { customVariant: 'ios' });
    return {
      thumb: String((sx['& .MuiSwitch-thumb'] as CSSObject).boxShadow),
      track: String((sx['& .MuiSwitch-track'] as CSSObject).boxShadow),
    };
  };

  /** A rem length back to the px it renders at on a 16px root. */
  const asPx = (css: string) => css.replace(/(\d*\.?\d+)rem/gu, (_, n: string) => `${Number(n) * 16}px`);

  it('draws the thumb shadow and the track inset through a compact type scale', () => {
    const dense = createTheme({ typography: { fontSize: 12 } });
    const r = (px: number) => dense.typography.pxToRem(px);
    const { thumb, track } = iosShadows(dense);

    expect(thumb).toContain(`0 ${r(3)} ${r(1)} 0`);
    expect(thumb).toContain(`0 ${r(3)} ${r(8)} 0`);
    expect(thumb).toContain(`0 ${r(1)} 0 0`);
    expect(track).toContain(`inset 0 0 0 ${r(0.5)}`);
    expect(track).toContain(`inset 0 ${r(2)} ${r(3)}`);
  });

  it('renders the px native draws, at MUI defaults', () => {
    const { thumb, track } = iosShadows(createTheme());

    expect(asPx(thumb)).toBe(IOS_THUMB_SHADOW);
    expect(asPx(track)).toBe(iosTrackShadow());
  });
});
