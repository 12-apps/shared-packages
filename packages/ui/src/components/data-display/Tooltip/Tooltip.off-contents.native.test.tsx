/**
 * The `Tooltip` over a control that is off and holds elements: it takes a name,
 * a cover or a describing text only from what the props say. An element whose
 * contents are unknown counts as holding words and a working control.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { Icon } from '../../../icons/Icon.native';
import { PT_BR_PHONE_INPUT_COPY as PHONE_COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Autocomplete } from '../../form/Autocomplete/Autocomplete.native';
import { Button } from '../../form/Button/Button.native';
import { Input } from '../../form/Input/Input.native';
import { NumberField } from '../../form/NumberField/NumberField.native';
import { PhoneInput } from '../../form/PhoneInput/PhoneInput.native';
import { Label } from '../../form/Label/Label.native';
import { Switch } from '../../form/Switch/Switch.native';
import { SettingGroup } from '../../layout/SettingCard/SettingGroup.native';
import { SettingToggle } from '../../layout/SettingCard/SettingToggle.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

type Drawn = Record<string, unknown>;
/** react-native-web drops `accessible` and a text box's hint: the props are kept here. */
const { pressed, typed } = vi.hoisted(() => ({ pressed: [] as Array<Record<string, unknown>>, typed: [] as Array<Record<string, unknown>> }));
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const kept = (Host: unknown, shape: (props: Drawn) => Drawn) => {
    const Kept = forwardRef<unknown, Drawn>((props, ref) =>
      createElement(Host as React.ComponentType<Drawn>, { ...shape(props), ref }),
    );
    Kept.displayName = 'Kept';
    return Kept;
  };
  const into = (list: Drawn[]) => (props: Drawn): Drawn => {
    list.push(props);
    return props;
  };
  return {
    ...native,
    Pressable: kept(native.Pressable, into(pressed)),
    TextInput: kept(native.TextInput, into(typed)),
    View: kept(native.View, (props) =>
      props.importantForAccessibility === undefined ? props : { ...props, dataSet: { hides: props.importantForAccessibility } },
    ),
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const noop = (): void => undefined;
const on = (os: 'ios' | 'android'): void => void vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
beforeEach(() => {
  pressed.splice(0);
  typed.splice(0);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const draw = (child: React.ReactElement) =>
  render(
    <UiProvider>
      <PortalHost>
        <Tooltip title="Dica" data-testid="tip">
          {child}
        </Tooltip>
      </PortalHost>
    </UiProvider>,
  );
const wrapper = (): Drawn => pressed.filter((props) => props.testID === 'tip-trigger').at(-1) ?? {};
const hidden = (): Element | null => screen.getByTestId('tip-trigger').querySelector(':scope > [data-hides="no-hide-descendants"]');
const covers = (): number => screen.queryAllByTestId('tip-cover').length;

const clear = <Pressable aria-label="Limpar" onPress={noop} />;
const ClearButton = (): React.JSX.Element => clear;
const icon = <Icon name="InfoOutlined" />;
const SETTING = { title: 'Avisos', checked: true, disabled: true, onChange: noop, copy: { saving: 'Salvando', saveFailed: 'Falhou' } };
const field = (props: Drawn) => <Input label="Nome" value="Ana" disabled {...props} />;

describe.each(['ios', 'android'] as const)('on %s', (os) => {
  beforeEach(() => on(os));

  it.each<[string, React.ReactElement]>([
    ['a helper text', field({ 'aria-label': 'Nome', helperText: 'Ajuda', endAdornment: clear })],
    ['a unit in words', field({ 'aria-label': 'Nome', startAdornment: 'R$', endAdornment: clear })],
    ['a NumberField', <NumberField key="n" aria-label="Nome" value={1} onChange={noop} disabled helperText="Ajuda" suffix="kg" startAdornment={clear} />],
  ])('leaves what a field shows to its own texts while the wrapper is no stop: %s', (_name, child) => {
    draw(child);
    expect(wrapper().accessible).toBe(false);
    expect(typed.at(-1)?.accessibilityHint).toBe('Dica');
  });

  it.each<[string, React.ReactElement]>([
    ['a button as a NumberField’s suffix', <NumberField key="1" label="Peso" value={2} onChange={noop} disabled suffix={clear} />],
    ['a button inside a Text', field({ endAdornment: <Text>{clear}</Text> })],
    ['a button inside a View', field({ startAdornment: <View>{clear}</View> })],
    ['a button inside a fragment', field({ endAdornment: <>{clear}</> })],
    ['a button in a list', field({ endAdornment: [<React.Fragment key="a">{clear}</React.Fragment>] })],
    ['a component of the caller’s', field({ endAdornment: <ClearButton /> })],
    ['a PhoneInput’s icon that is a component', <PhoneInput key="2" copy={PHONE_COPY} disabled icon={<ClearButton />} />],
    ['an Autocomplete’s start that is a component', <Autocomplete key="3" value="" onChange={noop} onSelect={noop} suggestions={[]} copy={{ loading: 'Buscando', noResults: 'Nada', placeholder: 'Digite' }} inputAriaLabel="Produto" disabled startAdornment={<ClearButton />} />],
  ])('lays nothing over %s', (_name, child) => {
    draw(child);
    expect(covers()).toBe(0);
    expect(wrapper().accessible).toBe(false);
  });

  it.each<[string, React.ReactElement]>([
    ['Input', field({ loading: true, disabled: false, endAdornment: clear })],
    ['NumberField', <NumberField key="1" label="Peso" value={2} onChange={noop} loading suffix={clear} />],
  ])('covers a loading %s, whose spinner stands where its button would', (_name, child) => {
    draw(child);
    expect(covers()).toBe(1);
    expect(wrapper().accessible).not.toBe(false);
  });

  it.each<[string, React.ReactElement]>([
    ['a library icon', field({ endAdornment: icon })],
    ['a library icon in a fragment', field({ startAdornment: <>{icon}</> })],
    ['a word', field({ startAdornment: 'R$' })],
    ['a word as a NumberField’s suffix', <NumberField key="1" label="Nome" value={2} onChange={noop} disabled suffix="kg" />],
  ])('keeps the cover of a field with %s', (_name, child) => {
    draw(child);
    expect(covers()).toBe(1);
  });
});

describe('the name a control that is off takes on Android', () => {
  beforeEach(() => on('android'));

  it.each<[string, React.ReactElement, string]>([
    ['a Button with a library icon', <Button key="1" disabled icon={icon}>Mesas</Button>, 'Mesas'],
    ['a field with a library icon', field({ endAdornment: icon }), 'Nome'],
    ['a field with a word', field({ startAdornment: 'R$' }), 'Nome'],
    ['a Switch with library icons', <Switch key="2" label="Ativo" checked disabled onIcon={icon} offIcon={icon} />, 'Ativo'],
  ])('is kept: %s', (_name, child, name) => {
    draw(child);
    expect(wrapper()['aria-label']).toBe(name);
    expect(hidden()).not.toBeNull();
  });

  it.each<[string, React.ReactElement]>([
    ['a Button whose icon is words', <Button key="1" disabled icon={<Text>9+</Text>}>Mesas</Button>],
    ['a Button whose icon is a word', <Button key="2" disabled icon="9+">Mesas</Button>],
    ['a Button whose icon has a label', <Button key="3" disabled icon={<Icon name="InfoOutlined" label="Novo" />}>Mesas</Button>],
    ['a Button whose icon is a component', <Button key="4" disabled icon={<ClearButton />}>Mesas</Button>],
    ['a Button that waits, with words as its icon', <Button key="5" progress={{ label: 'Enviando', fraction: null }} icon={<Text>9+</Text>}>Mesas</Button>],
    ['a Switch whose icon is words', <Switch key="6" label="Ativo" checked disabled onIcon={<Text>SIM</Text>} />],
    ['a field whose icon has a label', field({ endAdornment: <Icon name="InfoOutlined" label="Novo" /> })],
  ])('is none, and its insides are read: %s', (_name, child) => {
    draw(child);
    expect(wrapper()['aria-label']).toBeUndefined();
    expect(hidden()).toBeNull();
  });
});

describe.each(['ios', 'android'] as const)('a Label or a setting that is off, on %s', (os) => {
  beforeEach(() => on(os));

  it.each<[string, React.ReactElement]>([
    ['with a component among its words', <Label key="1" disabled>Nome <ClearButton /></Label>],
    ['of a component alone', <Label key="2" disabled><ClearButton /></Label>],
    ['with a component and a helper text', <Label key="3" disabled helperText="Ajuda">Nome <ClearButton /></Label>],
  ])('keeps the title on the wrapper of a Label %s', (_name, child) => {
    draw(child);
    expect(wrapper().accessible).not.toBe(false);
    expect(wrapper().accessibilityHint).toBe('Dica');
  });

  it.each<[string, React.ReactElement]>([
    ['a SettingGroup whose rows are components', <SettingGroup key="3" {...SETTING} inactiveHint="Ligue antes"><ClearButton /></SettingGroup>],
    ['a SettingToggle with a component in its summary', <SettingToggle key="4" {...SETTING} summary={<ClearButton />} />],
    ['a SettingToggle with a component as its icon', <SettingToggle key="5" {...SETTING} icon={<ClearButton />} />],
  ])('is no stop over %s', (_name, child) => {
    draw(child);
    expect(covers()).toBe(0);
    expect(wrapper().accessible).toBe(false);
  });
});

it('stays a stop over a SettingGroup of text with a library icon on iOS', () => {
  on('ios');
  draw(<SettingGroup {...SETTING} icon={icon} inactiveHint="Ligue antes"><Text>Dentro</Text></SettingGroup>);
  expect(wrapper().accessible).not.toBe(false);
});

/** In a browser a disabled `<input>` hands no click on, so only a press seen in the props leaves the cover off. */
describe('the cover in a browser', () => {
  const Mark = (): React.JSX.Element => <Text>R$</Text>;

  it.each<[string, React.ReactElement]>([
    ['an Input with a component', field({ endAdornment: <Mark /> })],
    ['a NumberField with a component as its suffix', <NumberField key="1" label="Peso" value={2} onChange={noop} disabled suffix={<Mark />} />],
    ['a SettingGroup whose rows are components', <SettingGroup key="2" {...SETTING} inactiveHint="Ligue antes"><Mark /></SettingGroup>],
  ])('stays over %s', (_name, child) => {
    draw(child);
    expect(covers()).toBe(1);
  });

  it.each<[string, React.ReactElement]>([
    ['a button', field({ endAdornment: clear })],
    ['a button inside a View', <NumberField key="1" label="Peso" value={2} onChange={noop} disabled suffix={<View>{clear}</View>} />],
    ['a View that takes a touch', field({ endAdornment: <View onTouchStart={noop} /> })],
  ])('is left off %s', (_name, child) => {
    draw(child);
    expect(covers()).toBe(0);
  });
});

describe.each(['ios', 'android'] as const)('a View or Text with a prop of its own, on %s', (os) => {
  beforeEach(() => on(os));

  it.each<[string, React.ReactElement]>([
    ['onTouchStart', <View key="1" onTouchStart={noop} />],
    ['the responder pair', <View key="2" onStartShouldSetResponder={() => true} onResponderGrant={noop} />],
    ['onPointerUp', <Text key="3" {...({ onPointerUp: noop } as object)}>x</Text>],
  ])('has nothing laid over it with %s', (_name, node) => {
    draw(field({ endAdornment: node }));
    expect(covers()).toBe(0);
    expect(wrapper().accessible).toBe(false);
  });
});

describe('the words a View says by a prop, on Android', () => {
  beforeEach(() => on('android'));

  it.each<[string, React.ReactElement]>([
    ['accessibilityValue', <View key="1" accessible role="progressbar" accessibilityValue={{ text: '50%' }} />],
    ['aria-valuetext', <View key="2" accessible aria-valuetext="50%" />],
    ['accessibilityHint', <View key="3" accessible accessibilityHint="50%" />],
  ])('are not hidden under the field’s name: %s', (_name, node) => {
    draw(field({ endAdornment: node }));
    expect(wrapper()['aria-label']).toBeUndefined();
    expect(hidden()).toBeNull();
  });

  it('are none for a View that only lays out', () => {
    draw(field({ endAdornment: <View onLayout={noop} /> }));
    expect(wrapper()['aria-label']).toBe('Nome');
  });
});
