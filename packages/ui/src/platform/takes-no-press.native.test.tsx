import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { takesNoPress } from './takes-no-press';
import type { ButtonProgress } from '../components/form/Button/index.native';
import { Button } from '../components/form/Button/index.native';
import { Checkbox } from '../components/form/Checkbox/index.native';
import { Switch } from '../components/form/Switch/index.native';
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

  it('has no rule for a wrapper around a ruled control, which is off by `disabled` alone', () => {
    const Wrapped = React.memo(Button);
    expect(takesNoPress(<Wrapped loading>Fechar conta</Wrapped>)).toBe(false);
    expect(takesNoPress(<Wrapped disabled>Fechar conta</Wrapped>)).toBe(true);
  });
});
