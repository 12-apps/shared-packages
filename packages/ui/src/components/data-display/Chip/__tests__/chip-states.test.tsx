/** Every state a web Chip can take is painted from the shared table (FUT-8232): jsdom hovers nothing, so the emitted rules are read. */
import MuiAvatar from '@mui/material/Avatar/index.js';
import MuiChip from '@mui/material/Chip/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { COLOURS, groundsOf, lowest, SETTINGS, themeAt, within } from './chip-outlined-ink.cases';
import { expectSeenStep, solvedAt, STEP_CASES, STEP_LOOKS } from './chip-press-step.cases';
import { Avatar } from '../../Avatar/Avatar';
import { Chip } from '../Chip';
import { type ChipLook, chipColours } from '../Chip.paint';
import { inkOn } from '../../../../tokens/hold-contrast';
import type { UiTheme } from '../../../../tokens/theme';
import { UiProvider } from '../../../../provider/UiProvider';

afterEach(cleanup);

/** The last value emitted for a selector ending in `state` on the chip's own class. */
function emitted(chip: HTMLElement, state: string, property: string): string | undefined {
  const own = [...chip.classList].filter((name) => name.startsWith('css-'));
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]) as CSSStyleRule[];
  return rules
    .filter((rule) => own.some((name) => rule.selectorText?.startsWith(`.${name}`)) && rule.selectorText.endsWith(state))
    .map((rule) => rule.style.getPropertyValue(property))
    .filter(Boolean)
    .at(-1);
}

/** A colour as the browser writes it. */
function written(color: string): string {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
}

const same = (seen: string | undefined, told: string | undefined, what: string): void => {
  expect(seen, what).toBeDefined();
  expect(written(seen ?? ''), what).toBe(written(told ?? 'transparent'));
};

const LOOKS: readonly Omit<ChipLook, 'color'>[] = [{ variant: 'filled' }, { variant: 'soft' }, { variant: 'outlined' }, { variant: 'outlined', selected: true }];
const VARIANTS = ['filled', 'soft', 'outlined'] as const;
const nothing = (): void => undefined;
/** Grounds a host gives our Avatar (`fill`): a dark one, a light one, a mid one. */
const HOST_FILLS = ['rgb(180, 40, 40)', 'rgb(255, 212, 0)', 'rgb(233, 30, 99)'] as const;

const Portrait = ({ className }: { className?: string }) => <b className={className} style={{ backgroundColor: 'rgb(9, 8, 7)' }}>A</b>;
/** A caller's component with our name, and one that also copies our statics, as a wrapping helper does. */
const Namesake = Object.assign((props: { className?: string }) => <Portrait {...props} />, { displayName: 'Avatar' });
const Wrapped = Object.assign((props: { className?: string }) => <Portrait {...props} />, Avatar);
/** Avatars that state their own look, or that the chip cannot read. */
const OWN_DISCS = {
  'an Avatar with a picture': <Avatar src="a.png" />,
  'an Avatar with a colour and a picture': <Avatar color="danger" src="a.png" />,
  'an Avatar that is loading': <Avatar color="danger" loading />,
  'an Avatar of ours with an sx': <Avatar sx={{ backgroundColor: 'rgb(1, 2, 3)' }} fallback="A" />,
  'an Avatar with an sx': <MuiAvatar sx={{ backgroundColor: 'rgb(1, 2, 3)' }}>A</MuiAvatar>,
  'an element with a style': <span style={{ backgroundColor: 'rgb(4, 5, 6)' }}>A</span>,
  'an img': <img src="a.png" alt="" />,
  "a component of the caller's": <Portrait />,
  "a component of the caller's named Avatar": <Namesake />,
  "a component of the caller's with our Avatar's statics": <Wrapped />,
};
/** What the chip under the house one is given for a colour. */
const muiColour = (color: ChipLook['color']) => (color === 'danger' ? 'error' : color === 'neutral' ? 'default' : color);

// jsdom ranks no selector over another, so what the chip lays on the disc is read from its rules.
const laidOn = (theme: UiTheme, chip: React.JSX.Element): (string | undefined)[] => {
  const { container, unmount } = render(<UiProvider theme={theme}>{chip}</UiProvider>);
  const laid = ['color', 'background-color'].map((property) => emitted(container.querySelector('.MuiChip-root') as HTMLElement, ' .MuiChip-avatar', property));
  unmount();
  return laid;
};

