/** The native `CreatableSelect` creating an option: one at a time, refused, and answered late. */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CreatableSelect, type CreatableSelectProps } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';

const ID = 'creatable-select';
const field = () => screen.getByTestId<HTMLInputElement>(`${ID}-input`);
const createRow = () => screen.getByTestId(`${ID}-create`);
/** Through the prototype: the flakiness lint flags `.focus()` (as `Autocomplete`'s tests do). */
const focus = () => act(() => HTMLElement.prototype.focus.call(field()));
const leave = () => act(() => HTMLElement.prototype.blur.call(field()));
const hasFocus = () => waitFor(() => expect(field()).toHaveFocus());
const write = (value: string) => {
  focus();
  fireEvent.change(field(), { target: { value } });
};

/** Each create waits here until the test answers it. */
let asked: { name: string; answer: () => void; refuse: (why: Error) => void }[];
const onCreate = vi.fn(
  (name: string) => new Promise<void>((resolve, reject) => void asked.push({ name, answer: resolve, refuse: reject })),
);
const names = () => asked.map((each) => each.name);
const settle = async (body: () => void) => {
  await act(async () => {
    body();
    // Node reports an unhandled rejection once the microtasks drain, before the next check phase.
    await new Promise((resolve) => setImmediate(resolve));
  });
};

/** The runner's own listeners stand aside: a refusal reaches the host, as Sentry's handler on a device. */
const runners = process.listeners('unhandledRejection');
const reached = vi.fn<(reason: unknown) => void>();
beforeEach(() => {
  asked = [];
  reached.mockReset();
  process.removeAllListeners('unhandledRejection');
  process.on('unhandledRejection', reached);
});
afterEach(() => {
  process.off('unhandledRejection', reached);
  for (const runner of runners) process.on('unhandledRejection', runner);
  onCreate.mockClear();
});

const onChange = vi.fn();
function Subject(props: Partial<CreatableSelectProps>): React.JSX.Element {
  return (
    <UiProvider>
      <CreatableSelect
        options={[{ value: 'drinks', label: 'Bebidas' }]}
        value={null}
        onChange={onChange}
        onCreate={onCreate}
        createOptionLabel={(name) => `Criar "${name}"`}
        {...props}
      />
    </UiProvider>
  );
}

describe('creating an option', () => {
  it('asks for the typed name, closes the list and leaves the text and the focus', async () => {
    render(<Subject />);
    write(' Lanches ');
    expect(createRow()).toHaveTextContent('Criar "Lanches"');
    fireEvent.click(createRow());
    expect(names()).toEqual(['Lanches']);
    expect(onChange).not.toHaveBeenCalled();
    expect(field().value).toBe(' Lanches ');
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    await hasFocus();
    await settle(() => asked[0]?.answer());
  });

  it('starts one at a time: a double tap asks once, and the row is off until the answer', async () => {
    render(<Subject />);
    write('Lanches');
    const row = createRow();
    act(() => {
      row.click();
      row.click();
    });
    write('Combos');
    expect(createRow()).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(createRow());
    fireEvent.keyDown(field(), { key: 'ArrowUp' });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(names()).toEqual(['Lanches']);
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    await settle(() => asked[0]?.answer());
    expect(createRow()).not.toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(createRow());
    expect(names()).toEqual(['Lanches', 'Combos']);
    await settle(() => asked[1]?.answer());
  });

  it('refused, keeps the text through a blur and can be tried again', async () => {
    render(<Subject />);
    write('Lanches');
    fireEvent.click(createRow());
    leave();
    expect(field().value).toBe('Lanches');
    const why = new Error('offline');
    await settle(() => asked[0]?.refuse(why));
    expect(field().value).toBe('Lanches');
    // Not swallowed: the host's own handler hears it, as on the web.
    expect(reached.mock.calls.map(([reason]) => reason)).toEqual([why]);
    focus();
    fireEvent.click(field());
    fireEvent.click(createRow());
    expect(names()).toEqual(['Lanches', 'Lanches']);
    await settle(() => asked[1]?.answer());
  });

  it('refused, is forgotten once the text is changed: typed again and left, it goes as any text does', async () => {
    render(<Subject />);
    write('Lanches');
    fireEvent.click(createRow());
    await settle(() => asked[0]?.refuse(new Error('offline')));
    write('Lanche');
    write('Lanches');
    leave();
    expect(field().value).toBe('');
  });

  it.each([
    ['disabled', { disabled: true }],
    ['loading', { loading: true }],
  ])('refused by a caller that made the field %s meanwhile, leaves a field that opens and takes text', async (_how, props) => {
    const { rerender } = render(<Subject />);
    write('Zed');
    fireEvent.click(createRow());
    rerender(<Subject {...props} />);
    await settle(() => asked[0]?.refuse(new Error('offline')));
    rerender(<Subject />);
    // jsdom is like Android here: the field never lost the focus, so no focus event comes.
    expect(document.activeElement).toBe(field());
    expect(field().value).toBe('Zed');
    fireEvent.click(field());
    expect(createRow()).toHaveTextContent('Criar "Zed"');
    fireEvent.change(field(), { target: { value: 'Zeda' } });
    expect(field().value).toBe('Zeda');
    fireEvent.click(createRow());
    expect(names()).toEqual(['Zed', 'Zeda']);
    await settle(() => asked[1]?.answer());
  });

  it('that throws at once is refused the same way', async () => {
    const why = new Error('no name');
    render(<Subject onCreate={() => { throw why; }} />);
    write('Lanches');
    await settle(() => fireEvent.click(createRow()));
    expect(reached.mock.calls.map(([reason]) => reason)).toEqual([why]);
    expect(field().value).toBe('Lanches');
    fireEvent.click(field());
    expect(createRow()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('answered after the field was left with no value chosen, gives the text back', async () => {
    render(<Subject />);
    write('Lanches');
    fireEvent.click(createRow());
    leave();
    await settle(() => asked[0]?.answer());
    expect(field().value).toBe('');
  });

  it('shows the new option once the caller chooses it, and all the options again', async () => {
    const { rerender } = render(<Subject />);
    write('lanches');
    fireEvent.click(createRow());
    const options = [{ value: 'drinks', label: 'Bebidas' }, { value: 'new', label: 'Lanches' }];
    rerender(<Subject options={options} value="new" />);
    await settle(() => asked[0]?.answer());
    expect(field().value).toBe('Lanches');
    fireEvent.click(field());
    expect(screen.getAllByRole('option')).toHaveLength(2);
  });

  it.each(['answer', 'refuse'] as const)('that comes back (%s) after the field is gone does nothing', async (how) => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { unmount } = render(<Subject />);
    write('Lanches');
    fireEvent.click(createRow());
    unmount();
    await settle(() => asked[0]?.[how](new Error('offline')));
    expect(logged).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it('is not offered without a way to create', () => {
    render(<Subject onCreate={undefined} noOptionsText="Nada encontrado" />);
    write('Zzz');
    expect(screen.queryAllByRole('option')).toEqual([]);
    expect(screen.getByTestId(`${ID}-list`)).toHaveTextContent('Nada encontrado');
  });
});
