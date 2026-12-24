import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { coversPointer, readsWhenOffAs, takesNoPress } from './takes-no-press';
import { Avatar } from '../components/data-display/Avatar/index.native';
import { Carousel } from '../components/data-display/Carousel/index.native';
import { Chart, SpecChart } from '../components/data-display/Chart/index.native';
import type { ButtonProgress } from '../components/form/Button/index.native';
import { Button } from '../components/form/Button/index.native';
import { Checkbox } from '../components/form/Checkbox/index.native';
import { CreatableSelect } from '../components/form/CreatableSelect/index.native';
import { Input } from '../components/form/Input/index.native';
import { NumberField } from '../components/form/NumberField/index.native';
import { Switch } from '../components/form/Switch/index.native';
import { SubmitButton } from '../components/form/total-form/index.native';
import { Card } from '../components/layout/Card/index.native';
import { UiProvider } from '../provider/UiProvider.native';

interface State {
  disabled?: boolean;
  loading?: boolean;
  progress?: ButtonProgress;
}

type Control = (props: State & { onClick: () => void }) => React.ReactElement<State>;

const controls: Array<[string, string, Control, State[]]> = [
  [
    'Button',
    'button',
    (props) => <Button {...props}>Fechar conta</Button>,
    [{}, { disabled: true }, { loading: true }, { progress: { fraction: 0.4, label: 'Enviando' } }],
  ],
  ['Switch', 'switch', (props) => <Switch {...props} />, [{}, { disabled: true }, { loading: true }]],
  ['Checkbox', 'checkbox', (props) => <Checkbox {...props} />, [{}, { disabled: true }, { loading: true }]],
];

describe('takesNoPress', () => {
  afterEach(cleanup);

  it.each(controls)('says a %s takes no press exactly when a press on it is refused', (_name, testId, control, states) => {
    for (const state of states) {
      const onClick = vi.fn();
      const element = control({ ...state, onClick });
      render(<UiProvider>{element}</UiProvider>);
      fireEvent.click(screen.getByTestId(testId));
      expect({ ...state, off: takesNoPress(element) }).toEqual({ ...state, off: onClick.mock.calls.length === 0 });
      cleanup();
    }
  });

  const go = (): void => {};
  const none = [] as never;

  it.each<[string, boolean, React.ReactElement<{ disabled?: boolean }>]>([
    ['a loading Input', true, <Input key="1" label="Nome" loading />],
    ['an Input', false, <Input key="2" label="Nome" />],
    ['a loading NumberField', true, <NumberField key="3" loading value={1} onChange={go} />],
    ['a loading CreatableSelect, which still takes text', false, <CreatableSelect key="16" loading options={none} value={null} onChange={go} createOptionLabel={String} />],
    ['a loading Card with a tap', true, <Card key="4" loading onClick={go}>Mesa</Card>],
    ['a loading Card with an onPress', true, <Card key="5" loading onPress={go}>Mesa</Card>],
    ['a loading Card with no handler', false, <Card key="6" loading>Mesa</Card>],
    ['a Card with a tap', false, <Card key="8" onClick={go}>Mesa</Card>],
    ['a loading Carousel with a tap', true, <Carousel key="9" loading copy={none} items={none} onClick={go} />],
    ['a loading Carousel with none', false, <Carousel key="10" loading copy={none} items={none} />],
    ['a loading Chart with a tap', true, <Chart key="11" loading data={none} onClick={go} />],
    ['a loading Chart with none', false, <Chart key="12" loading data={none} />],
    ['a loading SpecChart with a tap', true, <SpecChart key="13" loading spec={none} data={none} onClick={go} />],
    ['a loading SpecChart with none', false, <SpecChart key="14" loading spec={none} data={none} />],
    ['a loading Avatar, which a keyboard still presses', false, <Avatar key="15" loading onClick={go} />],
    ['a SubmitButton with progress', true, <SubmitButton key="17" progress={{ fraction: 0.4, label: 'Enviando' }}>Enviar</SubmitButton>],
    ['a SubmitButton that is disabled', true, <SubmitButton key="18" disabled>Enviar</SubmitButton>],
    ['a SubmitButton', false, <SubmitButton key="19">Enviar</SubmitButton>],
  ])('answers for %s: %s', (_name, off, element) => {
    expect(takesNoPress(element)).toBe(off);
  });

  it.each<[string, boolean, React.ReactElement]>([
    ['a loading Avatar with a tap', true, <Avatar key="1" loading onClick={go} />],
    ['a loading Avatar with an onPress', true, <Avatar key="2" loading onPress={go} />],
    ['a loading Avatar with a long press', true, <Avatar key="3" loading onLongPress={go} />],
    ['a loading Avatar with no handler', false, <Avatar key="4" loading />],
    ['an Avatar with a tap', false, <Avatar key="5" onClick={go} />],
    ['a loading Button, which is off', false, <Button key="6" loading>Fechar</Button>],
  ])('says whether %s covers its own pointer: %s', (_name, covers, element) => {
    expect(coversPointer(element)).toBe(covers);
  });

  it('reads a SubmitButton with progress as busy, as the Button in it is', () => {
    const progress = { fraction: 0.4, label: 'Enviando' };
    expect(readsWhenOffAs(<SubmitButton progress={progress}>Enviar</SubmitButton>)).toEqual({ 'aria-busy': true });
    expect(readsWhenOffAs(<SubmitButton disabled>Enviar</SubmitButton>)).toEqual({});
  });

  it('has no rule for a wrapper around a ruled control, which is off by `disabled` alone', () => {
    const Wrapped = React.memo(Button);
    expect(takesNoPress(<Wrapped loading>Fechar conta</Wrapped>)).toBe(false);
    expect(takesNoPress(<Wrapped disabled>Fechar conta</Wrapped>)).toBe(true);
  });
});
