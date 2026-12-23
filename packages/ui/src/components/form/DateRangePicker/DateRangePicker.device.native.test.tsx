import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { LayoutChangeEvent, PressableProps, ScrollViewProps, TextInputProps, ViewProps } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DateRangePicker } from './DateRangePicker.native';
import type { DateRangePickerProps } from './DateRangePicker.types.native';

/**
 * WHAT ONLY A DEVICE READS: props React Native Web drops, so no DOM can show
 * them. The four host views are wrapped to keep what they were last given.
 */
interface Given {
  Pressable: Map<string, PressableProps>;
  ScrollView: Map<string, ScrollViewProps>;
  TextInput: Map<string, TextInputProps>;
  View: Map<string, ViewProps>;
}
const { given, screenOf } = vi.hoisted(() => ({
  given: { Pressable: new Map(), ScrollView: new Map(), TextInput: new Map(), View: new Map() } as Given,
  screenOf: vi.fn(() => ({ width: 1280, height: 800, scale: 1, fontScale: 1 })),
}));

vi.mock('react-native', async (load) => {
  const actual = await load<Record<string, React.ElementType>>();
  const wrap = (name: keyof Given): React.ElementType => {
    const Host = actual[name] as React.ElementType;
    const Wrapped = React.forwardRef<unknown, { testID?: string }>((props, ref) => {
      given[name].set(props.testID ?? '', props);
      return <Host {...props} ref={ref} />;
    });
    Wrapped.displayName = name;
    return Wrapped;
  };
  return {
    ...actual,
    useWindowDimensions: screenOf,
    BackHandler: { addEventListener: () => ({ remove: () => undefined }) },
    Pressable: wrap('Pressable'),
    ScrollView: wrap('ScrollView'),
    TextInput: wrap('TextInput'),
    View: wrap('View'),
  };
});

beforeEach(() => {
  Object.values(given).forEach((views) => views.clear());
  screenOf.mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 });
});

const picker = (props: Partial<DateRangePickerProps> = {}): React.JSX.Element => (
  <DateRangePicker
    value={{ from: '2026-08-05', to: '2026-08-12' }}
    onChange={() => undefined}
    now={new Date('2026-08-12T12:00:00.000Z')}
    timeZone="UTC"
    numberOfMonths={2}
    testID="drp"
    {...props}
  />
);

describe('DateRangePicker (native): what a device is told', () => {
  it('speaks a rejected pair with each field, and nothing with a good one', () => {
    const { rerender } = render(picker());
    expect(given.TextInput.get('drp-from')?.accessibilityHint).toBeUndefined();
    rerender(picker({ value: { from: '2026-08-05', to: '2026-08-01' }, messages: { reversed: 'Fim antes do início' } }));
    expect(given.TextInput.get('drp-from')?.accessibilityHint).toBe('Fim antes do início');
    expect(given.TextInput.get('drp-to')?.accessibilityHint).toBe('Fim antes do início');
  });

  it('says which entry the range is', () => {
    render(picker({ value: { from: '2026-08-12', to: '2026-08-12' } }));
    expect(given.Pressable.get('drp-quick-today')?.accessibilityState).toEqual({ selected: true });
    expect(given.Pressable.get('drp-quick-yesterday')?.accessibilityState).toEqual({ selected: false });
  });

  it('picks a pill on the first tap while the keyboard is up', () => {
    screenOf.mockReturnValue({ width: 390, height: 800, scale: 1, fontScale: 1 });
    render(picker());
    expect([...given.ScrollView.values()].map((row) => row.keyboardShouldPersistTaps)).toContain('handled');
  });

  it('widens the fields with the reader’s font size', () => {
    const { unmount } = render(picker());
    const width = (): string[] => [...document.querySelectorAll<HTMLElement>('*')].map((node) => getComputedStyle(node).width);
    expect(width()).toContain('165px');
    unmount();
    screenOf.mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 2 });
    render(picker());
    expect(width()).toContain('330px');
  });

  it('follows its own width as the screen turns, and stacks the fields beside the months', () => {
    render(picker({ fieldsPlacement: 'beside', quickRanges: [] }));
    const placement = (): string | null => screen.getByTestId('drp').getAttribute('data-fields-placement');
    const pair = (): string => {
      const from = screen.getByTestId('drp-from');
      const row = [...document.querySelectorAll('*')].filter(
        (node) => node.contains(from) && node.contains(screen.getByTestId('drp-to')),
      );
      return getComputedStyle(row[row.length - 1] ?? from).flexDirection;
    };
    const turn = (width: number): void => {
      act(() => given.View.get('drp')?.onLayout?.({ nativeEvent: { layout: { width } } } as LayoutChangeEvent));
    };
    expect(placement()).toBe('below');
    turn(1100);
    expect(placement()).toBe('beside');
    expect(pair()).toBe('column');
    turn(800);
    expect(placement()).toBe('below');
    expect(pair()).toBe('row');
  });
});