/** Every ground the chip declares for the disc, in the order of its rules: a browser takes the last one it can read. */
const laidGrounds = (theme: UiTheme, chip: React.JSX.Element): string[] => {
  const { container, unmount } = render(<UiProvider theme={theme}>{chip}</UiProvider>);
  const own = [...(container.querySelector('.MuiChip-root') as HTMLElement).classList].filter((name) => name.startsWith('css-'));
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]) as CSSStyleRule[];
  const grounds = rules
    .filter((rule) => own.some((name) => rule.selectorText?.startsWith(`.${name}`)) && rule.selectorText.endsWith(' .MuiChip-avatar'))
    .map((rule) => rule.style.getPropertyValue('background-color'))
    .filter(Boolean);
  unmount();
  return grounds;
};

describe.each(SETTINGS)('a Chip in every state, %s, words at %s and marks at %s', (mode, text, nonText) => {
  const theme = themeAt(mode, [text, nonText]);

  it.each(COLOURS)('paints %s from the shared table at rest, hovered and focused', (color) => {
    for (const look of LOOKS) {
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" color={color} {...look} icon={<svg />} onClick={nothing} deletable onDelete={nothing} dataTestId="chip" />
        </UiProvider>,
      );
      const chip = screen.getByTestId('chip');
      const [rest, pressed] = (['rest', 'pressed'] as const).map((state) => chipColours(theme, { ...look, color }, state));
      const inFocus = look.variant === 'filled' ? pressed : rest;
      for (const [state, told] of [['.MuiChip-clickable:hover', pressed], ['.Mui-focusVisible', inFocus]] as const) {
        const what = `${JSON.stringify(look)} ${state}`;
        same(emitted(chip, state, 'color'), told?.words, `${what} words`);
        same(emitted(chip, state, 'background-color'), told?.ground, `${what} ground`);
        same(emitted(chip, `${state} .MuiChip-icon`, 'color'), told?.mark, `${what} icon`);
        same(emitted(chip, `${state} .MuiChip-deleteIcon`, 'color'), told?.mark, `${what} delete glyph`);
        if (look.variant === 'outlined') same(emitted(chip, state, 'border-color'), told?.mark, `${what} border`);
      }
      same(getComputedStyle(chip.querySelector('.MuiChip-icon') as Element).color, rest?.mark, `${JSON.stringify(look)} icon at rest`);
      unmount();
    }
  });

  it.each(COLOURS)('leaves the disc of an avatar that states its own look alone in %s', (color) => {
    for (const [what, avatar] of Object.entries(OWN_DISCS)) {
      const untouched = laidOn(theme, <MuiChip label="a" color={muiColour(color)} avatar={avatar} />);
      for (const variant of VARIANTS) {
        expect(laidOn(theme, <Chip label="a" color={color} variant={variant} avatar={avatar} />), `${variant}, ${what}`).toEqual(untouched);
      }
    }
  });

  it.each(COLOURS)("dresses the disc of MUI's own Avatar that states no look in %s", (color) => {
    const { words, ground } = chipColours(theme, { variant: 'filled', color }, 'pressed');
    for (const variant of VARIANTS) {
      const [ink, disc] = laidOn(theme, <Chip label="a" color={color} variant={variant} avatar={<MuiAvatar>A</MuiAvatar>} />);
      same(ink, words, `${variant} initials`);
      same(disc, ground, `${variant} disc`);
    }
  });

  it.each(COLOURS)("keeps our Avatar's own ground and ink in %s, a colour stated or not", (color) => {
    for (const [index, own] of [undefined, ...COLOURS].entries()) {
      const avatar = <Avatar color={own} fallback="A" dataTestId="alone" />;
      const { unmount } = render(<UiProvider theme={theme}>{avatar}</UiProvider>);
      const { color: ink, backgroundColor: ground } = getComputedStyle(screen.getByTestId('alone'));
      unmount();
      const variant = VARIANTS[index % VARIANTS.length];
      const [words, disc] = laidOn(theme, <Chip label="a" color={color} variant={variant} avatar={avatar} />);
      same(words, ink, `${variant}, Avatar ${own ?? 'with no colour'} initials`);
      same(disc, ground, `${variant}, Avatar ${own ?? 'with no colour'} disc`);
    }
  });

  it('keeps the ground a host gave our Avatar, under the initials that read on it', () => {
    for (const [index, fill] of HOST_FILLS.entries()) {
      const color = COLOURS[(index + 4) % COLOURS.length];
      const avatar = <Avatar color={COLOURS[index % COLOURS.length]} fill={fill} fallback="A" dataTestId="alone" />;
      const { unmount } = render(<UiProvider theme={theme}>{avatar}</UiProvider>);
      const { color: ink, backgroundColor: ground } = getComputedStyle(screen.getByTestId('alone'));
      unmount();
      expect(ground, `${fill} alone`).toBe(fill);
      const [, accent] = laidOn(theme, <Chip label="a" color={color} avatar={<Avatar color={COLOURS[index % COLOURS.length]} fallback="A" />} />);
      for (const variant of VARIANTS) {
        const [words, disc] = laidOn(theme, <Chip label="a" color={color} variant={variant} avatar={avatar} />);
        same(disc, fill, `${variant}, disc on ${fill}`);
        expect(laidGrounds(theme, <Chip label="a" color={color} variant={variant} avatar={avatar} />), `${variant}, the accent before ${fill}`).toEqual([accent, fill]);
        same(words, ink, `${variant}, initials on ${fill}`);
      }
    }
  });

  it.each(COLOURS)("draws an avatar's disc in %s with an ink that reads on it", (color) => {
    for (const variant of VARIANTS) {
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" color={color} variant={variant} avatar={<span>A</span>} dataTestId="chip" />
        </UiProvider>,
      );
      const disc = getComputedStyle(screen.getByTestId('chip').querySelector('.MuiChip-avatar') as Element);
      const told = chipColours(theme, { variant: 'filled', color }, 'pressed');
      same(disc.color, told.words, `${variant} initials`);
      same(disc.backgroundColor, told.ground, `${variant} disc`);
      const discs = groundsOf(theme, getComputedStyle(screen.getByTestId('chip')).backgroundColor).map((under) => inkOn(disc.backgroundColor, under));
      expect(lowest(disc.color, discs), `${variant} initials read`).toBeGreaterThanOrEqual(within(theme, text, discs));
      unmount();
    }
  });
});

