import { describe, expect, it } from 'vitest';

import { postalCodeFill, postalCodeUndo } from '../fill';

const EMPTY = { street: '', neighborhood: '', city: '', state: '', number: '', complement: '' };

const PAULISTA = { street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' };

describe('postalCodeFill', () => {
  it('fills every empty field on a first lookup', () => {
    const { patch, filled } = postalCodeFill({ ...EMPTY }, {}, PAULISTA);

    expect(patch).toEqual(PAULISTA);
    expect(filled).toEqual(PAULISTA);
  });

  it('refuses to overwrite what the person typed, on a lookup nobody typed for', () => {
    const typed = { ...EMPTY, street: 'Rua que eu digitei', city: 'Santos' };

    const { patch } = postalCodeFill(typed, {}, PAULISTA);

    expect(patch.street).toBeUndefined();
    expect(patch.city).toBeUndefined();
    expect(patch.neighborhood).toBe('Bela Vista');
  });

  it('replaces its own previous answer, so a corrected code corrects the address', () => {
    const second = { street: 'Rua Doutor Rafael de Barros', neighborhood: 'Paraíso', city: 'São Paulo', state: 'SP' };

    const { patch } = postalCodeFill({ ...EMPTY, ...PAULISTA }, PAULISTA, second);

    expect(patch.street).toBe('Rua Doutor Rafael de Barros');
    expect(patch.neighborhood).toBe('Paraíso');
  });

  it('clears a field the new answer has no value for, when the old answer had filled it', () => {
    const { patch } = postalCodeFill({ ...EMPTY, ...PAULISTA }, PAULISTA, { ...PAULISTA, neighborhood: null });

    expect(patch.neighborhood).toBe('');
  });

  it('leaves a field the person typed alone when the answer has no value for it', () => {
    const { patch } = postalCodeFill({ ...EMPTY, neighborhood: 'Meu bairro' }, {}, { ...PAULISTA, neighborhood: null });

    expect(patch.neighborhood).toBeUndefined();
  });
});

describe('postalCodeFill with replaceTyped (a code the person typed)', () => {
  const CESARINO = { street: 'Rua José Cesarino', neighborhood: 'Mantiqueira', city: 'Belo Horizonte', state: 'MG' };

  it('replaces every field the person typed with the answer', () => {
    const typed = { ...EMPTY, street: 'aaaaaaaaaaaaaaa', neighborhood: 'Venda Nova', city: 'Belo Horizonte', state: 'MG' };

    const { patch, filled } = postalCodeFill(typed, {}, CESARINO, { replaceTyped: true });

    expect(patch).toEqual({ street: 'Rua José Cesarino', neighborhood: 'Mantiqueira' });
    expect(filled).toEqual(CESARINO);
  });

  it('keeps a typed field the answer has no value for: a city-wide code names no street', () => {
    const { patch, filled } = postalCodeFill(
      { ...EMPTY, street: 'Rua que eu digitei' },
      {},
      { ...CESARINO, street: null },
      { replaceTyped: true },
    );

    expect(patch).not.toHaveProperty('street');
    expect(filled).not.toHaveProperty('street');
  });

  it("still clears the previous answer's value where the new one has none", () => {
    const { patch } = postalCodeFill({ ...EMPTY, ...CESARINO }, CESARINO, { ...CESARINO, street: null }, { replaceTyped: true });

    expect(patch.street).toBe('');
  });

  it('never writes the number or the complement', () => {
    const form = { ...EMPTY, number: '40', complement: 'apto 2' };
    const { patch } = postalCodeFill(form, {}, CESARINO, { replaceTyped: true });

    expect(patch).not.toHaveProperty('number');
    expect(patch).not.toHaveProperty('complement');
  });
});

describe('postalCodeUndo', () => {
  it('takes back exactly what the last lookup filled', () => {
    const filled = { street: 'Avenida Paulista', city: 'São Paulo' };

    const form = { ...EMPTY, ...filled, number: '1000' };
    const { patch, filled: after } = postalCodeUndo(form, filled);

    expect(patch).toEqual({ street: '', city: '' });
    expect(patch).not.toHaveProperty('number');
    expect(after).toEqual({});
  });

  it('leaves a field the person has since corrected', () => {
    expect(postalCodeUndo({ ...EMPTY, street: 'Av. Paulista (corrigido)' }, { street: 'Avenida Paulista' }).patch).toEqual({});
  });
});
