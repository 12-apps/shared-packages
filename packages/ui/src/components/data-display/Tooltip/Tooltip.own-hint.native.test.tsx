import { render } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { Button } from '../../form/Button/Button.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { CreatableSelect } from '../../form/CreatableSelect/CreatableSelect.native';
import { FormControl, FormMessage } from '../../form/Form/index.native';
import { Input } from '../../form/Input/Input.native';
import { NumberField } from '../../form/NumberField/NumberField.native';
import { Select } from '../../form/Select/Select.native';
import { Switch } from '../../form/Switch/Switch.native';
import { Card } from '../../layout/Card/Card.native';
import { Avatar } from '../Avatar/Avatar.native';
import { Carousel } from '../Carousel/Carousel.native';
import { Chart } from '../Chart/Chart.native';
import { SpecChart } from '../Chart/SpecChart.native';
import { Chip } from '../Chip/Chip.native';

/**
 * react-native-web drops `accessibilityHint` before the DOM: what each pressable
 * and field is handed is kept here by its test id.
 */
const handed = vi.hoisted(() => new Map<string, unknown>());
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const kept = (name: string, Real: unknown) => {
    const Kept = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
      handed.set(String(props.testID ?? name), props.accessibilityHint);
      return createElement(Real as React.ComponentType<Record<string, unknown>>, { ...props, ref });
    });
    Kept.displayName = name;
    return Kept;
  };
  return {
    ...native,
    TextInput: kept('field', native.TextInput),
    Pressable: kept('pressable', native.Pressable),
    Platform: {
      ...native.Platform,
      get OS() {
        return native.Platform.OS;
      },
    },
  };
});

const TITLE = 'Dica';
const OWN = 'Do chamador';
const own = { accessibilityHint: OWN };
const noop = (): void => undefined;
const none = [] as never;

const tooltip = (child: React.ReactElement): React.JSX.Element => (
  <Tooltip title={TITLE} data-testid="tip">
    {child}
  </Tooltip>
);

/** What the wrapper is handed: it is what a device reads for a control that is off. */
const onWrapper = (): unknown => handed.get('tip-trigger');

afterEach(() => {
  handed.clear();
  vi.restoreAllMocks();
});

describe('a control that is off under a Tooltip', () => {
  it.each<[string, React.ReactElement]>([
    ['a disabled Input', <Input key="1" disabled {...own} />],
    ['a loading Input', <Input key="2" loading {...own} />],
    ['a disabled NumberField with a hint', <NumberField key="3" disabled value={1} onChange={noop} hint={OWN} />],
    ['a loading NumberField with a hint', <NumberField key="4" loading value={1} onChange={noop} hint={OWN} />],
    ['a loading NumberField with an accessibilityHint', <NumberField key="5" loading value={1} onChange={noop} {...own} />],
    ['a disabled Button', <Button key="6" disabled {...own}>Fechar</Button>],
    ['a loading Button', <Button key="7" loading {...own}>Fechar</Button>],
    ['a Button with progress', <Button key="8" progress={{ fraction: 0.4, label: 'Enviando' }} {...own}>Fechar</Button>],
    ['a disabled Chip', <Chip key="9" disabled label="Pago" {...own} />],
    ['a disabled Avatar', <Avatar key="10" {...{ disabled: true }} {...own} />],
    ['a disabled Card', <Card key="11" {...{ disabled: true }} {...own}>Mesa</Card>],
    ['a loading Card', <Card key="12" loading onClick={noop} {...own}>Mesa</Card>],
    ['a disabled Checkbox', <Checkbox key="13" disabled {...own} />],
    ['a loading Checkbox', <Checkbox key="14" loading {...own} />],
    ['a disabled Switch', <Switch key="15" disabled {...own} />],
    ['a loading Switch', <Switch key="16" loading {...own} />],
    ['a loading Carousel', <Carousel key="17" loading copy={none} items={none} onClick={noop} {...own} />],
    ['a loading Chart', <Chart key="18" loading data={none} onClick={noop} {...own} />],
    ['a loading SpecChart', <SpecChart key="19" loading spec={{ type: 'line', xAxis: { key: 'mes' }, series: [] } as never} data={none} onClick={noop} {...own} />],
    ['a disabled Select', <Select key="20" disabled options={[]} helperText="Ajuda" {...own} />],
    ['a disabled CreatableSelect', <CreatableSelect key="21" disabled options={[]} value={null} onChange={noop} createOptionLabel={String} {...own} />],
  ])('keeps the hint of %s', (_name, child) => {
    render(tooltip(child));
    expect(onWrapper()).toBe(OWN);
  });
});

describe('a control that is on under a Tooltip', () => {
  it.each<[string, React.ReactElement]>([
    ['a Chip with no handler', <Chip key="1" label="Pago" {...own} />],
    ['an Avatar with no handler', <Avatar key="2" {...own} />],
    ['a Card with no handler', <Card key="3" {...own}>Mesa</Card>],
  ])('keeps the hint of %s, which the wrapper stands in for', (_name, child) => {
    render(tooltip(child));
    expect(onWrapper()).toBe(OWN);
  });
});

describe('a Select, whose helper text is its hint', () => {
  const HELP = 'Uma por mesa';

  const described = (child: React.ReactElement): React.JSX.Element => (
    <FormControl>
      {tooltip(child)}
      <FormMessage id="status">Escolha uma</FormMessage>
    </FormControl>
  );

  it.each<[string, boolean]>([
    ['on', false],
    ['off', true],
  ])('reads it, then the message, then the title, while %s', (_name, disabled) => {
    // A browser names it by ids and takes no hint: the words are a device's.
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    // Off, the wrapper needs a name of its own to stand in for the helper text.
    const name = disabled ? { 'aria-label': 'Mesa' } : {};
    render(described(<Select options={[]} onChange={noop} disabled={disabled} helperText={HELP} aria-describedby="status" {...name} />));
    expect(handed.get(disabled ? 'tip-trigger' : 'select')).toBe(`${HELP} Escolha uma ${TITLE}`);
  });
});
