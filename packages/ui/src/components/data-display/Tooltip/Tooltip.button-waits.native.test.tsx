/**
 * The `Tooltip` over a `Button` that judges its own presses (`useWaits`): a
 * hold opens the hint and neither presses nor sends, a short press does once.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Tooltip } from './Tooltip.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Button } from '../../form/Button/Button.native';
import { FormContainer } from '../../form/total-form/index.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

const HINT = 'Mesa sem pedidos em aberto';

let layout: LaidOut;
beforeEach(() => {
  vi.useFakeTimers();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 40 });
});
afterEach(() => {
  layout.undo();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const view = (child: React.ReactElement): React.JSX.Element => (
  <UiProvider>
    <PortalHost>
      <Tooltip title={HINT} dataTestId="tip">
        {child}
      </Tooltip>
    </PortalHost>
  </UiProvider>
);
const bubble = (): string | undefined => screen.queryByTestId('tip-content')?.textContent ?? undefined;
const words = (): HTMLElement => screen.getByText('Salvar');

/** A finger down, `ms` later up again, and the click a browser sends after it. */
const press = async (node: HTMLElement, ms: number): Promise<void> => {
  await act(async () => {
    fireEvent.mouseDown(node, { button: 0 });
    await vi.advanceTimersByTimeAsync(ms);
  });
  await act(async () => {
    fireEvent.mouseUp(node, { button: 0 });
    fireEvent.click(node);
    await vi.advanceTimersByTimeAsync(0);
  });
};

describe('a Button that is on', () => {
  it('opens the hint on a hold, and does not press', async () => {
    const onClick = vi.fn();
    render(view(<Button onClick={onClick}>Salvar</Button>));
    await press(words(), 600);
    expect(bubble()).toBe(HINT);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('presses once on a short press', async () => {
    const onClick = vi.fn();
    render(view(<Button onClick={onClick}>Salvar</Button>));
    await press(words(), 50);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe.each(['web', 'ios', 'android'] as const)('a Button that waits, on %s', (os) => {
  it('opens the hint on a hold, and presses once when pressed after the wait', async () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os);
    const onClick = vi.fn();
    const button = (loading: boolean): React.JSX.Element =>
      view(
        <Button loading={loading} onClick={onClick}>
          Salvar
        </Button>,
      );
    const { rerender } = render(button(true));
    await press(screen.queryByTestId('tip-cover') ?? words(), 600);
    expect(bubble()).toBe(HINT);
    expect(onClick).not.toHaveBeenCalled();
    rerender(button(false));
    await press(words(), 50);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('a submit Button in a Form', () => {
  const inForm = (onSubmit: () => void): void => {
    render(
      <UiProvider>
        <PortalHost>
          <FormContainer initialValues={{}} schema={{}} onSubmit={onSubmit}>
            <Tooltip title={HINT} dataTestId="tip">
              <Button type="submit">Salvar</Button>
            </Tooltip>
          </FormContainer>
        </PortalHost>
      </UiProvider>,
    );
  };

  it('opens the hint on a hold, and does not send it', async () => {
    const onSubmit = vi.fn();
    inForm(onSubmit);
    await press(words(), 600);
    expect(bubble()).toBe(HINT);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends it once on a short press', async () => {
    const onSubmit = vi.fn();
    inForm(onSubmit);
    await press(words(), 50);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
