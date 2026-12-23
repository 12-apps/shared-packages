import { act, cleanup, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PasswordStrength } from './PasswordStrength.native';
import type { PasswordStrengthProps } from './PasswordStrength.types.native';
import { EN_US_PASSWORD_STRENGTH_COPY } from '../../../en-US.form';
import { PT_BR_PASSWORD_STRENGTH_COPY as copy } from '../../../pt-BR.form';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Every prop a device is handed. react-native-web drops a hint and some
 * accessibility props before the DOM, so the page alone cannot show a leak.
 */
const handed = vi.hoisted(() => [] as Record<string, unknown>[]);
const fontScaleOf = vi.hoisted(() => vi.fn(() => 1));
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const kept = (Real: unknown) => {
    const Kept = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      handed.push(props);
      return createElement(Real as React.ComponentType<Record<string, unknown>>, { ...props, ref });
    });
    Kept.displayName = 'Kept';
    return Kept;
  };
  return {
    ...native,
    View: kept(native.View),
    Text: kept(native.Text),
    Animated: { ...native.Animated, View: kept(native.Animated.View) },
    useWindowDimensions: () => ({ width: 320, height: 640, scale: 1, fontScale: fontScaleOf() }),
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const announce = vi.fn();
const VERY_WEAK = 'abc';
const WEAK = 'Senha';
const FAIR = 'abcdefgh';
const GOOD = 'Abcdefg1';
const STRONG = 'Abcdef1!';
const BANDS = Object.values(copy.bands);

const theme = createUiTheme({ mode: 'light' });
const ui = (props: Partial<PasswordStrengthProps>) => (
  <UiProvider theme={{ mode: 'light' }}>
    <PasswordStrength copy={copy} value="" {...props} />
  </UiProvider>
);
const draw = async (props: Partial<PasswordStrengthProps> = {}) => {
  const view = render(ui(props));
  await act(async () => {});
  return {
    ...view,
    now: async (next: Partial<PasswordStrengthProps>) => {
      view.rerender(ui(next));
      await act(async () => {});
    },
  };
};
const meter = () => screen.getByRole('progressbar');
const words = () => BANDS.filter((band) => screen.queryAllByText(band).length > 0);
const rows = () => within(screen.getByRole('list')).getAllByRole('listitem').map((row) => row.textContent);
/** The props of every row drawn so far. */
const rowProps = () => handed.filter((props) => props.role === 'listitem');
/** The last style a part was given, as a device gets it. */
const styleOf = (testID: string) => {
  const props = handed.filter((each) => each.testID === testID).at(-1);
  return StyleSheet.flatten(props?.style as object) as Record<string, unknown>;
};
const textSize = (scale: number): void => void fontScaleOf.mockReturnValue(scale);
const moveLess = (asked: boolean): void => void vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(asked);

beforeEach(() => {
  handed.length = 0;
  textSize(1);
  announce.mockClear();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  AccessibilityInfo.announceForAccessibilityWithOptions = announce;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PasswordStrength (native): the meter', () => {
  it.each([
    [VERY_WEAK, 19, copy.bands.veryWeak],
    [WEAK, 35, copy.bands.weak],
    [FAIR, 54, copy.bands.fair],
    [GOOD, 79, copy.bands.good],
    [STRONG, 94, copy.bands.strong],
  ])('scores %s as the web does, and names its band', async (value, score, band) => {
    await draw({ value });
    expect(meter().getAttribute('aria-valuenow')).toBe(String(score));
    expect(meter().getAttribute('aria-valuetext')).toBe(band);
    expect(words()).toEqual([band]);
  });

  it.each(['linear', 'steps', 'circular'] as const)('is one named stop in the %s shape', async (variant) => {
    await draw({ value: GOOD, variant });
    expect(meter().getAttribute('aria-label')).toBe(copy.strengthHeading);
    expect(meter().getAttribute('aria-valuemin')).toBe('0');
    expect(meter().getAttribute('aria-valuemax')).toBe('100');
    expect(handed.find((props) => props.role === 'progressbar')?.accessible).toBe(true);
  });

  it('names no band while there is no password', async () => {
    await draw({ value: '' });
    expect(words()).toEqual([]);
    expect(screen.queryAllByTestId('strength-pill')).toHaveLength(0);
    expect(meter().getAttribute('aria-valuenow')).toBe('0');
    expect(meter().hasAttribute('aria-valuetext')).toBe(false);
  });

  it('draws no arc at zero, and one over the dial for a password', async () => {
    const { now } = await draw({ variant: 'circular' });
    expect(screen.queryAllByTestId('strength-arc')).toHaveLength(0);
    expect(screen.getByText('0%')).toBeTruthy();
    await now({ variant: 'circular', value: GOOD });
    expect(screen.getByTestId('strength-arc')).toBeTruthy();
    expect(screen.getByText('79%')).toBeTruthy();
  });

  it('draws five steps, filled up to the band', async () => {
    await draw({ variant: 'steps', value: FAIR });
    expect(screen.getAllByTestId(/^strength-step-/).map((step) => step.dataset.testid?.replace('strength-step-', ''))).toEqual([
      'completed',
      'completed',
      'active',
      'idle',
      'idle',
    ]);
  });

  it.each([
    [WEAK, 'icon-Warning'],
    [GOOD, 'icon-Security'],
    [STRONG, 'icon-CheckCircle'],
  ])('draws the band of %s with its icon', async (value, icon) => {
    await draw({ value });
    expect(within(screen.getByTestId('strength-pill')).getByTestId(icon)).toBeTruthy();
  });

  it('grows with the reader’s text size', async () => {
    textSize(2);
    await draw({ value: GOOD });
    expect(styleOf('strength-pill').minHeight).toBe(48);
  });
});

describe('PasswordStrength (native): the requirements', () => {
  it('stays on screen, nothing met, while there is no password', async () => {
    await draw();
    expect(rows()).toEqual([
      `${copy.requirements.minLength(8)}não atendido`,
      `${copy.requirements.uppercase}não atendido`,
      `${copy.requirements.lowercase}não atendido`,
      `${copy.requirements.numbers}não atendido`,
      `${copy.requirements.special}não atendido`,
    ]);
    expect(screen.getAllByTestId('close-icon')).toHaveLength(5);
  });

  it('says in words which ones are met, not by the colour alone', async () => {
    await draw({ value: WEAK });
    expect(rows()).toEqual([
      `${copy.requirements.minLength(8)}não atendido`,
      `${copy.requirements.uppercase}atendido`,
      `${copy.requirements.lowercase}atendido`,
      `${copy.requirements.numbers}não atendido`,
      `${copy.requirements.special}não atendido`,
    ]);
    expect(screen.getAllByTestId('check-icon')).toHaveLength(2);
    expect(rowProps().map((props) => props.accessible)).not.toContain(undefined);
    expect(screen.getByRole('list').getAttribute('aria-label')).toBe(copy.requirementsHeading);
  });

  it('says them in English for a host whose copy has no words for it', async () => {
    const { requirementMet: _met, requirementUnmet: _unmet, ...older } = copy;
    await draw({ copy: older, value: WEAK, requirements: { uppercase: true, numbers: true } });
    expect(rows()).toEqual([
      `${copy.requirements.uppercase}${EN_US_PASSWORD_STRENGTH_COPY.requirementMet}`,
      `${copy.requirements.numbers}${EN_US_PASSWORD_STRENGTH_COPY.requirementUnmet}`,
    ]);
  });

  it('leaves the list out when asked', async () => {
    await draw({ value: WEAK, showRequirements: false });
    expect(screen.queryAllByRole('list')).toHaveLength(0);
  });
});

describe('PasswordStrength (native): the suggestions', () => {
  const tips = () => screen.queryAllByText(`• ${copy.suggestions.uppercase}`);

  it('are given only when asked for, with a password that lacks something', async () => {
    const { now } = await draw({ value: 'abc' });
    expect(tips()).toHaveLength(0);
    await now({ showSuggestions: true, value: '' });
    expect(tips()).toHaveLength(0);
    await now({ showSuggestions: true, value: 'abc' });
    expect(tips()).toHaveLength(1);
    await now({ showSuggestions: true, value: STRONG });
    expect(screen.queryAllByText(copy.suggestionsHeading)).toHaveLength(0);
  });

  it('names the minimum it enforces when the caller set none', async () => {
    await draw({ showSuggestions: true, value: 'abc', requirements: { uppercase: true } });
    expect(screen.getByText(`• ${copy.suggestions.minLength(8)}`)).toBeTruthy();
  });
});

describe('PasswordStrength (native): what is heard', () => {
  const region = () => screen.getByTestId('strength-status');

  it('has its polite region on screen before the first band', async () => {
    const { now } = await draw({ value: '' });
    const before = region();
    expect(before.getAttribute('role')).toBe('status');
    expect(before.getAttribute('aria-live')).toBe('polite');
    expect(before.textContent).toBe('');
    await now({ value: 'abc' });
    expect(region()).toBe(before);
    expect(before.textContent).toBe(copy.bands.veryWeak);
  });

  it('keeps the region, unseen, when the label is hidden', async () => {
    await draw({ value: GOOD, showStrengthLabel: false });
    expect(screen.queryAllByText(copy.strengthHeading)).toHaveLength(0);
    expect(region().textContent).toBe(copy.bands.good);
    expect(region().getAttribute('aria-live')).toBe('polite');
    expect(styleOf('strength-status')).toMatchObject({ position: 'absolute', width: 1, height: 1 });
  });

  it('speaks on iOS when the band changes, and not on every key', async () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const { now } = await draw({ value: '' });
    for (const value of ['a', 'ab', 'abc', 'abcd', 'abcde', 'abcdef']) await now({ value });
    expect(announce.mock.calls.map(([said]) => said)).toEqual([copy.bands.veryWeak, copy.bands.weak]);
  });

  it.each(['linear', 'steps', 'circular'] as const)('never hands the password to anything, in the %s shape', async (variant) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) => vi.spyOn(console, level));
    const secret = 'Zq7!correto';
    const { container } = await draw({ value: secret, variant, showSuggestions: true });
    const seen = new Set<unknown>();
    const strings = (value: unknown): string[] => {
      if (typeof value === 'string') return [value];
      // Plain data only: an element's own props reach a device as what it renders, which is in
      // `handed` by itself, and an animated value points back at the component that made it.
      const plain = Array.isArray(value) || (typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype);
      if (!plain || React.isValidElement(value) || seen.has(value)) return [];
      seen.add(value);
      return Object.values(value).flatMap(strings);
    };
    const given = strings(handed);
    expect(given).toContain(copy.strengthHeading);
    expect(given.filter((each) => each.includes(secret))).toEqual([]);
    expect(container.innerHTML).not.toContain(secret);
    expect(announce).toHaveBeenCalled();
    expect(JSON.stringify([announce.mock.calls, logs.map((log) => log.mock.calls)])).not.toContain(secret);
  });
});

