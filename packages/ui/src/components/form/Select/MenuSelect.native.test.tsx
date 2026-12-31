import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, BackHandler, Platform, Pressable, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as folderEntry from './index.native';
import { MenuSelect } from './menu.native';
import { OpensAbove } from './MenuSelect.stories';
import { splitNaming, triggerNaming } from './Select.naming.native';
import { Dialog } from '../../feedback/Dialog/Dialog.native';
import type { Focusable } from '../../utility/TopLayer/TopLayer.base';

/**
 * THE NATIVE `MenuSelect`, and what it shares with the native `Select`: the
 * name on the trigger, Android's Back and the focus. The look and the picks are
 * covered by `Select.native.test.tsx`: it is the same component.
 */
const OPTIONS = [
  { value: 'seg', label: 'Segunda-feira' },
  { value: 'ter', label: 'Terça-feira' },
  { value: 'qua', label: 'Quarta-feira', disabled: true },
];

const trigger = (): HTMLElement => screen.getByRole('combobox');

/** An option that holds the keyboard's focus, as Tab leaves it. */
const focusedOption = async (): Promise<HTMLElement> => {
  const option = screen.getAllByRole('option')[0] as HTMLElement;
  await act(async () => {
    // eslint-disable-next-line test-flakiness/no-focus-check -- jsdom has no Tab; the result is awaited below.
    option.focus();
  });
  await waitFor(() => expect(option).toHaveFocus());
  return option;
};

/**
 * The whole key, from where the focus is. Android's Back is the same call: both
 * reach the list as its `Modal`'s `onRequestClose`, and Escape's key-up is how
 * react-native-web makes it.
 */