describe.each(STEP_CASES)('a hovered Chip where the tints are solved: $primary, $mode, words at $text', (setting) => {
  const theme = solvedAt(setting);

  it("draws our Avatar's initials in an ink that reads on its own ground, whatever the two colours", () => {
    for (const [index, own] of [undefined, ...COLOURS].entries()) {
      for (const color of ['neutral', COLOURS[index % COLOURS.length]] as const) {
        const [ink = '', disc = ''] = laidOn(theme, <Chip label="a" color={color} avatar={<Avatar color={own} fallback="A" />} />);
        expect(lowest(ink, [disc]), `Avatar ${own ?? 'with no colour'} in a ${color} chip`).toBeGreaterThanOrEqual(within(theme, setting.text, [disc]));
      }
    }
  });

  it('moves its ground from the one at rest, and still reads on it', () => {
    for (const look of STEP_LOOKS) {
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" {...look} icon={<svg />} onClick={nothing} deletable onDelete={nothing} dataTestId="chip" />
        </UiProvider>,
      );
      const chip = screen.getByTestId('chip');
      const hovered = (part: string, property: string): string => emitted(chip, `.MuiChip-clickable:hover${part}`, property) ?? 'not emitted';
      const { backgroundColor, color } = getComputedStyle(chip);
      const glyph = hovered(' .MuiChip-deleteIcon', 'color');
      const rest = { ground: backgroundColor, words: color, icon: color, glyph: color };
      const pressed = { ground: hovered('', 'background-color'), words: hovered('', 'color'), icon: hovered(' .MuiChip-icon', 'color'), glyph };
      expectSeenStep(theme, rest, look.variant === 'outlined' ? { ...pressed, border: hovered('', 'border-color') } : pressed, JSON.stringify(look));
      unmount();
    }
  });
});
