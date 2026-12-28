import { render } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { Button } from '../../form/Button/Button.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { CreatableSelect } from '../../form/CreatableSelect/CreatableSelect.native';
import { FormControl, FormMessage } from '../../form/Form/index.native';
import { Input } from '../../form/Input/Input.native';
import { InputOTP } from '../../form/InputOTP/InputOTP.native';
import { Label } from '../../form/Label/Label.native';
import { NumberField } from '../../form/NumberField/NumberField.native';
import { Select } from '../../form/Select/Select.native';
import { Switch } from '../../form/Switch/Switch.native';
import { Textarea } from '../../form/Textarea/Textarea.native';
import { Toggle } from '../../form/Toggle/Toggle.native';
import { ToggleGroup } from '../../form/ToggleGroup/ToggleGroup.native';
import { BoxButton } from '../../layout/BoxButton/BoxButton.native';
import { BoxInput } from '../../layout/BoxInput/BoxInput.native';
import { RowButton } from '../../layout/RowButton/RowButton.native';
import { SettingGroup } from '../../layout/SettingCard/SettingGroup.native';
import { SettingToggle } from '../../layout/SettingCard/SettingToggle.native';
import { Chip } from '../Chip/Chip.native';

/**
 * A device reads the wrapper of a control that is off in place of the control:
 * what it is handed is kept here. react-native-web drops the hint and the value
 * before the DOM, so the props are what can be checked.
 */
