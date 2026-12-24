/**
 * The `Tooltip` over a control that is off, on a device: it still opens, an ON
 * setting's switch is read with the title, and the wrapper on Android is one stop.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform, Pressable, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import {
  PT_BR_CEP_FIELD_COPY as CEP_COPY,
  PT_BR_PHONE_INPUT_COPY as PHONE_COPY,
  PT_BR_SETTING_SWITCH_COPY as COPY,
} from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Autocomplete } from '../../form/Autocomplete/Autocomplete.native';
import { Button } from '../../form/Button/Button.native';
import { CepField } from '../../form/CepField/CepField.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { Input } from '../../form/Input/Input.native';
import { InputOTP } from '../../form/InputOTP/InputOTP.native';
import { NumberField } from '../../form/NumberField/NumberField.native';
import { PhoneInput } from '../../form/PhoneInput/PhoneInput.native';
import { Select } from '../../form/Select/Select.native';
import { Switch } from '../../form/Switch/Switch.native';
import { Textarea } from '../../form/Textarea/Textarea.native';
import { BoxButton } from '../../layout/BoxButton/BoxButton.native';
import { BoxInput } from '../../layout/BoxInput/BoxInput.native';
import { SettingGroup } from '../../layout/SettingCard/SettingGroup.native';
import { SettingToggle } from '../../layout/SettingCard/SettingToggle.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

/** react-native-web drops the hint, the checked state and a press a disabled box keeps: the props are kept here. */
const pressed = vi.hoisted((): Array<Record<string, unknown>> => []);
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Kept = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    pressed.push(props);
    return createElement(native.Pressable as React.ComponentType<Record<string, unknown>>, { ...props, ref });
  });
  Kept.displayName = 'Pressable';
  const Shown = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    const { importantForAccessibility: hides, collapsable } = props;
    const kept = collapsable === false ? 'yes' : undefined;
    const marked = hides === undefined && kept === undefined ? props : { ...props, dataSet: { hides, kept } };
    return createElement(native.View as React.ComponentType<Record<string, unknown>>, { ...marked, ref });
  });
  Shown.displayName = 'View';
  return {
    ...native,
    Pressable: Kept,
    View: Shown,
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const noop = (): void => undefined;
const TITLE = 'Dica';
const SUMMARY = 'Resumo';
const on = (os: 'ios' | 'android'): void => void vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);

beforeEach(() => void pressed.splice(0));
afterEach(() => {
  vi.restoreAllMocks();
});

const draw = (child: React.ReactElement, title = TITLE) =>
  render(
    <UiProvider>
      <PortalHost>
        <Tooltip title={title} data-testid="tip">
          {child}
        </Tooltip>
      </PortalHost>
    </UiProvider>,
  );

/** The last props a `Pressable` with this test id was given. */
const given = (testID: string): Record<string, unknown> => pressed.filter((props) => props.testID === testID).at(-1) ?? {};
/** A `SettingGroup`'s title has no test id: it is the one with a hit slop of its own. */
const title = (): Record<string, unknown> => pressed.filter((props) => props.hitSlop !== undefined && props.testID === undefined).at(-1) ?? {};
const wrapper = (): Record<string, unknown> => given('tip-trigger');
const opened = (): HTMLElement => screen.getByTestId('tip-content');
const call = (press: unknown): void => act(() => (press as () => void)());

const setting = (props: Record<string, unknown> = {}) => (
  <SettingToggle title="Avisos" summary={SUMMARY} checked onChange={noop} copy={COPY} testID="s" {...props} />
);
const group = (props: Record<string, unknown> = {}) => (
  <SettingGroup title="Avisos" summary={SUMMARY} inactiveHint="Ligue antes" checked onChange={noop} copy={COPY} testID="s" {...props}>
    <Text>Dentro</Text>
  </SettingGroup>
);
const action = (onPress: () => void = noop) => (
  <Pressable testID="action" onPress={onPress}>
    <Text>Editar</Text>
  </Pressable>
);
const autocomplete = (props: Record<string, unknown> = {}) => (
  <Autocomplete
    value=""
    onChange={noop}
    onSelect={noop}
    suggestions={[]}
    copy={{ loading: 'Buscando', noResults: 'Nada', placeholder: 'Digite' }}
    inputAriaLabel="Produto"
    disabled
    {...props}
  />
);

