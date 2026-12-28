/**
 * The `Tooltip` over a setting that is off: on Android its switch is the one stop,
 * named by the title and reading the rest, and the row still opens by touch.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { PT_BR_SETTING_SWITCH_COPY as COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { SettingGroup } from '../../layout/SettingCard/SettingGroup.native';
import { SettingToggle } from '../../layout/SettingCard/SettingToggle.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

type Drawn = Record<string, unknown>;
/** react-native-web drops `accessible`, the hint and a text's layout event: the props are kept here. */
const { pressed, texts } = vi.hoisted(() => ({ pressed: [] as Array<Record<string, unknown>>, texts: [] as Array<Record<string, unknown>> }));
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const kept = (Host: unknown, into: Drawn[]) => {
    const Kept = forwardRef<unknown, Drawn>((props, ref) => {
      into.push(props);
      return createElement(Host as React.ComponentType<Drawn>, { ...props, ref });
    });
    Kept.displayName = 'Kept';
    return Kept;
  };
  return {
    ...native,
    Pressable: kept(native.Pressable, pressed),
    Text: kept(native.Text, texts),
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const on = (os: 'ios' | 'android'): void => void vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
beforeEach(() => {
  pressed.splice(0);
  texts.splice(0);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const last = (list: Drawn[], match: (props: Drawn) => boolean): Drawn => list.filter(match).at(-1) ?? {};
const given = (testID: string): Drawn => last(pressed, (props) => props.testID === testID);
/** A `SettingGroup`'s title has no test id: it is the one with a hit slop of its own. */
const title = (): Drawn => last(pressed, (props) => props.hitSlop !== undefined && props.testID === undefined);
const call = (press: unknown): void => act(() => (press as () => void)());

const setting = (props: Drawn) => <SettingToggle title="Avisos" summary="Resumo" checked onChange={vi.fn()} copy={COPY} testID="s" {...props} />;
const group = (props: Drawn) => (
  <SettingGroup title="Avisos" summary="Resumo" inactiveHint="Ligue antes" checked onChange={vi.fn()} copy={COPY} testID="s" {...props}>
    <Text>Dentro</Text>
  </SettingGroup>
);

/** A setting that is off; with `failed`, it was turned off after its save was refused. */
const offSetting = async (make: typeof setting, failed: boolean, checked = true): Promise<ReturnType<typeof vi.fn>> => {
  const onChange = vi.fn(() => Promise.reject(new Error('não')));
  const tree = (disabled: boolean) => (
    <UiProvider>
      <PortalHost>
        <Tooltip title="Dica" data-testid="tip">
          {make({ onChange, disabled, checked })}
        </Tooltip>
      </PortalHost>
    </UiProvider>
  );
  const view = render(tree(!failed));
  if (failed) {
    fireEvent.click(screen.getByRole('switch'));
    await screen.findByRole('alert');
    pressed.splice(0);
    view.rerender(tree(true));
  }
  return onChange;
};

describe.each(['no save error', 'a save error'])('a setting that is off on Android, with %s', (state) => {
  beforeEach(() => on('android'));
  const failed = state === 'a save error';

  it.each([
    ['SettingToggle', setting, true, () => given('s')],
    ['SettingGroup', group, false, title],
  ])('has the switch of a %s for its one stop, and still opens by touch', async (_name, make, checked, area) => {
    const onChange = await offSetting(make, failed, checked);
    expect(given('tip-trigger').accessible).toBe(false);
    expect(new Set(pressed.filter((props) => props.accessible !== false).map((props) => props.testID))).toEqual(new Set(['s-switch']));
    expect(given('s-switch')).toMatchObject({
      'aria-label': 'Avisos',
      'aria-checked': checked,
      disabled: true,
      accessibilityHint: ['Resumo', ...(failed ? [COPY.saveFailed] : []), 'Dica'].join(' '),
    });
    // The line of an inactive group is not the switch's to say: it stays a text the reader reaches.
    if (!checked) expect(last(texts, (props) => props.children === 'Ligue antes').accessible).not.toBe(false);
    call(area().onPress);
    expect(screen.getByTestId('tip-content')).toBeInTheDocument();
    call(area().onPress);
    call(area().onLongPress);
    expect(screen.getByTestId('tip-content')).toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(failed ? 1 : 0);
  });

  it.each([
    ['SettingToggle', setting],
    ['SettingGroup', group],
  ])('leaves the [i] of a cut summary of a %s a stop of its own', async (_name, make) => {
    await offSetting(make, failed);
    // A device counts the lines of an unseen copy of the summary, and says them by an event.
    const counted = last(texts, (props) => 'onTextLayout' in props).onTextLayout as (event: object) => void;
    act(() => counted({ nativeEvent: { lines: [{}, {}, {}] } }));
    expect(given('tip-trigger').accessible).toBe(false);
    const info = last(pressed, (props) => props['aria-label'] === COPY.moreInfo);
    expect(info).toMatchObject({ role: 'button' });
    expect(info.accessible).not.toBe(false);
  });
});

it.each([setting, group])('keeps the wrapper of a setting that is off a stop on iOS, as before', async (make) => {
  on('ios');
  await offSetting(make, false);
  expect(given('tip-trigger').accessible).not.toBe(false);
});
