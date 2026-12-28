import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { type View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from './__tests__/deferred';
import { bodyTextLook } from './SettingCard.look.native';
import type { SettingGroupProps, SettingToggleProps } from './SettingCard.types.native';
import { SettingGroup } from './SettingGroup.native';
import { SettingToggle } from './SettingToggle.native';
import { PT_BR_SETTING_SWITCH_COPY as COPY } from '../../../pt-BR';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();
const HINT = 'Ative a entrega para mudar estas opções';

const group = (props: Partial<SettingGroupProps> = {}, rowChange: SettingToggleProps['onChange'] = vi.fn()) => (
  <SettingGroup title="Entrega" checked onChange={vi.fn()} copy={COPY} inactiveHint={HINT} testID="g" {...props}>
    {props.children ?? <SettingToggle title="Agendar" checked={false} onChange={rowChange} copy={COPY} variant="row" testID="row" />}
  </SettingGroup>
);
const main = () => screen.getByTestId('g-switch');
const rows = () => screen.getByTestId('g-dependents');
const rowSwitch = () => screen.getByTestId('row-switch');

function expectDimmed() {
  expect(screen.getByTestId('g-hint')).toHaveTextContent(HINT);
  expect(rows()).toHaveAttribute('aria-hidden', 'true');
  expect(rows()).toHaveStyle({ opacity: '0.5', pointerEvents: 'none' });
  expect(rowSwitch()).toHaveAttribute('aria-disabled', 'true');
}

function expectLit() {
  expect(screen.queryAllByTestId('g-hint')).toHaveLength(0);
  expect(rows()).not.toHaveAttribute('aria-hidden', 'true');
  expect(rows()).toHaveStyle({ opacity: '1' });
  expect(rowSwitch()).not.toHaveAttribute('aria-disabled', 'true');
}

describe('SettingGroup (native)', () => {
  it('is a region named by its title, with its rows in a group of the same name', () => {
    render(group({ summary: 'Leva até a casa' }));
    expect(screen.getByRole('region', { name: 'Entrega' })).toBe(screen.getByTestId('g'));
    expect(screen.getByRole('group', { name: 'Entrega' })).toBe(rows());
    expect(screen.getByRole('switch', { name: 'Entrega' })).toHaveAccessibleDescription('Leva até a casa');
    expectLit();
  });

  it('draws text given to its slots inside a Text', () => {
    render(group({ icon: '★', titleAction: 'novo', children: 'Só texto' }));
    const body = { letterSpacing: `${bodyTextLook(theme).letterSpacing}px` };
    for (const words of ['★', 'novo', 'Só texto']) expect(screen.getByText(words)).toHaveStyle(body);
    expect(screen.getByText('Só texto').parentElement).toBe(rows());
  });

  it('draws the card, and its rows indented behind a rule', () => {
    const ref = React.createRef<View>();
    render(
      <SettingGroup ref={ref} title="t" checked={false} onChange={vi.fn()} copy={COPY} inactiveHint={HINT} dataTestId="r" style={{ marginTop: 7 }}>
        {null}
      </SettingGroup>,
    );
    expect(ref.current).toBe(screen.getByTestId('r'));
    expect(screen.getByTestId('r')).toHaveStyle({ marginTop: '7px', padding: '20px', backgroundColor: theme.palette.background.paper });
    expect(screen.getByTestId('r-dependents')).toHaveStyle({
      marginLeft: '12px',
      paddingLeft: '12px',
      borderLeftWidth: '2px',
      borderLeftColor: theme.palette.divider,
    });
    const hint = screen.getByTestId('r-hint');
    expect(hint).toHaveStyle({ flexDirection: 'row', alignItems: 'flex-start', gap: '8px' });
    expect(screen.getByTestId('icon-InfoOutlined')).toHaveStyle({ marginTop: '2px', flexShrink: '0' });
    expect(screen.getByTestId('icon-InfoOutlined')).toHaveAttribute('width', '16');
    expect(screen.getByTestId('icon-InfoOutlined').querySelector('path')).toHaveAttribute('fill', theme.palette.text.secondary);
    expect(screen.getByText(HINT)).toHaveStyle({ color: theme.palette.text.secondary, flexGrow: '1', minWidth: '0px' });
  });

  it('dims its rows and says why while the main switch is off, or disabled', () => {
    const { rerender } = render(group({ checked: false }));
    expectDimmed();
    rerender(group({ disabled: true }));
    expectDimmed();
    expect(main()).toHaveAttribute('aria-disabled', 'true');
  });

  it('keeps a dimmed row from flipping', async () => {
    const rowChange = vi.fn();
    render(group({ checked: false }, rowChange));
    await act(async () => {
      fireEvent.click(screen.getByTestId('row'));
      fireEvent.click(rowSwitch());
    });
    expect(rowChange).not.toHaveBeenCalled();
  });

  it('lights the rows once a turn-on is saved, not before', async () => {
    const save = deferred();
    const onChange = vi.fn(() => save.promise);
    const { rerender } = render(group({ checked: false, onChange }));
    fireEvent.click(main());
    expect(main()).toBeChecked();
    expectDimmed();
    rerender(group({ checked: true, onChange }));
    await act(async () => save.resolve());
    expectLit();
  });

  it('dims the rows at once on a turn-off, and lights them again when it is refused', async () => {
    const save = deferred();
    render(group({ onChange: () => save.promise }));
    fireEvent.click(main());
    expectDimmed();
    await act(async () => save.reject(new Error('x')));
    expectLit();
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.saveFailed);
  });

  it('takes the words `formatError` gives a refusal', async () => {
    render(group({ onChange: () => Promise.reject(new Error('x')), formatError: () => 'Sem conexão' }));
    fireEvent.click(main());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Sem conexão'));
  });
});

describe('a tap on a group', () => {
  it('flips from the title, and from nowhere else on the card', async () => {
    const onChange = vi.fn();
    render(group({ onChange, summary: 'Leva até a casa' }));
    const title = screen.getByTestId('g-title');
    expect(title.parentElement).toHaveAttribute('tabindex', '-1');
    expect(title.parentElement).not.toHaveAttribute('role');
    expect(title.parentElement).toHaveStyle({ cursor: 'pointer', flexShrink: '1', minWidth: '0px' });
    await act(async () => {
      fireEvent.click(screen.getByTestId('g'));
      fireEvent.click(screen.getByTestId('g-summary'));
    });
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(title));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('hands the focus a mouse press on the title brings to the main switch', () => {
    render(group());
    const focus = vi.spyOn(main(), 'focus');
    fireEvent.focusIn(screen.getByTestId('g-title').parentElement as HTMLElement);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
  });

  it('ignores the title while disabled', async () => {
    const onChange = vi.fn();
    render(group({ onChange, disabled: true }));
    expect(screen.getByTestId('g-title').parentElement).toHaveStyle({ cursor: 'auto' });
    await act(async () => fireEvent.click(screen.getByTestId('g-title')));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('flips a row and leaves the main switch alone', async () => {
    const rowChange = vi.fn();
    const onChange = vi.fn();
    render(group({ onChange }, rowChange));
    await act(async () => fireEvent.click(screen.getByTestId('row-title')));
    expect(rowChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(onChange).not.toHaveBeenCalled();
  });
});