describe.each(['ios', 'android'] as const)('on %s', (os) => {
  beforeEach(() => on(os));

  it.each<[string, React.ReactElement]>([
    ['a disabled Input', <Input key="a" label="Nome" disabled />],
    ['a loading Input', <Input key="b" label="Nome" loading />],
    ['a disabled NumberField', <NumberField key="c" label="Mesas" value={1} onChange={noop} disabled />],
    ['a loading NumberField', <NumberField key="d" label="Mesas" value={1} onChange={noop} loading />],
    ['a disabled Textarea', <Textarea key="e" label="Nota" disabled />],
    ['a disabled BoxInput', <BoxInput key="f" aria-label="Código" disabled />],
    ['a disabled InputOTP', <InputOTP key="g" aria-label="Código" disabled />],
    ['a disabled Autocomplete', autocomplete({ key: 'h' })],
    ['a disabled CepField', <CepField key="i" value="" onChange={noop} copy={CEP_COPY} disabled />],
    ['a disabled PhoneInput', <PhoneInput key="j" copy={PHONE_COPY} disabled />],
  ])('lays the wrapper’s own layer over the text box, and a press on it opens: %s', (_name, child) => {
    draw(child);
    const cover = screen.getByTestId('tip-cover');
    expect(screen.getByTestId('tip-trigger').lastElementChild).toBe(cover);
    // Android draws no view for one that only lays out, and no touch would land on it.
    expect(cover).toHaveAttribute('data-kept', 'yes');
    fireEvent.click(cover);
    expect(opened()).toBeInTheDocument();
  });

  it.each<[string, React.ReactElement]>([
    ['a button in its adornment', <Input key="a" label="Nome" disabled endAdornment={<Pressable testID="clear" onPress={noop} />} />],
    ['chips to remove', autocomplete({ key: 'b', multiple: true, selectedItems: [{ id: '1', label: 'Caju' }] })],
    ['a button for the icon of a PhoneInput', <PhoneInput key="c" copy={PHONE_COPY} disabled icon={<Pressable testID="help" onPress={noop} />} />],
  ])('leaves %s under the finger', (_name, child) => {
    draw(child);
    expect(screen.queryAllByTestId('tip-cover')).toHaveLength(0);
  });

  it('opens over a disabled SettingToggle on a tap and on a long press, and flips nothing', () => {
    const onChange = vi.fn();
    draw(setting({ disabled: true, onChange }));
    call(given('s').onPress);
    expect(opened()).toBeInTheDocument();
    call(given('s').onPress);
    call(given('s').onLongPress);
    expect(opened()).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('opens over the title of a disabled SettingGroup on a tap and on a long press, and flips nothing', () => {
    const onChange = vi.fn();
    draw(group({ disabled: true, onChange }));
    call(title().onPress);
    expect(opened()).toBeInTheDocument();
    call(title().onPress);
    call(title().onLongPress);
    expect(opened()).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([
    ['SettingToggle', setting],
    ['SettingGroup', group],
  ])('reads the title with the switch of an ON %s, after its summary and save error', async (_name, make) => {
    draw(make({ onChange: () => Promise.reject(new Error('não')) }));
    expect(given('s-switch').accessibilityHint).toBe(`${SUMMARY} ${TITLE}`);
    fireEvent.click(screen.getByRole('switch'));
    await screen.findByRole('alert');
    expect(given('s-switch').accessibilityHint).toBe(`${SUMMARY} ${COPY.saveFailed} ${TITLE}`);
  });

  it.each<[string, React.ReactElement, boolean | 'mixed']>([
    ['checked', <BoxButton key="a" role="switch" aria-checked disabled>Mesa</BoxButton>, true],
    ['mixed', <BoxButton key="b" role="checkbox" aria-checked="mixed" disabled>Mesa</BoxButton>, 'mixed'],
  ])('puts the %s state given to the child on the wrapper', (_name, child, state) => {
    draw(child);
    expect(wrapper()['aria-checked']).toBe(state);
  });

  it.each([
    ['SettingToggle', setting],
    ['SettingGroup', group],
  ])('leaves the titleAction of a disabled %s a stop of its own, by touch too', (_name, make) => {
    const pressedAction = vi.fn();
    draw(make({ disabled: true, titleAction: action(pressedAction) }));
    expect(wrapper().accessible).toBe(false);
    expect(given('s-switch').accessibilityHint).toBe(`${SUMMARY} ${TITLE}`);
    expect(screen.queryAllByTestId('tip-cover')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('action'));
    expect(pressedAction).toHaveBeenCalledTimes(1);
  });
});

/** The view round the child: what hides the control's own stops from TalkBack. */
const hidden = (): Element | null => screen.getByTestId('tip-trigger').querySelector(':scope > [data-hides="no-hide-descendants"]');

describe('one stop on Android, named by the control’s visible text', () => {
  beforeEach(() => on('android'));

  const options = [{ value: 'a', label: 'Mesa A' }];
  it.each<[string, React.ReactElement, string, string]>([
    ['Button', <Button key="1" disabled>Imprimir</Button>, 'Imprimir', TITLE],
    ['Input', <Input key="2" label="Nome" disabled helperText="Ajuda" />, 'Nome', `Ajuda ${TITLE}`],
    ['required Input', <Input key="3" label="Nome" required disabled />, 'Nome *', TITLE],
    ['NumberField', <NumberField key="4" label="Mesas" value={1} onChange={noop} disabled helperText="Ajuda" />, 'Mesas', `Ajuda ${TITLE}`],
    ['Textarea', <Textarea key="5" label="Nota" disabled helperText="Ajuda" />, 'Nota', `Ajuda ${TITLE}`],
    ['Select', <Select key="6" label="Mesa" options={options} value="a" disabled helperText="Ajuda" />, 'Mesa', `Ajuda ${TITLE}`],
    ['Checkbox', <Checkbox key="7" label="Aceito" disabled helperText="Ajuda" />, 'Aceito', `Ajuda ${TITLE}`],
    ['Switch', <Switch key="8" label="Ativo" description="Descrição" disabled />, 'Ativo', `Descrição ${TITLE}`],
    ['SettingToggle', setting({ key: '9', disabled: true }), 'Avisos', `${SUMMARY} ${TITLE}`],
    ['SettingGroup', group({ key: '10', disabled: true }), 'Avisos', `${SUMMARY} Ligue antes ${TITLE}`],
  ])('%s', (_name, child, name, hint) => {
    draw(child);
    expect(wrapper()['aria-label']).toBe(name);
    expect(wrapper().accessibilityHint).toBe(hint);
    expect(hidden()).not.toBeNull();
  });

  it.each<[string, React.ReactElement]>([
    ['an icon alone', <Button key="1" disabled><Pressable /></Button>],
    ['a field that keeps its own value', <Input key="2" label="Nome" defaultValue="Ana" disabled />],
    ['a field with a button in it', <Input key="3" label="Nome" disabled endAdornment={<Pressable onPress={noop} />} />],
  ])('stays unnamed with its insides read: %s, beside a named Button', (_name, child) => {
    draw(child);
    expect(wrapper()['aria-label']).toBeUndefined();
    expect(hidden()).toBeNull();
    expect(screen.getByTestId('tip-trigger').querySelector(':scope > [data-hides="auto"]')).not.toBeNull();
  });
});
