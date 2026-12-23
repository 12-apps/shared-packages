/**
 * The native SequenceResolver (react-native-web in jsdom): the intro, a step's
 * verbs, Back with the host's inverse, the busy and error path, the end screen,
 * closing by its button, Escape and the backdrop, and the phone sheet.
 */
import { act, cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { pressWithMouse } from '../../../../__tests__/press.native';
import type { SequenceIntro } from '../SequenceResolver.types.native';
import { click, escape, latch, P, renderResolver, saveStep, stepLabel } from './sequence-native.fixture';

afterEach(() => {
  cleanup();
});

const intro = (overrides: Partial<SequenceIntro> = {}): SequenceIntro => ({
  title: '3 problemas a resolver',
  description: 'Resolva um tipo ou todos.',
  categories: [
    { label: 'Compras', description: 'Sem preço de custo', count: 2, onPick: vi.fn() },
    { label: 'Perdas', count: 1, onPick: vi.fn() },
  ],
  startAllLabel: 'Resolver todos',
  onStartAll: vi.fn(),
  ...overrides,
});

const nameOfDialog = (): string => {
  const dialog = screen.getByRole('dialog');
  const id = dialog.getAttribute('aria-labelledby') ?? '';
  return document.getElementById(id)?.textContent ?? '';
};

describe('the intro (native)', () => {
  it('names the dialog by its title, lists each kind with its count, and offers no Back', async () => {
    renderResolver({ intro: intro() });
    expect(nameOfDialog()).toBe('3 problemas a resolver');
    expect(stepLabel()).toBe('Problemas');
    expect(screen.getByTestId('sr-category-0').textContent).toContain('Compras');
    expect(screen.getByTestId('sr-category-0').textContent).toContain('2');
    expect(screen.getByTestId('sr-category-1').textContent).toContain('Perdas');
    await waitFor(() => expect(screen.queryByTestId('sr-back')).toBeNull());
  });

  it("calls the kind's onPick, and onStartAll for the whole run", async () => {
    const shown = intro();
    renderResolver({ intro: shown });
    click('sr-category-1');
    await waitFor(() => expect(shown.categories[1]?.onPick).toHaveBeenCalledTimes(1));
    expect(shown.categories[0]?.onPick).not.toHaveBeenCalled();
    click('sr-start-all');
    await waitFor(() => expect(shown.onStartAll).toHaveBeenCalledTimes(1));
  });

  it('makes each kind a button', () => {
    renderResolver({ intro: intro() });
    expect(screen.getByTestId('sr-category-0').getAttribute('role')).toBe('button');
  });
});

describe('a step (native)', () => {
  it('shows the position and kind, the host body, Skip and the primary, and no Back on the first', async () => {
    renderResolver();
    expect(stepLabel()).toBe('Problema 1 de 3 · Compra');
    expect(screen.getByText('O que aconteceu?')).toBeTruthy();
    expect(screen.getByTestId('sr-secondary').textContent).toBe('Depois');
    expect(screen.getByTestId('sr-primary').textContent).toBe('Salvar');
    await waitFor(() => expect(screen.queryByTestId('sr-back')).toBeNull());
  });

  it('names the dialog by the step title and puts focus on it, on open and on each advance', async () => {
    renderResolver();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('title-a')));
    expect(nameOfDialog()).toBe('Item a');
    click('sr-primary');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('title-b')));
  });

  it('gives the title a heading role and a programmatic focus stop only', async () => {
    renderResolver();
    const title = screen.getByTestId('title-a');
    expect(title.getAttribute('role')).toBe('heading');
    await waitFor(() => expect(title.getAttribute('tabindex')).toBe('-1'));
  });

  it('resolve moves on and offers Back, named for the reader', async () => {
    renderResolver();
    click('sr-primary');
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 3 · Compra'));
    const back = screen.getByTestId('sr-back');
    expect(back.getAttribute('aria-label')).toBe('Voltar ao problema anterior');
    expect(back.textContent).toContain('Voltar');
  });

  it('skip moves on; Back over a skipped step calls no inverse', async () => {
    const onBack = vi.fn();
    renderResolver({ onBack });
    click('sr-secondary');
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 3 · Compra'));
    click('sr-back');
    await waitFor(() => expect(stepLabel()).toBe('Problema 1 de 3 · Compra'));
    expect(onBack).not.toHaveBeenCalled();
  });

  it('lets a step reword or drop the secondary and add one tertiary', async () => {
    const tertiary = vi.fn();
    renderResolver({
      renderStep: (item, api) =>
        saveStep(item, api, { secondary: false, tertiary: { label: 'Era uma contagem', onClick: tertiary } }),
    });
    await waitFor(() => expect(screen.queryByTestId('sr-secondary')).toBeNull());
    click('sr-tertiary');
    await waitFor(() => expect(tertiary).toHaveBeenCalledTimes(1));
  });

  it('hides Back when the host turns it off', async () => {
    renderResolver({ canGoBack: false });
    click('sr-primary');
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 3 · Compra'));
    await waitFor(() => expect(screen.queryByTestId('sr-back')).toBeNull());
  });
});

