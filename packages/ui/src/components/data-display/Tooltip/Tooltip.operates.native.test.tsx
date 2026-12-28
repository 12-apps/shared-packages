import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform, TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './index.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { Checkbox } from '../../form/Checkbox/index.native';
import { CreatableSelect } from '../../form/CreatableSelect/index.native';
import { Input } from '../../form/Input/index.native';
import { InputOTP } from '../../form/InputOTP/index.native';
import { NumberField } from '../../form/NumberField/index.native';
import { RadioGroup } from '../../form/RadioGroup/index.native';
import { Select } from '../../form/Select/index.native';
import { Switch } from '../../form/Switch/index.native';
import { Toggle } from '../../form/Toggle/index.native';
import { ToggleGroup } from '../../form/ToggleGroup/index.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Badge } from '../Badge/index.native';
import { Chip } from '../Chip/index.native';
import { Progress } from '../Progress/index.native';
import { QRCode } from '../QRCode/index.native';
import { ShareBar } from '../ShareBar/index.native';
import { StatCard } from '../StatCard/index.native';

/** Everything a Pressable or a TextInput is given: react-native-web drops what a device reads. */
const given = vi.hoisted((): Array<Record<string, unknown>> => []);

vi.mock('react-native', async (importOriginal) => {
  const React = await import('react');
  const actual = await importOriginal<typeof import('react-native')>();
  const kept = <C extends React.ElementType>(Component: C) =>
    React.forwardRef<unknown, React.ComponentProps<C>>((props, ref) => {
      given.push(props as Record<string, unknown>);
      return React.createElement(Component as React.ElementType, { ...(props as object), ref });
    });
  return {
    ...actual,
    Pressable: kept(actual.Pressable),
    TextInput: kept(actual.TextInput),
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

const HINT = 'Mesa sem pedidos em aberto';
const noop = (): void => undefined;

const CONTROLS: Array<[string, React.ReactElement]> = [
  ['Toggle', <Toggle key="t" value="bold" onChange={noop}>Negrito</Toggle>],
  ['ToggleGroup', <ToggleGroup key="g" options={[{ value: 'day', label: 'Dia' }]} value="day" onChange={noop} />],
  ['RadioGroup', <RadioGroup key="r" options={[{ value: 'pix', label: 'Pix' }]} onChange={noop} />],
  ['Select', <Select key="s" label="Mesa" options={[{ value: '1', label: 'Mesa 1' }]} onChange={noop} />],
  ['CreatableSelect', <CreatableSelect key="v" options={[]} value={null} onChange={noop} createOptionLabel={String} />],
  ['NumberField', <NumberField key="n" label="Pessoas" value={2} onChange={noop} />],
  ['InputOTP', <InputOTP key="o" length={4} onChange={noop} />],
  ['Input', <Input key="i" label="Nome" onChange={noop} />],
  ['Switch', <Switch key="w" label="Imprimir" onChange={noop} />],
  ['Checkbox', <Checkbox key="c" label="Imprimir" onChange={noop} />],
];

/** A control of a host's own, or one with no native build here: told by its props alone. */
function Own(props: Record<string, unknown>): React.JSX.Element {
  return <TextInput {...props} />;
}

const BY_PROP: Array<[string, React.ReactElement]> = [
  ['onValueChange', <Own key="v" onValueChange={noop} />],
  ['onChangeText', <Own key="x" onChangeText={noop} />],
  ['onComplete', <Own key="p" onComplete={noop} />],
  ['checked', <Own key="k" checked={false} />],
  ['defaultChecked', <Own key="d" defaultChecked />],
  ['defaultValue', <Own key="f" defaultValue="" />],
];

/** The ones that show a `value` or a `selected` and are not operated by it. */
const SHOWN: Array<[string, React.ReactElement]> = [
  ['StatCard', <StatCard key="s" label="Vendas" value="R$ 10" />],
  ['Progress', <Progress key="p" value={40} />],
  ['QRCode', <QRCode key="q" value="pix" />],
  ['ShareBar', <ShareBar key="b" label="Formas" segments={[{ key: 'pix', label: 'Pix', value: 10 }]} />],
  ['Badge', <Badge key="d">Novo</Badge>],
  ['Chip', <Chip key="c" label="Salão" selected />],
];

let layout: LaidOut;
beforeEach(() => {
  given.splice(0);
  vi.useFakeTimers();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 40 });
});
afterEach(() => {
  layout.undo();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const wrapped = (child: React.ReactElement): void => {
  render(
    <UiProvider>
      <PortalHost>
        <Tooltip title={HINT} dataTestId="tip">
          {child}
        </Tooltip>
      </PortalHost>
    </UiProvider>,
  );
};
const wrapper = (): Record<string, unknown> | undefined => given.filter((props) => props.testID === 'tip-trigger').pop();
const outside = (): Array<Record<string, unknown>> => given.filter((props) => props.testID !== 'tip-trigger');

const onDevice = (os: 'ios' | 'android') => vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);

/** No tab stop and no accessibility element, with the tap and the long press it had. */
const isNoStopOnDevice = (): void => {
  expect(wrapper()).toMatchObject({ accessible: false, focusable: false });
  expect(wrapper()?.onPress).toBeDefined();
  expect(wrapper()?.onLongPress).toBeDefined();
  expect(wrapper()?.['aria-disabled']).toBeUndefined();
};
const isNoStopOnWeb = (): void => {
  const node = screen.getByTestId('tip-trigger');
  expect(node.hasAttribute('tabindex')).toBe(false);
  // eslint-disable-next-line test-flakiness/no-element-removal-check -- never set: a document query for absence.
  expect(node.getAttribute('aria-disabled')).toBeNull();
  act(() => {
    fireEvent.click(node);
  });
  expect(screen.queryByTestId('tip-content')).not.toBeNull();
};

describe('Tooltip over a child that operates itself (native)', () => {
  it.each(CONTROLS)('leaves %s reachable, with no stop around it, on a device', (_name, control) => {
    onDevice('ios');
    wrapped(control);
    isNoStopOnDevice();
  });

  it.each(CONTROLS)('leaves %s reachable, with no stop around it, on react-native-web', (_name, control) => {
    wrapped(control);
    isNoStopOnWeb();
  });

  it.each(BY_PROP)('takes a child given %s for one that operates itself', (_name, child) => {
    onDevice('android');
    wrapped(child);
    isNoStopOnDevice();
  });

  it.each(SHOWN)('still reads the wrapper of %s on a device', (_name, child) => {
    onDevice('ios');
    wrapped(child);
    expect(wrapper()?.accessible).not.toBe(false);
    expect(wrapper()?.focusable).not.toBe(false);
    expect(wrapper()?.accessibilityHint).toBe(HINT);
  });

  it.each(SHOWN)('keeps the wrapper of %s a tab stop on react-native-web', (_name, child) => {
    wrapped(child);
    expect(screen.getByTestId('tip-trigger').matches('[tabindex="0"]')).toBe(true);
  });

  const hinted = (): number => outside().filter((props) => props.accessibilityHint === HINT).length;

  it.each(CONTROLS.filter(([name]) => ['ToggleGroup', 'Select', 'CreatableSelect', 'Input', 'Switch', 'Checkbox'].includes(name)))(
    'gives %s the hint to read',
    (_name, control) => {
      onDevice('ios');
      wrapped(control);
      expect(hinted()).toBeGreaterThan(0);
    },
  );

  it('leaves a child that operates itself its own hint', () => {
    onDevice('ios');
    wrapped(<Own onChangeText={noop} accessibilityHint="Abre o teclado" />);
    expect(outside().pop()?.accessibilityHint).toBe('Abre o teclado');
  });
});

/** An off control is read as its wrapper on a device, so the wrapper says what the control would. */
describe('Tooltip over a Checkbox or a Switch that is off (native)', () => {
  it.each<[string, React.ReactElement, boolean | 'mixed']>([
    ['a disabled, checked Checkbox', <Checkbox key="a" label="Imprimir" disabled checked />, true],
    ['a disabled, unchecked Checkbox', <Checkbox key="b" label="Imprimir" disabled checked={false} />, false],
    ['a disabled, indeterminate Checkbox', <Checkbox key="c" label="Imprimir" disabled indeterminate />, 'mixed'],
    ['a loading, checked Switch', <Switch key="d" label="Imprimir" loading checked />, true],
    ['a disabled, unchecked Switch', <Switch key="e" label="Imprimir" disabled checked={false} />, false],
  ])('reads the wrapper of %s as a disabled checkbox in its state', (_name, control, checked) => {
    onDevice('ios');
    wrapped(control);
    expect(wrapper()).toMatchObject({ role: 'checkbox', 'aria-checked': checked, 'aria-disabled': true });
  });

  /** Its own state may have moved since `defaultChecked`, and no prop says so. */
  it.each<[string, React.ReactElement]>([
    ['a disabled Checkbox with no checked prop', <Checkbox key="a" label="Imprimir" disabled />],
    ['a loading, default checked Checkbox', <Checkbox key="b" label="Imprimir" loading defaultChecked />],
    ['a disabled Switch with no checked prop', <Switch key="c" label="Imprimir" disabled />],
    ['a disabled, default checked Switch', <Switch key="d" label="Imprimir" disabled defaultChecked />],
  ])('reads the wrapper of %s as a disabled checkbox with no state', (_name, control) => {
    onDevice('ios');
    wrapped(control);
    expect(wrapper()).toMatchObject({ role: 'checkbox', 'aria-disabled': true });
    expect(wrapper()).not.toHaveProperty('aria-checked');
  });
});
