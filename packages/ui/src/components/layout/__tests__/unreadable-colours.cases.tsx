import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { maybeOver } from '../../../tokens/role-paint';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { statedMark } from '../../../tokens/words-on-fill';

/**
 * A COLOUR NO RATIO CAN BE READ FROM IS LEFT AS IT IS, NEVER THROWN ON (FUT-8236).
 *
 * A host may write `transparent`, a CSS variable or a keyword in its palette, and the browser paints it. A part that
 * calculates its ink from that colour has nothing to calculate, so it has to draw with what the host wrote.
 */

const UNREADABLE = ['transparent', 'var(--x)', 'inherit', 'currentColor', 'color(display-p3 0 0 0)'] as const;

type Unreadable = (typeof UNREADABLE)[number];

const ROLES = ['primary', 'secondary', 'neutral', 'success', 'warning', 'danger', 'info'] as const;

type Role = (typeof ROLES)[number];
type Palette = UiTheme['palette'];

const TOKENS: Record<string, (palette: Palette, colour: string) => Partial<Palette>> = {
  ...Object.fromEntries(ROLES.map((role) => [`${role}.main`, (palette: Palette, main: string) => ({ [role]: { ...palette[role], main } })])),
  'background.paper': ({ background }, paper) => ({ background: { ...background, paper } }),
  'action.active': ({ action }, active) => ({ action: { ...action, active } }),
  'action.hover': ({ action }, hover) => ({ action: { ...action, hover } }),
  'action.selected': ({ action }, selected) => ({ action: { ...action, selected } }),
  'text.secondary': ({ text }, secondary) => ({ text: { ...text, secondary } }),
  divider: (_palette, divider) => ({ divider }),
};

/** The roles an `EVERY_ROLE` part draws its light or shadow from. */
export const EVERY_ROLE = ROLES.filter((role) => role !== 'neutral').map((role) => `${role}.main`);

/** Where the parts are drawn, and in which mode. The tint is of a colour that can be read: a `Box` has never drawn another. */
const placesFor = (role: Role) =>
  [
    { place: 'page', mode: 'light', around: {} },
    { place: 'fill', mode: 'dark', around: { bg: 'primary' } },
    { place: 'tint', mode: 'light', around: { tint: { color: role === 'primary' ? 'info' : 'primary', alpha: 0.12 } } },
  ] as const;

const themeWith = (mode: 'light' | 'dark', token: string, colour: string): UiTheme => {
  const theme = createUiTheme({ mode });
  return { ...theme, palette: { ...theme.palette, ...TOKENS[token]?.(theme.palette, colour) } };
};

const noop = (): void => undefined;

type Name =
  | 'AnimatedIcon' | 'Avatar' | 'Box' | 'Button' | 'Card' | 'Collapsible' | 'Dashboard' | 'DashboardInfo' | 'EmptyState' | 'ErrorState' | 'Fact'
  | 'LazyImage' | 'Ledger' | 'LoadingState' | 'Progress' | 'RowButton' | 'SectionOnboarding' | 'Separator' | 'SequenceResolver' | 'Skeleton' | 'StatCard'
  | 'StatusMark' | 'StepCardList' | 'TagList' | 'TargetCard';

const STEPS = [
  { id: 'a', title: 'a', state: 'done', answer: 'b', onChange: noop, changeLabel: 'change' },
  { id: 'b', title: 'b', state: 'current', invalid: true, error: 'x' },
  { id: 'c', title: 'c', state: 'current' },
  { id: 'd', title: 'd', state: 'todo' },
];

const SEQUENCE = {
  open: true,
  onClose: noop,
  queue: [{ key: 'a', kindLabel: 'k' }],
  renderStep: () => ({ content: 'c' }),
  done: { title: 't', confirmLabel: 'c' },
  labels: { back: 'b', close: 'c', skip: 's', step: () => 's', introStep: 'i', doneStep: 'd', progress: 'p', failed: 'f' },
};

const INTRO = { title: 't', description: 'd', categories: [{ label: 'l', description: 'd', count: 1, onPick: noop }], startAllLabel: 's', onStartAll: noop };

