import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { deferred } from './__tests__/deferred';
import { settingSwitchInternals } from './SettingCard.look.native';
import type { SettingToggleProps } from './SettingCard.types.native';
import { SettingToggle } from './SettingToggle.native';
import { Icon } from '../../../icons/Icon.native';
import { PT_BR_SETTING_SWITCH_COPY as COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

const light = createUiTheme();
const dark = createUiTheme({ mode: 'dark' });

const ROW = { flexDirection: 'row', alignItems: 'center' };

const setting = (props: Partial<SettingToggleProps> = {}) => (
  <SettingToggle title="Avisos por e-mail" checked={false} onChange={vi.fn()} copy={COPY} testID="s" {...props} />
);
const toggle = () => screen.getByRole('switch', { name: 'Avisos por e-mail' });
const track = () => toggle().firstElementChild;
const status = () => screen.getByRole('status');

/** One flip whose save the test settles, on a setting its host keeps up to date. */
function renderSaving(props: Partial<SettingToggleProps> = {}) {
  const save = deferred();
  const onChange = vi.fn(() => save.promise);
  const view = render(setting({ onChange, ...props }));
  fireEvent.click(toggle());
  const accept = async () => {
    await act(async () => save.resolve());
  };
  const refuse = async () => {
    await act(async () => save.reject(new Error('internal')));
  };
  return { ...view, onChange, accept, refuse };
}

describe('SettingToggle (native) at rest', () => {
  it('is one switch, named by the title and described by the summary', () => {
    render(setting({ summary: 'Um resumo por dia' }));
    expect(toggle()).not.toBeChecked();
    expect(toggle()).toHaveAttribute('aria-busy', 'false');
    expect(toggle()).toHaveAccessibleDescription('Um resumo por dia');
    expect(toggle()).toHaveAttribute('data-testid', 's-switch');
    expect(screen.getByTestId('s-title')).toHaveTextContent('Avisos por e-mail');
    expect(screen.getByTestId('s-summary')).toHaveTextContent('Um resumo por dia');
    expect(status()).toHaveAttribute('aria-live', 'polite');
    expect(status()).toHaveTextContent('');
    expect(status()).toHaveStyle({ position: 'absolute' });
  });

  it('gives the row no role and no stop', () => {
    render(setting());
    expect(screen.getByTestId('s')).not.toHaveAttribute('role');
    expect(screen.getByTestId('s')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByTestId('s')).not.toHaveAttribute('aria-disabled');
  });

  it('draws no summary, no error and no spinner without one', () => {
    render(setting());
    expect(screen.queryAllByTestId('s-summary')).toHaveLength(0);
    expect(screen.queryAllByTestId('s-error')).toHaveLength(0);
    expect(screen.queryAllByTestId('s-saving')).toHaveLength(0);
    expect(toggle()).not.toHaveAttribute('aria-describedby');
  });

  it('describes the switch by a summary that is a node, which draws as given', () => {
    render(setting({ summary: <View testID="node" /> }));
    expect(screen.getByTestId('s-summary')).toContainElement(screen.getByTestId('node'));
    expect(toggle()).toHaveAttribute('aria-describedby', screen.getByTestId('s-summary').id);
  });

  it('puts a decorative icon in the quiet ink, and names nothing with it', () => {
    render(setting({ icon: <Icon name="NotificationsActive" /> }));
    const icon = screen.getByTestId('icon-NotificationsActive');
    expect(icon.querySelector('path')).toHaveAttribute('fill', light.palette.text.secondary);
    expect(icon.parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('takes headingLevel and draws the same title', () => {
    render(setting({ headingLevel: 'h2' }));
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
    expect(toggle()).toBeInTheDocument();
  });

  it('fills the checked track with `color`, the brand without one', () => {
    const { rerender } = render(setting({ checked: true, color: 'success' }));
    expect(track()).toHaveStyle({ backgroundColor: light.palette.success.main });
    rerender(setting({ checked: true }));
    expect(track()).toHaveStyle({ backgroundColor: light.palette.primary.main });
  });

  it('hands out its root, and lays `style` over it', () => {
    const ref = React.createRef<View>();
    render(<SettingToggle ref={ref} title="t" checked={false} onChange={vi.fn()} copy={COPY} dataTestId="r" style={{ marginTop: 7 }} />);
    expect(ref.current).toBe(screen.getByTestId('r'));
    expect(screen.getByTestId('r')).toHaveStyle({ marginTop: '7px' });
  });
});

describe('SettingToggle (native) surface', () => {
  it('draws a card on paper, and a row with no surface', () => {
    const { rerender } = render(setting());
    expect(screen.getByTestId('s')).toHaveStyle({
      gap: '12px',
      paddingTop: '20px',
      paddingLeft: '20px',
      borderTopLeftRadius: '16px',
      borderTopWidth: '1px',
      borderTopColor: light.palette.divider,
      backgroundColor: light.palette.background.paper,
    });
    rerender(setting({ variant: 'row' }));
    expect(screen.getByTestId('s')).toHaveStyle({ gap: '4px', paddingTop: '10px', paddingBottom: '10px' });
    expect(screen.getByTestId('s').style.backgroundColor).toBe('');
  });

  it.each([['light', light], ['dark', dark]] as const)('takes its inks from the %s theme', async (_mode, theme) => {
    const save = deferred();
    render(<UiProvider theme={theme}>{setting({ summary: 'Um resumo', onChange: () => save.promise })}</UiProvider>);
    expect(screen.getByTestId('s-title')).toHaveStyle({ color: theme.palette.text.primary });
    expect(screen.getByTestId('s-title').style).toMatchObject({ fontSize: '16px', lineHeight: '28px', fontWeight: '500' });
    expect(screen.getByTestId('s-summary')).toHaveStyle({ color: theme.palette.text.secondary });
    expect(screen.getByTestId('s-summary').style.fontSize).toBe('14px');
    fireEvent.click(toggle());
    expect(screen.getByTestId('s-saving').querySelectorAll('circle')[1]).toHaveStyle({ stroke: theme.palette.text.primary });
    await act(async () => save.reject(new Error('x')));
    expect(screen.getByTestId('s-error')).toHaveStyle({ color: theme.palette.danger.main });
    expect(screen.getByTestId('s-error').style.fontSize).toBe('14px');
  });

  it('gives a long title a box that wraps, beside a switch that keeps its size', () => {
    render(setting());
    expect(screen.getByTestId('s-title')).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
    expect(screen.getByTestId('s-title').parentElement).toHaveStyle({
      ...ROW,
      flexGrow: '1',
      flexWrap: 'wrap',
      minWidth: '0px',
      gap: '8px',
    });
    const control = screen.getByTestId('s-switch-container').parentElement;
    expect(control).toHaveStyle({ ...ROW, flexShrink: '0', gap: '8px' });
    expect(control?.parentElement).toHaveStyle({ ...ROW, gap: '12px' });
  });
});

describe('the resting track', () => {
  const themes: ReadonlyArray<[string, UiTheme]> = [
    ['light', light],
    ['dark', dark],
    ['tinted light page', createUiTheme({ palette: { background: { default: '#fdf8f2' } } })],
    ['tinted dark page', createUiTheme({ mode: 'dark', palette: { background: { default: '#5e1113' } } })],
  ];

  it.each(themes)('reads at 3:1 on the card and on the page, %s', (_name, theme) => {
    render(<UiProvider theme={theme}>{setting()}</UiProvider>);
    const resting = settingSwitchInternals(theme, false).restingTrack as string;
    expect(track()).toHaveStyle({ backgroundColor: resting });
    expect(getContrastRatio(resting, theme.palette.background.paper)).toBeGreaterThanOrEqual(3);
    expect(getContrastRatio(resting, theme.palette.background.default)).toBeGreaterThanOrEqual(3);
  });

  // jsdom does not work out `:focus-visible`: the browser's verdict is supplied.
  it('rings the track in ink while the keyboard is on it', () => {
    render(setting());
    expect(toggle().style.outlineWidth).toBe('');
    vi.spyOn(toggle(), 'matches').mockImplementation((selector) => selector === ':focus-visible');
    fireEvent.focusIn(toggle());
    expect(toggle().style).toMatchObject({
      outlineStyle: 'solid',
      outlineWidth: '2px',
      outlineOffset: '2px',
      outlineColor: light.palette.text.primary,
      borderTopLeftRadius: '13px',
    });
    fireEvent.focusOut(toggle());
    expect(toggle().style.outlineWidth).toBe('');
  });
});

describe('SettingToggle (native) saving', () => {
  it('shows the flip at once with a spinner and the words, and keeps what the host saved', async () => {
    const { onChange, accept, rerender } = renderSaving();
    expect(toggle()).toBeChecked();
    expect(toggle()).toHaveAttribute('aria-busy', 'true');
    expect(toggle()).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('s-saving')).toHaveAttribute('aria-hidden', 'true');
    expect(status()).toHaveTextContent(COPY.saving);
    rerender(setting({ checked: true, onChange }));
    await accept();
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
    expect(toggle()).toBeChecked();
    expect(toggle()).toHaveAttribute('aria-busy', 'false');
    expect(screen.queryAllByTestId('s-saving')).toHaveLength(0);
    expect(status()).toHaveTextContent('');
  });

  it('ignores a second flip while it saves, on the switch and on the row', async () => {
    const { onChange, accept } = renderSaving();
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('s')).toHaveStyle({ cursor: 'auto' });
    fireEvent.click(toggle());
    fireEvent.click(screen.getByTestId('s-title'));
    await accept();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('goes back and says why when the save is refused, and adds that to what the switch says', async () => {
    const { refuse } = renderSaving({ summary: 'Um resumo', formatError: () => 'Sem conexão' });
    await refuse();
    expect(toggle()).not.toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent('Sem conexão');
    expect(screen.getByTestId('s-error')).toBe(screen.getByRole('alert'));
    expect(toggle()).toHaveAccessibleDescription('Um resumo Sem conexão');
  });

  it('says the copy`s own failure where formatError has no words', async () => {
    const { refuse } = renderSaving({ formatError: () => undefined });
    await refuse();
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.saveFailed);
  });

  it('drops an old error when the saved value moves', async () => {
    const { refuse, rerender } = renderSaving();
    await refuse();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    rerender(setting({ checked: true }));
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('shows the saved value, and no error, when a refusal lands after it moved', async () => {
    const { onChange, refuse, rerender } = renderSaving();
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    rerender(setting({ checked: true, onChange }));
    await refuse();
    expect(toggle()).toBeChecked();
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
    expect(toggle()).toHaveAttribute('aria-busy', 'false');
  });

  it('says nothing to React when it left the screen before the save ended', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { refuse, unmount } = renderSaving();
    unmount();
    await refuse();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});

describe('a tap on the row', () => {
  it.each(['s', 's-title', 's-summary'])('flips the switch from %s', async (part) => {
    const onChange = vi.fn();
    render(setting({ onChange, summary: 'Um resumo' }));
    expect(screen.getByTestId('s')).toHaveStyle({ cursor: 'pointer' });
    await act(async () => fireEvent.click(screen.getByTestId(part)));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('hands the focus a mouse press brings to the switch, with no ring', () => {
    render(setting());
    const focus = vi.spyOn(toggle(), 'focus');
    fireEvent.focusIn(screen.getByTestId('s'));
    expect(focus).toHaveBeenCalledWith({ preventScroll: true, focusVisible: false });
  });

  it('leaves the focus of a control inside the row alone', () => {
    render(setting({ titleAction: <Pressable role="button" aria-label="Ajuda" /> }));
    const focus = vi.spyOn(toggle(), 'focus');
    fireEvent.focusIn(screen.getByRole('button', { name: 'Ajuda' }));
    expect(focus).not.toHaveBeenCalled();
  });

  it('flips once for a tap on the switch itself, and off again from on', async () => {
    const onChange = vi.fn();
    render(setting({ onChange, checked: true }));
    await act(async () => fireEvent.click(toggle()));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('leaves `titleAction` its own tap, enabled or not', async () => {
    const onChange = vi.fn();
    const help = vi.fn();
    const action = (disabled: boolean) => (
      <Pressable role="button" aria-label="Ajuda" disabled={disabled} onPress={help} />
    );
    const { rerender } = render(setting({ onChange, titleAction: action(false) }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Ajuda' })));
    expect(help).toHaveBeenCalledTimes(1);
    rerender(setting({ onChange, titleAction: action(true) }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Ajuda' })));
    expect(help).toHaveBeenCalledTimes(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does nothing while disabled, by touch or by the space bar', async () => {
    const onChange = vi.fn();
    render(setting({ onChange, disabled: true }));
    expect(toggle()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('s')).toHaveStyle({ cursor: 'auto' });
    await act(async () => {
      fireEvent.click(screen.getByTestId('s'));
      fireEvent.click(toggle());
      fireEvent.keyDown(toggle(), { key: ' ' });
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('answers the space bar once while enabled', async () => {
    const onChange = vi.fn();
    render(setting({ onChange }));
    await act(async () => fireEvent.keyDown(toggle(), { key: ' ' }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(true);
  });
});
