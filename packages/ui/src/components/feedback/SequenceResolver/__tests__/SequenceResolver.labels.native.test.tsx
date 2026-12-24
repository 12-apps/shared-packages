/**
 * Long pt-BR words on the native resolver's buttons, on a 320 px phone: each
 * label wraps inside its button, as the web's do, and is never cut with an
 * ellipsis.
 */
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { SequenceOverview } from '../SequenceResolver.types.native';
import { click, LABELS, P, renderResolver, saveStep } from './sequence-native.fixture';

const LONG = {
  startAll: 'Resolver todos os problemas em sequência agora',
  primary: 'Registrar a compra e levar tudo para o estoque da loja',
  secondary: 'Deixar este problema para resolver mais tarde',
  tertiary: 'Não foi perda: foi contagem de estoque',
  confirm: 'Concluir e voltar para a lista de avisos da loja',
  pick: 'Resolver os problemas deste tipo agora',
  continue: 'Continuar em sequência de onde parei antes',
};

/** react-native-web reads the window from `documentElement.clientWidth`, which jsdom leaves at 0. */
function setWindowWidth(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

beforeEach(() => {
  setWindowWidth(320);
});

afterEach(() => {
  cleanup();
  setWindowWidth(0);
});

const overview: SequenceOverview = {
  label: (total) => `Ver todos (${total})`,
  title: '2 problemas a resolver',
  categories: [{ label: 'Compra · 2', count: 2, keys: ['a', 'b'] }],
  pickLabel: LONG.pick,
  continueLabel: LONG.continue,
};

const longStep = { renderStep: (item: ReturnType<typeof P>, api: Parameters<typeof saveStep>[1]) =>
  saveStep(item, api, {
    primary: { label: LONG.primary, onClick: () => api.resolve('ok') },
    secondary: { label: LONG.secondary, onClick: () => undefined },
    tertiary: { label: LONG.tertiary, onClick: () => undefined },
  }) };

/** Each screen with a button, and the long label it shows there. */
const SCREENS = [
  ['the intro', 'start-all', [LONG.startAll], () => renderResolver({
    intro: { title: '2 problemas', categories: [], startAllLabel: LONG.startAll, onStartAll: () => undefined },
  })],
  ['a step', 'secondary, primary and tertiary', [LONG.secondary, LONG.primary, LONG.tertiary], () => renderResolver(longStep)],
  ['the end screen', 'done-confirm', [LONG.confirm], () => {
    renderResolver({ queue: [P('a')], done: { title: 'Tudo resolvido', confirmLabel: LONG.confirm } });
    click('sr-primary');
  }],
  ['the overview', 'pick and continue', [LONG.pick, LONG.continue], () => {
    renderResolver({ queue: [P('a'), P('b')], overview });
    click('sr-see-all');
  }],
] as const;

describe('long button labels on a 320 px phone (native)', () => {
  it.each(SCREENS)('wraps on %s (%s), with no ellipsis', async (_screen, _buttons, labels, show) => {
    show();
    for (const label of labels) {
      const node = await waitFor(() => screen.getByText(label));
      expect([label, getComputedStyle(node).whiteSpace]).not.toEqual([label, 'nowrap']);
      expect([label, getComputedStyle(node).textOverflow]).not.toEqual([label, 'ellipsis']);
    }
  });
});

/** Every word of the label, each whole: the native header never cuts it to "Problema 2…". */
const words = (text: string): string[] => text.split(/\s+/).filter(Boolean);

describe('the step label on a phone, with "Ver todos" (native)', () => {
  it.each([390, 320])('keeps every word of the label at %ipx, on its own line under the bar', async (width) => {
    setWindowWidth(width);
    renderResolver({
      queue: [P('a', 'Para repor na exposição do salão'), P('b'), P('c')],
      labels: { ...LABELS, step: (position, total, item) => `Problema ${position} de ${total} · ${item.kindLabel}` },
      overview,
    });
    const label = await waitFor(() => screen.getByTestId('sr-step-label'));
    expect(words(label.textContent ?? '')).toEqual(words('Problema 1 de 3 · Para repor na exposição do salão'));
    expect(getComputedStyle(label).whiteSpace).not.toBe('nowrap');
    expect(getComputedStyle(label).textOverflow).not.toBe('ellipsis');
    const row = screen.getByTestId('sr-see-all').parentElement;
    expect(row?.contains(label)).toBe(false);
    const bar = screen.getByTestId('sr-progress');
    expect(bar.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