/** A card's accent has names of its own for the roles it takes. */
const ACCENTS: Partial<Record<Role, string>> = { success: 'success', warning: 'warning', info: 'info', danger: 'error' };

type Parts = Record<string, React.ReactElement>;

/** Every part whose colours are calculated, in the looks that read another one; those that take a role, in `role`. */
export const partsOf = (kit: Record<Name, React.ElementType>, role: Role): Parts => ({
  Avatar: <kit.Avatar fallback="a" color={role} />,
  ...Object.fromEntries(['glow', 'pulse', 'interactive', 'bordered'].map((look) => [`Avatar ${look}`, <kit.Avatar key="a" fallback="a" color={role} {...{ [look]: true }} />])),
  Progress: <kit.Progress value={40} variant="circular" showLabel color={role} />,
  'Progress track': <kit.Progress value={40} variant="circular" color={role} track />,
  'Progress on a role': <kit.Progress value={40} variant="circular" color="info" track={role} />,
  'Progress timed': <kit.Progress fillMs={9} color={role} />,
  'Progress timed on a role': <kit.Progress fillMs={9} color="info" track={role} />,
  'Progress held': <kit.Progress fillMs={9} color="info" track paused />,
  'Avatar loading': <kit.Avatar fallback="a" color={role} loading />,
  AnimatedIcon: <kit.AnimatedIcon>i</kit.AnimatedIcon>,
  'Card accent': <kit.Card accent={ACCENTS[role] ?? 'primary'}>c</kit.Card>,
  Box: <kit.Box bg={role} borderColor={role} bordered>b</kit.Box>,
  ...Object.fromEntries(['online', 'away', 'busy', 'offline'].map((status) => [`Avatar ${status}`, <kit.Avatar key="a" fallback="a" status={status} />])),
  ...Object.fromEntries(['glow', 'gradient', 'glass', 'elevated'].map((look) => [`AnimatedIcon ${look}`, <kit.AnimatedIcon key="a" glow={look === 'glow'} gradient={look === 'gradient'} glass={look === 'glass'} shadow={look}>i</kit.AnimatedIcon>])),
  ...Object.fromEntries(['elevated', 'outlined', 'glass', 'gradient', 'section'].map((variant) => [`Card ${variant}`, <kit.Card key="a" variant={variant} interactive>c</kit.Card>])),
  ...Object.fromEntries(['glow', 'pulse', 'loading'].map((look) => [`Card ${look}`, <kit.Card key="a" {...{ [look]: true }}>c</kit.Card>])),
  'Box done': <kit.Box doneRing>b</kit.Box>,
  ...Object.fromEntries(['success', 'warning', 'error', 'info', 'neutral'].map((tone) => [`StatusMark ${tone}`, <kit.StatusMark key="a" tone={tone} glyph="!" label="l" />])),
  ...Object.fromEntries(['up', 'down', 'neutral'].map((direction) => [`StatCard ${direction}`, <kit.StatCard key="a" label="l" value="1" hint="h" delta={{ value: '1%', direction }} />])),
  StepCardList: <kit.StepCardList items={STEPS} />,
  TargetCard: <kit.TargetCard heading="h" onClick={noop}>c</kit.TargetCard>,
  'TargetCard primary': <kit.TargetCard heading="h" bg="primary" onClick={noop}>c</kit.TargetCard>,
  ...Object.fromEntries(['solid', 'outline', 'ghost'].map((variant) => [`Button ${variant}`, <kit.Button key="a" color={role} variant={variant}>b</kit.Button>])),
  RowButton: <kit.RowButton onClick={noop}>r</kit.RowButton>,
  'RowButton ink': <kit.RowButton hover="ink" onClick={noop}>r</kit.RowButton>,
  Collapsible: <kit.Collapsible defaultOpen open trigger="t">c</kit.Collapsible>,
  Separator: <kit.Separator />,
  Skeleton: <kit.Skeleton />,
  EmptyState: <kit.EmptyState title="t" description="d" helpLink={{ label: 'h', href: '#' }} />,
  ErrorState: <kit.ErrorState title="t" message="m" onRetry={noop} />,
  LoadingState: <kit.LoadingState message="m" />,
  'LoadingState skeleton': <kit.LoadingState variant="skeleton" message="m" />,
  'LazyImage spinner': <kit.LazyImage src="#" alt="a" lazy={false} loadingState="spinner" width={9} height={9} />,
  SectionOnboarding: <kit.SectionOnboarding status="configured" title="t" configuredSummary="s" startLabel="s" editLabel="e" collapseLabel="c" />,
  'SectionOnboarding to do': <kit.SectionOnboarding status="unconfigured" title="t" startLabel="s" editLabel="e" collapseLabel="c" />,
  Fact: <kit.Fact label="l" value="1" />,
  Ledger: <kit.Ledger lines={[{ label: 'l', value: 'v' }]} total={{ label: 't', value: '1' }} />,
  TagList: <kit.TagList items={['a']} empty="none" />,
  Dashboard: <kit.Dashboard><kit.DashboardInfo title="t" ariaLabel="about">a</kit.DashboardInfo></kit.Dashboard>,
  SequenceResolver: <kit.SequenceResolver {...SEQUENCE} intro={INTRO} />,
  'SequenceResolver step': <kit.SequenceResolver {...SEQUENCE} />,
});