describe('Back over a resolved step (native)', () => {
  it("awaits the host's inverse with the item and its result, busy meanwhile, then shows that step", async () => {
    const inverse = latch<undefined>();
    const onBack = vi.fn(() => inverse.promise.then(() => undefined));
    renderResolver({ onBack });
    click('sr-primary');
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 3 · Compra'));
    click('sr-back');
    await waitFor(() => expect(onBack).toHaveBeenCalledWith(P('a'), 'salvo a'));
    await waitFor(() => expect(screen.getByTestId('sr-primary').getAttribute('aria-disabled')).toBe('true'));
    expect(stepLabel()).toBe('Problema 2 de 3 · Compra');
    await act(async () => {
      inverse.open(undefined);
      await inverse.promise;
    });
    await waitFor(() => expect(stepLabel()).toBe('Problema 1 de 3 · Compra'));
  });

  it("keeps the step and shows the host's message when the inverse rejects", async () => {
    renderResolver({ onBack: () => Promise.reject(new Error('O servidor recusou')) });
    click('sr-primary');
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 3 · Compra'));
    click('sr-back');
    await waitFor(() => expect(screen.getByTestId('sr-error').textContent).toContain('O servidor recusou'));
    expect(stepLabel()).toBe('Problema 2 de 3 · Compra');
  });

  it('falls back to labels.failed for a rejection with no message', async () => {
    renderResolver({
      renderStep: (item, api) =>
        saveStep(item, api, { primary: { label: 'Salvar', onClick: () => api.resolve(Promise.reject(new Error(''))) } }),
    });
    click('sr-primary');
    await waitFor(() => expect(screen.getByTestId('sr-error').textContent).toContain('Não deu certo'));
    expect(stepLabel()).toBe('Problema 1 de 3 · Compra');
  });
});

describe('resolve with a promise (native)', () => {
  it('stays busy on the step until the write returns, then advances', async () => {
    const write = latch<string>();
    renderResolver({
      renderStep: (item, api) =>
        saveStep(item, api, { primary: { label: 'Salvar', onClick: () => api.resolve(write.promise) } }),
    });
    click('sr-primary');
    await waitFor(() => expect(screen.getByTestId('sr-primary').getAttribute('aria-disabled')).toBe('true'));
    expect(screen.getByTestId('sr-secondary').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByTestId('sr-step').querySelector('[aria-busy="true"]')).not.toBeNull();
    await act(async () => {
      write.open('salvo');
      await write.promise;
    });
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 3 · Compra'));
  });

  it('unmounting while a write is pending settles quietly and drops its focus retry', async () => {
    const write = latch<string>();
    const cancel = vi.spyOn(window, 'cancelAnimationFrame');
    const { unmount } = renderResolver({
      renderStep: (item, api) =>
        saveStep(item, api, { primary: { label: 'Salvar', onClick: () => api.resolve(write.promise) } }),
    });
    const primary = screen.getByTestId('sr-primary');
    // eslint-disable-next-line test-flakiness/no-focus-check -- HTMLElement.focus() is the DOM's own synchronous call; the press below is what is awaited.
    primary.focus();
    click('sr-primary');
    await waitFor(() => expect(primary.getAttribute('aria-disabled')).toBe('true'));
    unmount();
    expect(cancel).toHaveBeenCalled();
    await act(async () => {
      write.open('salvo');
      await write.promise;
    });
    cancel.mockRestore();
  });
});