const handed = vi.hoisted(() => new Map<string, Record<string, unknown>>());
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Kept = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    handed.set(String(props.testID), props);
    return createElement(native.Pressable as React.ComponentType<Record<string, unknown>>, { ...props, ref });
  });
  Kept.displayName = 'Pressable';
  return {
    ...native,
    Pressable: Kept,
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const noop = (): void => undefined;
const NAME = 'Nome';
const HELP = 'Ajuda';
const SECRET = 'segredo123';
const named = { 'aria-label': NAME } as const;
const options = [
  { value: 'a', label: 'Mesa A' },
  { value: 'b', label: 'Mesa B' },
];
const copy = { saving: 'Salvando', saveFailed: 'Falhou' };

const tooltip = (child: React.ReactElement): React.JSX.Element => (
  <Tooltip title="Dica" data-testid="tip">
    {child}
  </Tooltip>
);

function wrapper(child: React.ReactElement): Record<string, unknown> {
  render(tooltip(child));
  return handed.get('tip-trigger') ?? {};
}

const valueOf = (props: Record<string, unknown>): unknown => (props.accessibilityValue as { text?: string } | undefined)?.text;

beforeEach(() => {
  // A browser reads the control itself: the wrapper stands in for it on a device alone.
  vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
});

afterEach(() => {
  handed.clear();
  vi.restoreAllMocks();
});

describe('the text around a control that is off, under a wrapper with a name', () => {
  it.each<[string, React.ReactElement]>([
    ['a disabled Input', <Input key="1" {...named} disabled helperText={HELP} />],
    ['a loading Input', <Input key="2" {...named} loading helperText={HELP} />],
    ['an Input in error', <Input key="3" {...named} disabled error helperText={HELP} />],
    ['a disabled NumberField', <NumberField key="4" {...named} disabled value={1} onChange={noop} helperText={HELP} />],
    ['a loading NumberField', <NumberField key="5" {...named} loading value={1} onChange={noop} helperText={HELP} />],
    ['a disabled Textarea', <Textarea key="6" {...named} disabled helperText={HELP} />],
    ['a disabled Checkbox', <Checkbox key="7" {...named} label="Rótulo" disabled helperText={HELP} />],
    ['a loading Checkbox', <Checkbox key="8" {...named} label="Rótulo" loading helperText={HELP} />],
    ['a disabled Switch', <Switch key="9" {...named} label="Rótulo" disabled helperText={HELP} />],
    ['a loading Switch, its description', <Switch key="10" {...named} label="Rótulo" loading description={HELP} />],
    ['a Switch with no label', <Switch key="11" {...named} disabled helperText={HELP} />],
    ['a disabled Select', <Select key="12" {...named} disabled options={options} helperText={HELP} />],
    ['a disabled Label', <Label key="14" {...named} disabled helperText={HELP}>Rótulo</Label>],
    ['an Input named by accessibilityLabel', <Input key="13" accessibilityLabel={NAME} disabled helperText={HELP} />],
  ])('reads it, then the title: %s', (_name, child) => {
    expect(wrapper(child).accessibilityHint).toBe(`${HELP} Dica`);
  });

  it('reads a Switch’s description, then its helper text', () => {
    const props = wrapper(<Switch {...named} label="Rótulo" disabled description="Descrição" helperText={HELP} />);
    expect(props.accessibilityHint).toBe(`Descrição ${HELP} Dica`);
  });

  it('reads the words drawn beside the value, then the helper text', () => {
    const props = wrapper(<Input {...named} disabled startAdornment="R$" endAdornment="por mesa" helperText={HELP} />);
    expect(props.accessibilityHint).toBe(`R$ por mesa ${HELP} Dica`);
  });

  it('reads a NumberField’s suffix', () => {
    const props = wrapper(<NumberField {...named} disabled value={90} onChange={noop} suffix="min" />);
    expect(props.accessibilityHint).toBe('min Dica');
  });

  it.each<[string, React.ReactElement]>([
    ['alone', <Input key="1" {...named} disabled helperText={HELP} accessibilityHint="Do chamador" />],
    ['on a Select', <Select key="2" {...named} disabled options={options} helperText={HELP} accessibilityHint="Do chamador" />],
  ])('reads it ahead of the control’s own hint, %s', (_name, child) => {
    expect(wrapper(child).accessibilityHint).toBe(`${HELP} Do chamador`);
  });

  it('reads it, then the message, then the title', () => {
    render(
      <FormControl>
        {tooltip(<Input {...named} disabled helperText={HELP} aria-describedby="status" />)}
        <FormMessage id="status">Obrigatório</FormMessage>
      </FormControl>,
    );
    expect(handed.get('tip-trigger')?.accessibilityHint).toBe(`${HELP} Obrigatório Dica`);
  });

  // With no name of its own the wrapper reads the texts inside it: saying one in the hint would read it twice.
  it.each<[string, React.ReactElement]>([
    ['an Input with a visible label', <Input key="1" label="Rótulo" disabled helperText={HELP} />],
    ['a NumberField with a visible label', <NumberField key="2" label="Rótulo" disabled value={1} onChange={noop} helperText={HELP} />],
    ['a Textarea with a visible label', <Textarea key="3" label="Rótulo" disabled helperText={HELP} />],
    ['a Checkbox with a visible label', <Checkbox key="4" label="Rótulo" disabled helperText={HELP} />],
    ['a Switch with a visible label', <Switch key="5" label="Rótulo" disabled description={HELP} helperText={HELP} />],
    ['a Select with a visible label', <Select key="6" label="Rótulo" disabled options={options} helperText={HELP} />],
    ['a Label', <Label key="8" disabled helperText={HELP}>Rótulo</Label>],
    ['a Label for a screen reader alone, which draws none', <Label key="9" {...named} srOnly disabled helperText={HELP}>Rótulo</Label>],
    ['a Checkbox with no label, which draws none', <Checkbox key="7" {...named} disabled helperText={HELP} />],
  ])('says the title alone: %s', (_name, child) => {
    expect(wrapper(child).accessibilityHint).toBe('Dica');
  });
});

it('reads a disabled Label as text, not as a button', () => {
  expect(wrapper(<Label disabled>Rótulo</Label>)).toMatchObject({ role: 'none', 'aria-disabled': true });
});

describe('the value of a control that is off', () => {
  it.each<[string, React.ReactElement, string]>([
    ['a disabled Input', <Input key="1" {...named} disabled value="Ana" />, 'Ana'],
    ['a loading Input with a visible label', <Input key="2" label="Rótulo" loading value="Ana" />, 'Ana'],
    ['an empty Input, its placeholder', <Input key="3" {...named} disabled value="" placeholder="Seu nome" />, 'Seu nome'],
    ['an empty password, its placeholder', <Input key="4" {...named} disabled type="password" value="" placeholder="Senha" />, 'Senha'],
    ['a disabled NumberField', <NumberField key="5" {...named} disabled value={90} onChange={noop} />, '90'],
    ['a loading NumberField with a visible label', <NumberField key="6" label="Rótulo" loading value={0} onChange={noop} />, '0'],
    ['a disabled Textarea', <Textarea key="7" {...named} disabled value="Sem cebola" />, 'Sem cebola'],
    ['a disabled Textarea with a visible label', <Textarea key="8" label="Rótulo" disabled value="Sem cebola" />, 'Sem cebola'],
    ['a disabled Select', <Select key="9" {...named} disabled options={options} value="b" />, 'Mesa B'],
    ['a disabled Select with a visible label', <Select key="10" label="Rótulo" disabled options={options} value="b" />, 'Mesa B'],
    ['a Select with none chosen', <Select key="11" {...named} disabled options={options} value="" placeholder="Escolha" />, 'Escolha'],
    ['a disabled CreatableSelect', <CreatableSelect key="17" disabled options={options} value="b" onChange={noop} createOptionLabel={String} />, 'Mesa B'],
    ['a CreatableSelect with none chosen', <CreatableSelect key="18" label="Rótulo" disabled options={options} value={null} placeholder="Escolha" onChange={noop} createOptionLabel={String} />, 'Escolha'],
    ['a disabled ToggleGroup', <ToggleGroup key="12" variant="single" disabled options={options} value="b" />, 'Mesa B'],
    ['a disabled ToggleGroup of many', <ToggleGroup key="13" variant="multiple" disabled options={options} value={['a', 'b']} />, 'Mesa A, Mesa B'],
    ['a disabled InputOTP', <InputOTP key="14" disabled value="123456" />, '123456'],
    ['a disabled BoxInput', <BoxInput key="15" {...named} disabled value="Ana" />, 'Ana'],
    ['an empty BoxInput, its placeholder', <BoxInput key="16" {...named} disabled value="" placeholder="Seu nome" />, 'Seu nome'],
  ])('is on the wrapper: %s', (_name, child, value) => {
    expect(valueOf(wrapper(child))).toBe(value);
  });

  it.each<[string, React.ReactElement]>([
    ['a password Input', <Input key="1" {...named} disabled type="password" value={SECRET} />],
    ['a masked Input', <Input key="2" label="Rótulo" loading secureTextEntry value={SECRET} />],
    ['a password Input told not to mask', <Input key="3" {...named} disabled type="password" secureTextEntry={false} value={SECRET} />],
    ['a masked NumberField', <NumberField key="5" {...named} disabled secureTextEntry value={987654} onChange={noop} />],
    ['a masked InputOTP', <InputOTP key="6" disabled variant="masked" value="987654" />],
    ['a password BoxInput', <BoxInput key="7" {...named} disabled type="password" value={SECRET} />],
    ['a masked BoxInput', <BoxInput key="8" {...named} disabled secureTextEntry value={SECRET} />],
  ])('is never read, and no prop of the wrapper holds it: %s', (_name, child) => {
    const props = wrapper(child);
    expect(valueOf(props)).toBeUndefined();
    const said = JSON.stringify([props.accessibilityValue, props.accessibilityHint, props['aria-label']]);
    expect(said).not.toContain(SECRET);
    expect(said).not.toContain('987654');
  });

  it.each<[string, React.ReactElement]>([
    ['an Input that keeps its own', <Input key="1" {...named} disabled defaultValue="Ana" />],
    ['a Select that keeps its own', <Select key="2" {...named} disabled options={options} defaultValue="b" />],
    ['an Input that is on', <Input key="3" {...named} value="Ana" />],
  ])('is not said by %s', (_name, child) => {
    expect(valueOf(wrapper(child))).toBeUndefined();
  });
});

describe('the state of a control that is off', () => {
  it.each<[string, React.ReactElement, Record<string, unknown>]>([
    ['a pressed Toggle', <Toggle key="1" disabled value="a" selected>A</Toggle>, { 'aria-selected': true }],
    ['a selected Chip', <Chip key="2" disabled selectable selected label="Pago" />, { 'aria-selected': true }],
    ['the current RowButton', <RowButton key="3" {...named} onClick={noop} disabled current>Mesa</RowButton>, { 'aria-selected': true }],
    ['a pressed RowButton', <RowButton key="4" {...named} onClick={noop} disabled pressed>Mesa</RowButton>, { 'aria-selected': true }],
    ['a pressed BoxButton', <BoxButton key="5" disabled aria-pressed>Mesa</BoxButton>, { 'aria-selected': true }],
    ['a selected BoxButton', <BoxButton key="6" disabled aria-selected={false}>Mesa</BoxButton>, { 'aria-selected': false }],
    ['a Button with progress', <Button key="7" progress={{ fraction: 0.4, label: 'Enviando' }}>Enviar</Button>, { 'aria-busy': true }],
    ['a disabled SettingToggle', <SettingToggle key="8" disabled checked title="Som" copy={copy} onChange={noop} />, { role: 'switch', 'aria-checked': true }],
    ['a disabled SettingGroup', <SettingGroup key="9" disabled checked title="Som" copy={copy} onChange={noop} inactiveHint="Ligue">x</SettingGroup>, { role: 'switch', 'aria-checked': true }],
  ])('is on the wrapper: %s', (_name, child, state) => {
    expect(wrapper(child)).toMatchObject(state);
  });
});