/** Keeps what one part throws from the others, and says it. */
class Kept extends React.Component<{ children: React.ReactNode; onThrow: (error: unknown) => void }, { thrown: boolean }> {
  state = { thrown: false };
  static getDerivedStateFromError = (): { thrown: boolean } => ({ thrown: true });
  componentDidCatch(error: unknown): void {
    this.props.onThrow(error);
  }
  render(): React.ReactNode {
    return this.state.thrown ? null : this.props.children;
  }
}

/** Draws `parts` under `theme` in a `Box` with the props of `around`, and points at them where the renderer calculates on a press. */
type Draw = (theme: UiTheme, parts: React.ReactElement, around: object) => void;

/** What `main` throws on already, by part: the tokens it cannot be drawn with. */
export type Thrown = Record<string, readonly string[]>;

/** `thrown` for the colours MUI cannot read either, and `onColor` for `color()`, which it can. */
export const thrownBy = (thrown: Thrown, onColor: Thrown) => (colour: Unreadable): Thrown => (colour.startsWith('color(') ? onColor : thrown);

/** Every part is drawn, those that throw on main too: a part throws with the tokens stated for it, and with no other. */
export function unreadableColourCases(renderer: string, onMain: (colour: Unreadable) => Thrown, parts: (role: Role) => Parts, draw: Draw): void {
  describe(`a colour no ratio can be read from, ${renderer}`, () => {
    it.each(UNREADABLE)('gives %s back as the layer it is, and calculates no ink on another in its place', (colour) => {
      expect(maybeOver(colour)).toBe(colour);
      const theme = createUiTheme({ mode: 'light' });
      const { secondary } = theme.palette.text;
      expect(statedMark(theme, secondary, [maybeOver(colour)])).toBe(statedMark(theme, secondary));
    });

    it.each(Object.keys(TOKENS).flatMap((token) => UNREADABLE.map((colour) => [token, colour] as const)))('draws every part with %s as %s, but those main throws on', (token, colour) => {
      const thrown = new Map<string, string>();
      const role = ROLES.find((name) => token === `${name}.main`) ?? 'primary';
      const all = Object.entries(parts(role));
      for (const { place, mode, around } of placesFor(role)) {
        const kept = all.map(([name, part]) => (
          <Kept key={name} onThrow={(error) => thrown.set(name, `${name}, ${place}: ${String(error).split('\n')[0]}`)}>{part}</Kept>
        ));
        draw(themeWith(mode, token, colour), <>{kept}</>, around);
      }
      const stated = all.map(([name]) => name).filter((name) => onMain(colour)[name]?.includes(token));
      expect([...thrown].filter(([name]) => !stated.includes(name)).map(([, said]) => said)).toEqual([]);
      expect(stated.filter((name) => !thrown.has(name))).toEqual([]);
    });
  });
}