describe('the end screen (native)', () => {
  it("shows the host's words for the summary and closes with it, once", async () => {
    const { props } = renderResolver({ queue: [P('a')] });
    click('sr-primary');
    const done = await screen.findByTestId('sr-done');
    expect(within(done).getByText('Tudo resolvido')).toBeTruthy();
    expect(stepLabel()).toBe('Pronto');
    click('sr-done-confirm');
    await waitFor(() => expect(props.onClose).toHaveBeenCalledTimes(1));
    expect(props.onClose).toHaveBeenCalledWith({ resolved: 1, skipped: 0, total: 1, alsoResolved: 0 });
  });

  it('goes back from the end screen to the last step', async () => {
    renderResolver({ queue: [P('a')] });
    click('sr-secondary');
    await screen.findByTestId('sr-done');
    click('sr-back');
    await waitFor(() => expect(stepLabel()).toBe('Problema 1 de 1 · Compra'));
  });
});

describe('closing (native)', () => {
  it('the close button and Escape call onClose with where the run stood', async () => {
    const { props } = renderResolver();
    click('sr-primary');
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 3 · Compra'));
    click('sr-close');
    await waitFor(() => expect(props.onClose).toHaveBeenLastCalledWith({ resolved: 1, skipped: 0, total: 3, alsoResolved: 0 }));
    escape();
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });

  it('ignores a press on the backdrop: a half-filled step is never lost to a stray tap', () => {
    const { props } = renderResolver();
    pressWithMouse(screen.getByTestId('sr-backdrop'));
    expect(props.onClose).not.toHaveBeenCalled();
  });

  it("names the close button with the host's word", () => {
    renderResolver();
    expect(screen.getByTestId('sr-close').getAttribute('aria-label')).toBe('Fechar');
  });

  it('restarts the run when it opens again', async () => {
    const { rerender } = renderResolver();
    click('sr-primary');
    await waitFor(() => expect(stepLabel()).toBe('Problema 2 de 3 · Compra'));
    rerender({ open: false });
    rerender({ open: true });
    await waitFor(() => expect(stepLabel()).toBe('Problema 1 de 3 · Compra'));
  });
});

/**
 * react-native-web reads the window from `documentElement.clientWidth`, which
 * jsdom leaves at 0, so the case sets it and fires the `resize` it listens for.
 */
function setWindowWidth(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

describe('on a phone (native)', () => {
  afterEach(() => {
    setWindowWidth(0);
  });

  it('draws the sheet handle under 600 px wide and none on a wide window, with the same dialog', async () => {
    setWindowWidth(390);
    renderResolver();
    expect(screen.getByTestId('sr-handle')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    cleanup();
    setWindowWidth(1280);
    renderResolver();
    await waitFor(() => expect(screen.queryByTestId('sr-handle')).toBeNull());
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe("the body's box (native)", () => {
  it('lays the body out flush under the chrome with the Dialog body sides, through the plain DialogContent', async () => {
    renderResolver();
    const body = await waitFor(() => screen.getByTestId('sr-body'));
    const content = body.firstElementChild as HTMLElement;
    const box = content.firstElementChild as HTMLElement;
    const px = (el: HTMLElement, side: string): number => Number.parseFloat(getComputedStyle(el).getPropertyValue(side) || '0');
    const net = (side: 'top' | 'left' | 'right' | 'bottom'): number =>
      px(content, `padding-${side}`) + px(box, `margin-${side}`) + px(box, `padding-${side}`);
    expect([net('top'), net('left'), net('right'), net('bottom')]).toEqual([0, 24, 24, 20]);
    expect(getComputedStyle(box).getPropertyValue('gap')).toBe('18px');
  });
});
