import { Share } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import * as utils from './index.native';

interface Row {
  name: string;
  price: number | null;
  active?: boolean;
}

const columns: utils.ExportColumn<Row>[] = [
  { header: 'Nome', value: (row) => row.name },
  { header: 'Preço', value: (row) => row.price },
  { header: 'Ativo', value: (row) => row.active },
];

const shareSpy = () => vi.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });

describe('@12-apps/ui/utils (native)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports what a phone can use, and none of the browser-only helpers', () => {
    expect(Object.keys(utils).sort()).toEqual(
      ['REVEAL_GAP', 'REVEAL_SETTLE_MS', 'exportRows', 'revealDelta', 'withDefaults'].sort(),
    );
  });

  describe('exportRows', () => {
    it('shares the CSV the web downloads, titled with its file name', () => {
      const share = shareSpy();
      utils.exportRows('csv', [{ name: 'Pão, francês', price: 1.5, active: true }, { name: 'Café "forte"', price: null }], columns, 'produtos');

      expect(share).toHaveBeenCalledTimes(1);
      const [content, options] = share.mock.calls[0] ?? [];
      expect(content).toEqual({
        title: 'produtos.csv',
        message: 'Nome,Preço,Ativo\n"Pão, francês",1.5,true\n"Café ""forte""",,',
      });
      expect(options).toEqual({ subject: 'produtos.csv', dialogTitle: 'produtos.csv' });
    });

    it('shares JSON records keyed by header, with null for an empty cell', () => {
      const share = shareSpy();
      utils.exportRows('json', [{ name: 'Linha\nnova', price: 2 }], columns, 'produtos');

      const [content] = share.mock.calls[0] ?? [];
      expect(content).toMatchObject({ title: 'produtos.json' });
      expect(JSON.parse((content as { message: string }).message)).toEqual([
        { Nome: 'Linha\nnova', Preço: 2, Ativo: null },
      ]);
    });

    it('shares the header alone for no rows, and an empty list as JSON', () => {
      const share = shareSpy();
      utils.exportRows('csv', [], columns, 'vazio');
      utils.exportRows('json', [], columns, 'vazio');

      expect(share.mock.calls.map(([content]) => content)).toEqual([
        { title: 'vazio.csv', message: 'Nome,Preço,Ativo\n' },
        { title: 'vazio.json', message: '[]' },
      ]);
    });

    it('returns at once, and leaves a refused share sheet to the host', async () => {
      const refused = Promise.reject(new Error('no share target'));
      const caught = vi.spyOn(refused, 'catch');
      const chained = vi.spyOn(refused, 'then');
      // A plain stub, not a vi mock: a mock's result tracking attaches its own
      // handler to a returned promise, which would hide a missing one.
      const original = Share.share;
      let calls = 0;
      Share.share = () => {
        calls += 1;
        return refused;
      };
      try {
        expect(utils.exportRows('csv', [{ name: 'a', price: 1 }], columns, 'x')).toBeUndefined();
      } finally {
        Share.share = original;
      }

      expect(calls).toBe(1);
      // Not swallowed: nothing in exportRows handles the rejection, so it
      // reaches the host's unhandled-rejection handler. The test takes it here.
      expect(caught).not.toHaveBeenCalled();
      expect(chained).not.toHaveBeenCalled();
      await expect(refused).rejects.toThrow('no share target');
    });
  });

  it('withDefaults fills only what the caller left undefined', () => {
    expect(utils.withDefaults({ a: undefined as number | undefined, b: 0, c: null as string | null }, { a: 1, b: 2, c: 'x' })).toEqual({
      a: 1,
      b: 0,
      c: null,
    });
  });

  it('revealDelta answers the three outcomes with the web gap', () => {
    const view = { top: 0, bottom: 600 };
    expect(utils.REVEAL_GAP).toBe(12);
    expect(utils.REVEAL_SETTLE_MS).toBe(2000);
    expect(utils.revealDelta({ top: 100, bottom: 200 }, view)).toBe(0);
    expect(utils.revealDelta({ top: 550, bottom: 700 }, view)).toBe(700 - (600 - 12));
    expect(utils.revealDelta({ top: 550, bottom: 1500 }, view, 8)).toBe(550 - 8);
  });
});