describe('PasswordStrength (native): motion', () => {
  const timed = () => vi.mocked(Animated.timing).mock.calls.map(([, config]) => config);
  beforeEach(() => {
    vi.spyOn(Animated, 'timing');
    vi.spyOn(Animated, 'loop');
  });
  const barMoves = () => timed().filter(({ useNativeDriver, toValue }) => !useNativeDriver && Number(toValue) > 1);

  it('eases the bar and breathes the band', async () => {
    moveLess(false);
    const { now } = await draw({ value: WEAK });
    await now({ value: GOOD });
    expect(barMoves().at(-1)).toMatchObject({ toValue: 79, duration: 300 });
    expect(Animated.loop).toHaveBeenCalled();
  });

  it.each([
    ['the person asked for less motion', true, true],
    ['`animated` is false', false, false],
  ])('holds still when %s', async (_why, less, animated) => {
    moveLess(less);
    const { now } = await draw({ value: WEAK, animated });
    await now({ value: GOOD, animated });
    expect(barMoves().at(-1)).toMatchObject({ toValue: 79, duration: 0 });
    expect(Animated.loop).not.toHaveBeenCalled();
    expect(styleOf('strength-pill').opacity).toBeUndefined();
  });
});

describe('PasswordStrength (native): the box', () => {
  it('takes the caller’s test id and style', async () => {
    await draw({ 'data-testid': 'senha', style: { marginTop: 12 } });
    expect(styleOf('senha')).toMatchObject({ marginTop: 12, padding: 16, borderRadius: 8 });
  });

  it('paints a met row in the theme’s green, and not an unmet one', async () => {
    await draw({ value: WEAK });
    const paints = rowProps()
      .slice(-5)
      .map((props) => (StyleSheet.flatten(props.style as object) as Record<string, unknown>).backgroundColor);
    const met = alpha(theme.palette.success.main, 0.08);
    const unmet = alpha(theme.palette.action.disabled, 0.04);
    expect(paints).toEqual([unmet, met, met, unmet, unmet]);
  });

  it('keeps its icons whole beside words that wrap', async () => {
    await draw({ value: WEAK });
    const icons = [...screen.getAllByTestId('check-icon'), ...screen.getAllByTestId('close-icon')];
    expect(icons.map((icon) => getComputedStyle(icon).flexShrink)).toEqual(['0', '0', '0', '0', '0']);
  });

  it('leaves room between the heading and a pill that drops under it', async () => {
    await draw({ value: WEAK });
    const heading = getComputedStyle(screen.getByTestId('strength-status').parentElement as Element);
    expect(heading.rowGap || heading.gap).toBe('8px');
  });
});