const escape = (target: Element): void => {
  fireEvent.keyDown(target, { key: 'Escape' });
  fireEvent.keyUp(target, { key: 'Escape' });
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('MenuSelect (native): the second entry', () => {
  it('is the native Select, from its own entry and from the folder', () => {
    expect(folderEntry.MenuSelect).toBe(MenuSelect);
    expect(MenuSelect).toBe(folderEntry.Select);
  });

  it('opens, picks and reports as Select does, and never searches', async () => {
    const onChange = vi.fn();
    const many = Array.from({ length: 12 }, (_, i) => ({ value: i, label: `Opção ${i}` }));
    render(<MenuSelect dataTestId="m" options={many} onChange={onChange} />);
    fireEvent.click(screen.getByTestId('m-select'));
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);
    expect(screen.getAllByRole('option')).toHaveLength(12);
    fireEvent.click(screen.getByTestId('m-option-7'));
    expect(onChange).toHaveBeenCalledWith({ target: { value: 7 } }, many[7]);
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('opens an empty list with no option, and closes it again', async () => {
    render(<MenuSelect options={[]} aria-label="Dia" />);
    fireEvent.click(trigger());
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    fireEvent.click(trigger());
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
  });

  it('shows nothing chosen for a value that is not among the options', () => {
    render(<MenuSelect options={OPTIONS} value="dom" aria-label="Dia" />);
    expect(trigger()).toHaveTextContent('');
    fireEvent.click(trigger());
    for (const option of screen.getAllByRole('option')) {
      expect(option).toHaveAttribute('aria-selected', 'false');
    }
  });

  it('does not pick a disabled option, and the list stays open', () => {
    const onChange = vi.fn();
    render(<MenuSelect dataTestId="m" options={OPTIONS} onChange={onChange} />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getByTestId('m-option-qua'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('listbox')).toBeInTheDocument();
  });
});

describe('MenuSelect (native): the name is on the trigger', () => {
  it('puts the aria-label on the combobox, and not on the box around it', () => {
    render(<MenuSelect dataTestId="m" options={OPTIONS} aria-label="Dia" />);
    expect(screen.getByRole('combobox', { name: 'Dia' })).toBe(screen.getByTestId('m-select'));
    expect(screen.getByTestId('m')).not.toHaveAttribute('aria-label');
  });

  it('lets the aria-label win over the visible label, as the web does', () => {
    render(<MenuSelect options={OPTIONS} label="Dia" aria-label="Filtro 1: dia" />);
    expect(screen.getByRole('combobox', { name: 'Filtro 1: dia' })).not.toHaveAttribute('aria-labelledby');
    expect(screen.getByText('Dia')).toBeInTheDocument();
  });

  it("joins the caller's aria-describedby after the helper text's own id", () => {
    render(
      <>
        <MenuSelect dataTestId="m" options={OPTIONS} aria-label="Dia" helperText="Ajuda" aria-describedby="erro" />
        <View id="erro" />
      </>,
    );
    const helperId = screen.getByText('Ajuda').id;
    expect(helperId).toBeTruthy();
    expect(trigger()).toHaveAttribute('aria-describedby', `${helperId} erro`);
    expect(screen.getByTestId('m')).not.toHaveAttribute('aria-describedby');
  });

  it('carries no empty description when there is none', () => {
    render(<MenuSelect options={OPTIONS} aria-label="Dia" />);
    expect(trigger()).not.toHaveAttribute('aria-describedby');
  });

  it('speaks the words on a device, where ids say nothing', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const base = { labelId: 'l', helperId: 'h', display: 'Terça-feira' };
    // A label replaces the text inside the control, so the choice travels as the value.
    expect(
      triggerNaming({ ...base, caller: { 'aria-label': 'Filtro' }, label: 'Dia', helperText: 'Ajuda' }),
    ).toEqual({
      accessibilityLabel: 'Filtro',
      accessibilityValue: { text: 'Terça-feira' },
      accessibilityHint: 'Ajuda',
    });
    // The visible label names it when the caller gives none; the caller's hint wins.
    expect(
      triggerNaming({ ...base, caller: { accessibilityHint: 'Dica' }, label: 'Dia', helperText: 'Ajuda' }),
    ).toMatchObject({ accessibilityLabel: 'Dia', accessibilityHint: 'Dica' });
    // Unnamed: the text inside is read, and is not said twice.
    expect(triggerNaming({ ...base, caller: {} })).toEqual({ accessibilityHint: undefined });
  });

  it("takes React Native's own accessibilityLabel for the name too", () => {
    const [caller, rest] = splitNaming({ accessibilityLabel: 'Dia', id: 'x' });
    expect(caller['aria-label']).toBe('Dia');
    expect(rest).toEqual({ id: 'x' });
  });
});

describe('MenuSelect (native): Back', () => {
  it('closes the open list, once, and is left alone while the list is closed', async () => {
    const onClose = vi.fn();
    render(<MenuSelect options={OPTIONS} onClose={onClose} />);
    escape(document.body);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(trigger());
    escape(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    escape(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('gives the focus back to the trigger', async () => {
    render(<MenuSelect options={OPTIONS} />);
    fireEvent.click(trigger());
    escape(await focusedOption());
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it("is the Modal's to take: the list never subscribes to the screen's own Back", () => {
    const add = vi.spyOn(BackHandler, 'addEventListener');
    render(<MenuSelect options={OPTIONS} />);
    fireEvent.click(trigger());
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(add).not.toHaveBeenCalled();
  });

  it('closes the list and not the dialog it is in, and the next one closes the dialog', async () => {
    const onDialogClose = vi.fn();
    render(
      <Dialog open onClose={onDialogClose} title="Entrega">
        <MenuSelect options={OPTIONS} />
      </Dialog>,
    );
    fireEvent.click(trigger());
    escape(await focusedOption());
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
    expect(onDialogClose).not.toHaveBeenCalled();
    escape(trigger());
    expect(onDialogClose).toHaveBeenCalledTimes(1);
  });
});

describe('MenuSelect (native): focus', () => {
  /** A form that sends the reader to the field that is wrong. */
  function Form({ disabled, rootRef }: { disabled?: boolean; rootRef?: React.Ref<View> }): React.JSX.Element {
    const field = React.useRef<Focusable>(null);
    return (
      <>
        <MenuSelect dataTestId="m" ref={rootRef} inputRef={field} options={OPTIONS} disabled={disabled} />
        {/* eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- the handle's own synchronous focus(), the call under test; its result is awaited below. */}
        <Pressable testID="send" onPress={() => field.current?.focus()} />
      </>
    );
  }

  it('focuses the trigger through inputRef, and keeps ref on the root View', async () => {
    const root = React.createRef<View>();
    render(<Form rootRef={root} />);
    fireEvent.click(screen.getByTestId('send'));
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(root.current).toBe(screen.getByTestId('m'));
  });

  it('gives the focus back to the trigger after a pick', async () => {
    render(<MenuSelect dataTestId="m" options={OPTIONS} />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getAllByRole('option')[0] as HTMLElement);
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
  });

  it('leaves the focus where it was while disabled', async () => {
    render(<Form disabled />);
    fireEvent.click(screen.getByTestId('send'));
    await waitFor(() => expect(document.body).toHaveFocus());
  });

  /** A caller that sends the focus on to its next field when the list closes. */
  const Onward = (): React.JSX.Element => {
    const next = React.useRef<View>(null);
    return (
      <>
        {/* eslint-disable-next-line test-flakiness/no-focus-check -- the caller's own synchronous focus(); its result is awaited below. */}
        <MenuSelect options={OPTIONS} onClose={() => next.current?.focus()} />
        <Pressable ref={next} testID="next" />
      </>
    );
  };

  it('lets a caller move the focus on from onClose', async () => {
    render(<Onward />);
    fireEvent.click(trigger());
    fireEvent.click(screen.getAllByRole('option')[0] as HTMLElement);
    await waitFor(() => expect(screen.getByTestId('next')).toHaveFocus());
  });

  describe('on a device, where only the accessibility event moves it', () => {
    /** react-native-web has no `sendAccessibilityEvent`; React Native does. */
    const send = vi.fn();
    beforeEach(() => {
      send.mockClear();
      Object.assign(AccessibilityInfo, { sendAccessibilityEvent: send });
    });
    afterEach(() => {
      Reflect.deleteProperty(AccessibilityInfo, 'sendAccessibilityEvent');
    });

    it('sends it to the trigger through inputRef', () => {
      render(<Form />);
      fireEvent.click(screen.getByTestId('send'));
      expect(send.mock.calls).toEqual([[trigger(), 'focus']]);
    });

    it('sends it to the trigger after a pick', () => {
      render(<MenuSelect options={OPTIONS} />);
      fireEvent.click(trigger());
      expect(send).not.toHaveBeenCalled();
      fireEvent.click(screen.getAllByRole('option')[0] as HTMLElement);
      expect(send.mock.calls).toEqual([[trigger(), 'focus']]);
    });

    it('sends it to the trigger on Back', () => {
      render(<MenuSelect options={OPTIONS} />);
      fireEvent.click(trigger());
      escape(document.body);
      expect(send.mock.calls).toEqual([[trigger(), 'focus']]);
    });

    it('sends nothing while disabled', () => {
      render(<Form disabled />);
      fireEvent.click(screen.getByTestId('send'));
      expect(send).not.toHaveBeenCalled();
    });
  });
});

describe('MenuSelect (native): keys in a browser', () => {
  it('closes on Escape from an option, once, and gives the focus back to the trigger', async () => {
    const onClose = vi.fn();
    render(<MenuSelect options={OPTIONS} onClose={onClose} />);
    fireEvent.click(trigger());
    escape(await focusedOption());
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([' ', 'ArrowDown', 'ArrowUp'])('opens on "%s", once, and does not scroll the page', (key) => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    render(<MenuSelect options={OPTIONS} onOpen={onOpen} onClose={onClose} />);
    // `fireEvent` answers false when the default action, the scroll, was prevented.
    expect(fireEvent.keyDown(trigger(), { key })).toBe(false);
    fireEvent.keyUp(trigger(), { key });
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('leaves any other key to the page', () => {
    render(<MenuSelect options={OPTIONS} />);
    expect(fireEvent.keyDown(trigger(), { key: 'Tab' })).toBe(true);
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
  });

  it.each([' ', 'ArrowDown', 'ArrowUp'])('leaves "%s" to the page while disabled', (key) => {
    render(<MenuSelect options={OPTIONS} disabled />);
    expect(fireEvent.keyDown(trigger(), { key })).toBe(true);
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
  });
});

/** A host that disables its fields while it saves may do it with a list open. */
describe('MenuSelect (native): disabled while its list is open', () => {
  const openThenDisable = (): ReturnType<typeof vi.fn> => {
    const onClose = vi.fn();
    const { rerender } = render(<MenuSelect options={OPTIONS} onClose={onClose} />);
    fireEvent.click(trigger());
    rerender(<MenuSelect options={OPTIONS} onClose={onClose} disabled />);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    return onClose;
  };

  it('still closes on Escape from the trigger, once', () => {
    const onClose = openThenDisable();
    escape(trigger());
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('still closes on Escape from an option, once', async () => {
    const onClose = openThenDisable();
    escape(await focusedOption());
    await waitFor(() => expect(trigger()).toHaveFocus());
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("still closes on Android's Back, once", () => {
    const onClose = openThenDisable();
    escape(document.body);
    expect(screen.queryAllByRole('listbox')).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('MenuSelect (native): the story whose list opens above', () => {
  it('shows its value and keeps a pick', async () => {
    render(<>{OpensAbove.render?.({ options: [] }, {} as never)}</>);
    expect(trigger()).toHaveTextContent('Segunda-feira');
    fireEvent.click(trigger());
    fireEvent.click(await screen.findByRole('option', { name: 'Terça-feira' }));
    await waitFor(() => expect(trigger()).toHaveTextContent('Terça-feira'));
  });
});
