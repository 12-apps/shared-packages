/** The native card in react-native-web: closed, open, saving, and every way out. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Text, TextInput, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { deferred } from './__tests__/deferred';
import { bodyTextLook } from './SettingCard.look.native';
import { SettingCard } from './SettingCard.native';
import type { SettingCardProps } from './SettingCard.types.native';
import { PT_BR_SETTING_CARD_COPY as COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { heldColors } from '../../form/Button/Button.held.colors';
import { FormHoldProvider, useFormBusy, useFormHold } from '../../form/FormHold/FormHold';

const light = createUiTheme();
/** What only the body text sets, and never a `View`. */
const BODY = { letterSpacing: `${bodyTextLook(light).letterSpacing}px` };
const LONG = 'As contas abertas aqui são fechadas depois de trinta minutos sem uso, em qualquer aparelho da loja';

afterEach(() => {
  vi.restoreAllMocks();
});

const card = (props: Partial<SettingCardProps> = {}) => (
  <SettingCard
    title="Tempo de sessão"
    summary="Sair depois de 30 minutos"
    status={{ label: 'Ligado', color: 'success' }}
    learnMore="Sessões longas são um risco em um aparelho compartilhado."
    copy={COPY}
    onSave={vi.fn()}
    testID="c"
    {...props}
  >
    {props.children ?? <TextInput testID="minutes" aria-label="Minutos" />}
  </SettingCard>
);

const id = (testId: string) => screen.getByTestId(testId);
const gone = (testId: string) => screen.queryByTestId(testId);
const press = async (testId: string): Promise<void> => {
  await act(async () => void fireEvent.click(id(testId)));
};
const root = () => id('c');
const stateOf = () => root().getAttribute('data-state');
const failing = () => Promise.reject(new Error('HTTP 500'));

