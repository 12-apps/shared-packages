/**
 * What a DEVICE is told. react-native-web drops these props, so they are read
 * off the elements handed to React Native.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SettingGroup } from './SettingGroup.native';
import { SettingToggle } from './SettingToggle.native';
import { PT_BR_SETTING_SWITCH_COPY as COPY } from '../../../pt-BR';

type Drawn = Record<string, unknown>;
const drawn: Drawn[] = [];

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const recorded = (name: 'Pressable' | 'Text' | 'View' | 'ActivityIndicator') =>
    React.forwardRef<unknown, Drawn>((props, ref) => {
      drawn.push({ ...props, element: name });
      return React.createElement(actual[name] as React.ElementType, { ...props, ref });
    });
  return {
    ...actual,
    Pressable: recorded('Pressable'),
    Text: recorded('Text'),
    View: recorded('View'),
    ActivityIndicator: recorded('ActivityIndicator'),
  };
});

afterEach(() => {
  drawn.length = 0;
});

const lastWhere = (match: (props: Drawn) => boolean): Drawn | undefined => drawn.filter(match).at(-1);
const byId = (testID: string): Drawn | undefined => lastWhere((props) => props.testID === testID);

const QUIET = { accessible: false, importantForAccessibility: 'no' };

describe('a setting on a device', () => {
  it('has the switch say the title and the summary, and the texts themselves not be stops', () => {
    render(<SettingToggle title="Avisos" summary="Um resumo" checked={false} onChange={vi.fn()} copy={COPY} testID="s" />);
    expect(byId('s-switch')).toMatchObject({ 'aria-label': 'Avisos', accessibilityHint: 'Um resumo' });
    expect(byId('s-title')).toMatchObject(QUIET);
    expect(byId('s-summary')).toMatchObject(QUIET);
    expect(byId('s')).toMatchObject({ accessible: false, tabIndex: -1 });
  });

  it('leaves a node summary readable, and puts only the error in the hint', async () => {
    render(
      <SettingToggle title="Avisos" summary={<Text>Um resumo</Text>} checked={false} copy={COPY} testID="s"
        onChange={() => Promise.reject(new Error('x'))} />,
    );
    expect(byId('s-switch')?.accessibilityHint).toBeUndefined();
    expect(byId('s-summary')).not.toHaveProperty('accessible');
    expect(byId('s-summary')).not.toHaveProperty('importantForAccessibility');
    await act(async () => fireEvent.click(screen.getByTestId('s-switch')));
    expect(byId('s-switch')?.accessibilityHint).toBe(COPY.saveFailed);
    expect(byId('s-error')).toMatchObject({ role: 'alert', accessibilityLiveRegion: 'assertive' });
  });

  it('adds the error to a text summary in the hint', async () => {
    render(
      <SettingToggle title="Avisos" summary="Um resumo" checked={false} copy={COPY} testID="s"
        onChange={() => Promise.reject(new Error('x'))} />,
    );
    await act(async () => fireEvent.click(screen.getByTestId('s-switch')));
    expect(byId('s-switch')?.accessibilityHint).toBe(`Um resumo ${COPY.saveFailed}`);
  });

  it('draws the spinner at 16 and gives the live region a size and a view of its own', () => {
    render(<SettingToggle title="Avisos" checked={false} onChange={() => new Promise(() => undefined)} copy={COPY} testID="s" />);
    fireEvent.click(screen.getByTestId('s-switch'));
    expect(lastWhere((props) => props.element === 'ActivityIndicator')).toMatchObject({ size: 16 });
    expect(lastWhere((props) => props.role === 'status')).toMatchObject({ collapsable: false, style: { width: 1, height: 1 } });
  });

  it('claims a touch on `titleAction`, whatever the control there does with it', () => {
    render(<SettingToggle title="Avisos" titleAction={<Text>?</Text>} checked={false} onChange={vi.fn()} copy={COPY} />);
    const claim = lastWhere((props) => 'onStartShouldSetResponder' in props)?.onStartShouldSetResponder as () => boolean;
    expect(claim()).toBe(true);
  });

  it('takes its own focus to the switch, never one that rose from a control inside', () => {
    render(<SettingToggle title="Avisos" checked={false} onChange={vi.fn()} copy={COPY} testID="s" />);
    const focus = vi.spyOn(screen.getByTestId('s-switch'), 'focus');
    const onFocus = byId('s')?.onFocus as (event: object) => void;
    onFocus({ target: 'control', currentTarget: 'row' });
    expect(focus).not.toHaveBeenCalled();
    act(() => onFocus({ target: 'row', currentTarget: 'row' }));
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('hides a group`s dimmed rows, and makes its title a touch and nothing more', () => {
    render(
      <SettingGroup title="Entrega" checked={false} onChange={vi.fn()} copy={COPY} inactiveHint="Ative" testID="g">
        <Text>linha</Text>
      </SettingGroup>,
    );
    expect(byId('g-dependents')).toMatchObject({ importantForAccessibility: 'no-hide-descendants', accessibilityElementsHidden: true });
    expect(byId('g-title')).toMatchObject(QUIET);
    expect(lastWhere((props) => props.element === 'Pressable' && props.role === undefined)).toMatchObject({ accessible: false, tabIndex: -1 });
  });

  it('takes a touch on a group`s title and on its switch across 40px, and no further than the line below', () => {
    render(<SettingGroup title="Entrega" checked onChange={vi.fn()} copy={COPY} inactiveHint="Ative" testID="g">{null}</SettingGroup>);
    const title = lastWhere((props) => props.element === 'Pressable' && props.role === undefined);
    // The title is one 28px line and the switch is 26px high; the next line starts 12px under them.
    expect(title?.hitSlop).toEqual({ top: 6, bottom: 6 });
    expect(byId('g-switch')?.hitSlop).toEqual({ top: 7, bottom: 7 });
  });
});