describe('a closed card (native)', () => {
  it('is a region named by its title, with the pill, the summary and Edit, and no form', () => {
    render(card());
    expect(screen.getByRole('region', { name: 'Tempo de sessão' })).toBe(root());
    expect(screen.getByRole('heading', { level: 3, name: 'Tempo de sessão' })).toBe(id('c-title'));
    expect(id('c-status')).toHaveTextContent('Ligado');
    expect(id('c-summary')).toHaveTextContent('Sair depois de 30 minutos');
    expect(id('c-edit')).toHaveTextContent(COPY.edit);
    expect(screen.getByRole('button', { name: `${COPY.edit} Tempo de sessão` })).toBe(id('c-edit'));
    expect(stateOf()).toBe('closed');
    expect(root()).not.toHaveAttribute('aria-busy');
    expect(gone('minutes')).toBeNull();
    expect(gone('c-body')).toBeNull();
  });

  it('takes the heading level the page gives it', () => {
    render(card({ headingLevel: 'h2' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Tempo de sessão' })).toBeInTheDocument();
  });

  it('keeps the action beside the title apart from Edit, read-only included', async () => {
    const onHelp = vi.fn();
    render(card({ disabled: true, titleAction: <Text role="button" onPress={onHelp}>Ajuda</Text> }));
    const action = screen.getByRole('button', { name: 'Ajuda' });
    expect(id('c-title').nextElementSibling).toBe(action);
    fireEvent.click(action);
    expect(onHelp).toHaveBeenCalledTimes(1);
    expect(id('c-edit')).toBeDisabled();
    await press('c-edit');
    expect(stateOf()).toBe('closed');
  });

  it('draws text given to its slots inside a Text, and an icon unseen by a screen reader', () => {
    render(card({ titleAction: 'novo', closedPreview: 'Prévia', icon: <View testID="icon" /> }));
    expect(screen.getByText('novo')).toHaveStyle(BODY);
    expect(screen.getByText('Prévia')).toBeInTheDocument();
    expect(id('icon').parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('draws a character given as its icon inside a Text, in the quiet ink', () => {
    render(card({ icon: '★' }));
    expect(screen.getByText('★')).toHaveStyle({ ...BODY, color: light.palette.text.secondary });
    expect(screen.getByText('★').parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows the preview only while closed', async () => {
    render(card({ closedPreview: <View testID="preview" /> }));
    expect(id('c-summary')).not.toContainElement(id('preview'));
    await press('c-edit');
    expect(gone('preview')).toBeNull();
    await press('c-cancel');
    expect(id('preview')).toBeInTheDocument();
  });

  it('holds a summary past two lines in an [i], which an open card has not', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(80);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(40);
    render(card({ summary: LONG }));
    const info = screen.getByRole('button', { name: COPY.moreInfo });
    expect(id('c-title').parentElement).toContainElement(info);
    fireEvent.click(info);
    expect(screen.getByRole('tooltip')).toHaveTextContent(LONG);
    expect(stateOf()).toBe('closed');
    await press('c-edit');
    await waitFor(() => expect(screen.queryByRole('button', { name: COPY.moreInfo })).toBeNull());
  });

  it('hands its root to the host`s ref', () => {
    const ref = React.createRef<View>();
    render(<SettingCard ref={ref} title="Fuso" copy={COPY} onSave={vi.fn()} testID="c">{null}</SettingCard>);
    expect(ref.current).toBe(root());
  });
});

describe('an open card (native)', () => {
  it('asks a browser for no Back, which react-native-web logs as an error', () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(card({ defaultOpen: true }));
    expect(logged).not.toHaveBeenCalled();
  });

  it('holds the form in place, as a group named by the title, on the open surface', async () => {
    render(card());
    const closed = root().style.boxShadow;
    await press('c-edit');
    expect(stateOf()).toBe('open');
    expect(screen.getByRole('group', { name: 'Tempo de sessão' })).toContainElement(id('minutes'));
    expect(id('c-save')).toHaveTextContent(COPY.save);
    expect(id('c-cancel')).toHaveTextContent(COPY.cancel);
    expect(gone('c-summary')).toBeNull();
    expect(gone('c-edit')).toBeNull();
    expect(root()).toHaveStyle({ borderTopColor: light.palette.primary.main });
    expect(root().style.boxShadow).not.toBe(closed);
  });

  it('lets both actions wrap in a narrow card, and stands the status and Edit at the middle of their row', async () => {
    render(card());
    expect(id('c-status')).toHaveStyle({ alignSelf: 'center' });
    expect(id('c-edit')).toHaveStyle({ alignSelf: 'center' });
    await press('c-edit');
    expect(id('c-save')).toHaveStyle({ flexShrink: 1 });
    expect(id('c-cancel')).toHaveStyle({ flexShrink: 1 });
    // One line would end in an ellipsis; `wrapLabel` leaves the words whole.
    for (const words of [COPY.save, COPY.cancel]) expect(screen.getByText(words)).not.toHaveStyle({ textOverflow: 'ellipsis' });
  });

  it('draws text given as its form inside a Text', () => {
    render(card({ defaultOpen: true, children: 'Nada a mudar' }));
    expect(screen.getByText('Nada a mudar')).toHaveStyle(BODY);
  });

  it('says more only when asked, from a button that names what it opens', async () => {
    render(card({ defaultOpen: true }));
    const more = id('c-learn-more');
    const region = id('c-learn-more-content');
    expect(more).toHaveTextContent(COPY.learnMore);
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(region).toHaveAttribute('aria-hidden', 'true');
    expect(region.querySelector(`[id="${more.getAttribute('aria-controls')}"]`)).toHaveTextContent('Sessões longas');
    await press('c-learn-more');
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(region).not.toHaveAttribute('aria-hidden', 'true');
  });

  it('has no such button with nothing more to say', () => {
    render(card({ defaultOpen: true, learnMore: undefined }));
    expect(gone('c-learn-more')).toBeNull();
  });

  it('asks a host that holds `open`, and follows only it', async () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(card({ open: false, onOpenChange }));
    await press('c-edit');
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(stateOf()).toBe('closed');
    rerender(card({ open: true, onOpenChange }));
    expect(id('minutes')).toBeInTheDocument();
  });
});

describe('where the focus goes (native, in a browser)', () => {
  const fields = (children: React.ReactNode) => card({ children });

  it('goes to the first field, and back to Edit', async () => {
    render(card());
    await press('c-edit');
    await waitFor(() => expect(id('minutes')).toHaveFocus());
    await press('c-cancel');
    await waitFor(() => expect(id('c-edit')).toHaveFocus());
  });

  it('passes a control that is off, out of the Tab order or not drawn', async () => {
    const refuses = (node: HTMLElement | null): void => {
      if (node) node.focus = () => undefined;
    };
    render(
      fields(
        <>
          <input disabled />
          <input type="hidden" />
          <input tabIndex={-1} />
          <fieldset disabled><button type="button">x</button></fieldset>
          <input ref={refuses} />
          <TextInput testID="second" />
        </>,
      ),
    );
    await press('c-edit');
    await waitFor(() => expect(id('second')).toHaveFocus());
  });

  it('leaves it with a field that took it itself', async () => {
    render(fields(<><TextInput testID="first" /><TextInput testID="second" autoFocus /></>));
    await press('c-edit');
    await waitFor(() => expect(id('second')).toHaveFocus());
  });

  it('goes to the form itself when nothing in it can take it', async () => {
    vi.spyOn(HTMLButtonElement.prototype, 'focus').mockImplementation(() => undefined);
    render(card({ learnMore: undefined, children: <Text>Nada</Text> }));
    await press('c-edit');
    await waitFor(() => expect(id('c-body')).toHaveFocus());
    expect(id('c-body')).toHaveAttribute('tabindex', '-1');
  });

  it('stays where the page put it when the card is mounted open', async () => {
    render(card({ defaultOpen: true }));
    await waitFor(() => expect(document.body).toHaveFocus());
  });
});

describe('saving (native)', () => {
  it('says it is saving, keeps Save`s focus, then closes with the focus on Edit', async () => {
    const save = deferred();
    const onSave = vi.fn(() => save.promise);
    render(card({ onSave }));
    await press('c-edit');
    // Through the prototype: the flakiness lint flags `.focus()`.
    act(() => void HTMLElement.prototype.focus.call(id('c-save')));
    await press('c-save');
    expect(id('c-save')).toHaveTextContent(COPY.saving);
    expect(id('c-save')).toHaveAttribute('aria-disabled', 'true');
    expect(id('c-save')).toBeEnabled();
    await waitFor(() => expect(id('c-save')).toHaveFocus());
    expect(id('c-saving')).toHaveAttribute('aria-hidden', 'true');
    expect(root()).toHaveAttribute('aria-busy', 'true');
    expect(id('c-cancel')).toBeDisabled();
    await press('c-save');
    await press('c-save');
    expect(onSave).toHaveBeenCalledTimes(1);
    await act(async () => save.resolve());
    expect(stateOf()).toBe('closed');
    await waitFor(() => expect(id('c-edit')).toHaveFocus());
  });

  it('stays open on a failure, with the fallback sentence tied to Save, and clean the next time', async () => {
    render(card({ onSave: failing, defaultOpen: true }));
    expect(id('c-save')).not.toHaveAttribute('aria-describedby');
    await press('c-save');
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.saveFailed);
    expect(id('c-error')).toHaveAttribute('id', id('c-save').getAttribute('aria-describedby'));
    expect(stateOf()).toBe('open');
    expect(id('c-save')).toHaveTextContent(COPY.save);
    expect(id('c-save')).not.toHaveAttribute('aria-disabled');
    await press('c-cancel');
    await press('c-edit');
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('drops the failure`s line when `saveErrorClearKey` changes, and stays open (FUT-9469)', async () => {
    const { rerender } = render(card({ onSave: failing, defaultOpen: true, saveErrorClearKey: 0 }));
    await press('c-save');
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.saveFailed);
    rerender(card({ onSave: failing, defaultOpen: true, saveErrorClearKey: 0 }));
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.saveFailed);
    rerender(card({ onSave: failing, defaultOpen: true, saveErrorClearKey: 1 }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(id('c-save')).not.toHaveAttribute('aria-describedby');
    expect(stateOf()).toBe('open');
  });

  it('keeps the failure`s line through an <Activity> hide and reveal with the same key (FUT-9469 R1)', async () => {
    const tree = (mode: 'visible' | 'hidden') => (
      <React.Activity mode={mode}>{card({ onSave: failing, defaultOpen: true, saveErrorClearKey: 4 })}</React.Activity>
    );
    const { rerender } = render(tree('visible'));
    await press('c-save');
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.saveFailed);
    rerender(tree('hidden'));
    rerender(tree('visible'));
    expect(screen.getByRole('alert')).toHaveTextContent(COPY.saveFailed);
  });

  it('shows the host`s sentence, a handler that throws included', async () => {
    const onSave = () => {
      throw new Error('conflict');
    };
    render(card({ onSave, defaultOpen: true, formatError: () => 'Outra pessoa mudou isto.' }));
    await press('c-save');
    expect(screen.getByRole('alert')).toHaveTextContent('Outra pessoa mudou isto.');
  });

  it('says it waits however `saveDisabled` moves meanwhile, and what `saveDisabled` says after', async () => {
    const save = deferred();
    const saving = (saveDisabled: boolean) => card({ onSave: () => save.promise, defaultOpen: true, saveDisabled });
    const { rerender } = render(saving(false));
    await press('c-save');
    rerender(saving(true));
    expect(id('c-save')).toHaveAttribute('aria-disabled', 'true');
    rerender(saving(false));
    expect(id('c-save')).toHaveAttribute('aria-disabled', 'true');
    expect(id('c-save')).toBeEnabled();
    rerender(saving(true));
    await act(async () => save.reject(new Error('x')));
    expect(id('c-save')).toHaveAttribute('aria-disabled', 'true');
    rerender(saving(false));
    expect(id('c-save')).not.toHaveAttribute('aria-disabled');
  });

  it('takes no press while `saveDisabled`', async () => {
    const onSave = vi.fn();
    render(card({ onSave, saveDisabled: true, defaultOpen: true }));
    expect(id('c-save')).toBeDisabled();
    await press('c-save');
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('a card held by its form (native)', () => {
  const Upload = ({ on }: { on: boolean }) => {
    useFormHold('logo', on);
    return <View testID="upload" />;
  };
  const PageBusy = () => <Text testID="page">{String(useFormBusy())}</Text>;

  it('holds its Save, in the held colours and with no spinner, and leaves Cancel live', async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const held = (on: boolean) => card({ onSave, onCancel, defaultOpen: true, children: <Upload on={on} /> });
    const { rerender } = render(held(true));
    expect(id('c-save')).toHaveAttribute('aria-disabled', 'true');
    expect(id('c-save')).toBeEnabled();
    expect(id('c-save')).toHaveStyle({ backgroundColor: heldColors(light).backgroundColor, flexShrink: 1 });
    expect(screen.getByText(COPY.save)).toHaveStyle({ color: heldColors(light).color });
    expect(gone('c-saving')).toBeNull();
    expect(root()).not.toHaveAttribute('aria-busy');
    await press('c-save');
    expect(onSave).not.toHaveBeenCalled();
    rerender(held(false));
    expect(id('c-save')).not.toHaveAttribute('aria-disabled');
    await press('c-save');
    expect(onSave).toHaveBeenCalledTimes(1);
    await press('c-edit');
    await press('c-cancel');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('stays marked as held when `saveDisabled` comes and goes', () => {
    const held = (saveDisabled: boolean) => card({ defaultOpen: true, saveDisabled, children: <Upload on /> });
    const { rerender } = render(held(true));
    rerender(held(false));
    expect(id('c-save')).toHaveAttribute('aria-disabled', 'true');
    expect(id('c-save')).toBeEnabled();
  });

  it('is held alone: neither the page nor another card is', () => {
    render(
      <FormHoldProvider>
        <PageBusy />
        {card({ defaultOpen: true, children: <Upload on /> })}
        <SettingCard title="Tema" copy={COPY} defaultOpen onSave={vi.fn()} testID="other">{null}</SettingCard>
      </FormHoldProvider>,
    );
    expect(id('c-save')).toHaveAttribute('aria-disabled', 'true');
    expect(id('other-save')).not.toHaveAttribute('aria-disabled');
    expect(id('page')).toHaveTextContent('false');
  });
});

describe('Cancel and Escape (native)', () => {
  it('closes without saving, tells the host, and drops the draft', async () => {
    const onCancel = vi.fn();
    const onSave = vi.fn();
    render(card({ onCancel, onSave }));
    await press('c-edit');
    fireEvent.change(id('minutes'), { target: { value: '45' } });
    await press('c-cancel');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    await press('c-edit');
    expect(id('minutes')).toHaveValue('');
  });

  const escape = async (testId: string): Promise<void> => {
    await act(async () => {
      fireEvent.keyDown(id(testId), { key: 'Escape' });
      fireEvent.keyUp(id(testId), { key: 'Escape' });
    });
  };

  it.each(['minutes', 'c-learn-more'])('cancels on Escape from %s, and keeps the key from a dialog around it', async (from) => {
    const onCancel = vi.fn();
    const onKeyUp = vi.fn();
    document.addEventListener('keyup', onKeyUp);
    render(card({ onCancel }));
    await press('c-edit');
    fireEvent.keyDown(id(from), { key: 'a' });
    fireEvent.keyUp(id(from), { key: 'a' });
    expect(stateOf()).toBe('open');
    expect(onKeyUp).toHaveBeenCalledTimes(1);
    await escape(from);
    expect(stateOf()).toBe('closed');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onKeyUp).toHaveBeenCalledTimes(1);
    document.removeEventListener('keyup', onKeyUp);
  });

  it('is not cancelled by an Escape that a layer or a list in its form answers, nor while it saves', async () => {
    const onCancel = vi.fn();
    const { createPortal } = await import('react-dom');
    const children = (
      <>
        {createPortal(<input data-testid="layer" />, document.body)}
        <div onKeyUp={(event) => event.stopPropagation()}><input data-testid="list" /></div>
      </>
    );
    render(card({ onCancel, onSave: () => new Promise(() => undefined), children }));
    await press('c-edit');
    await escape('layer');
    await escape('list');
    // The layer closed on the press, so the key comes up in the card.
    fireEvent.keyDown(id('layer'), { key: 'Escape' });
    fireEvent.keyUp(id('c-cancel'), { key: 'Escape' });
    expect(stateOf()).toBe('open');
    await press('c-save');
    await escape('c-save');
    expect(stateOf()).toBe('open');
    expect(onCancel).not.toHaveBeenCalled();
  });
});

it('draws both states in the dark theme too', async () => {
  const dark = createUiTheme({ mode: 'dark' });
  render(<UiProvider theme={dark}>{card()}</UiProvider>);
  expect(within(root()).getByRole('heading')).toHaveStyle({ color: dark.palette.text.primary });
  await press('c-edit');
  expect(root()).toHaveStyle({ borderTopColor: dark.palette.primary.main });
});
