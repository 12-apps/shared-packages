import { describe, expect, it } from 'vitest';

import type { GetJson, PostalCodeProvider } from '../../../core/types';
import { brasilApiProvider, viaCepProvider } from '../providers';

/**
 * The street a lookup answers. A provider sometimes writes the stretch the
 * code covers after the street's name ("Avenida Paulista - de 612 a 1510 -
 * lado par", FUT-6098); the answer names the street alone. Every body here is
 * stubbed: the live services give that form only now and then.
 */

const answering =
  (body: unknown): GetJson =>
  () =>
    Promise.resolve({ kind: 'json', body });

const PROVIDERS: { name: string; provider: PostalCodeProvider; bodyOf: (street: unknown) => unknown }[] = [
  {
    name: 'BrasilAPI',
    provider: brasilApiProvider,
    bodyOf: (street) => ({ cep: '01310100', state: 'SP', city: 'São Paulo', neighborhood: 'Bela Vista', street }),
  },
  {
    name: 'ViaCEP',
    provider: viaCepProvider,
    bodyOf: (street) => ({ cep: '01310-100', uf: 'SP', localidade: 'São Paulo', bairro: 'Bela Vista', logradouro: street }),
  },
];

const RANGES = [
  'de 612 a 1510 - lado par',
  'de 1 a 99',
  'de 1002/1003 a 2000/2001',
  'de 2134 ao fim - lado par',
  'de 501 ao fim',
  'de 1002/1003 ao fim',
  'até 610 - lado par',
  'até 611 - lado ímpar',
  'até 500',
  'até 610/611',
  'lado par',
  'lado ímpar',
  'ate 611 - lado impar',
  'DE 612 A 1510 - LADO PAR',
  'ATÉ 611 - LADO ÍMPAR',
  'até 611 - lado ímpar'.normalize('NFD'),
  'de 1 a 99 (lado par)',
  'do km 97,802 ao km 102,248',
  'do km 97,802 ao km 102,248 - lado par',
  'do km 97,802 ao km 102,248 (lado par)',
  'de km 8 a km 9',
  'do km 8,000 ao 9,999',
  'do km 47,001 ao fim',
  'do km 47,001 ao fim - lado ímpar',
  'até km 13,998',
  'até km 13,998 - lado par',
  'até o km 13,998 (lado ímpar)',
  'DO KM 8,000 AO KM 9,999 - LADO PAR',
];

/** Streets a source of BrasilAPI gave live, and the name of each. */
const LIVE_STREETS: [street: string, name: string][] = [
  ['Rodovia Anhangüera - do km 97,802 ao km 102,248 - lado par', 'Rodovia Anhangüera'],
  ['Rodovia Raposo Tavares - até km 13,998 - lado par', 'Rodovia Raposo Tavares'],
  ['Rodovia BR-101 - do km 47,001 ao fim - lado ímpar', 'Rodovia BR-101'],
  ['Praça da Sé - lado ímpar', 'Praça da Sé'],
  ['Praça da Sé - lado par', 'Praça da Sé'],
  ['Rodovia Lix da Cunha - do km 8,000 ao km 9,999', 'Rodovia Lix da Cunha'],
  [
    'Rodovia BR-277 Curitiba-Ponta Grossa - de 4097/4098 a 7931/7932 (trechos posteriores pertencem a(o) Campo Largo)',
    'Rodovia BR-277 Curitiba-Ponta Grossa',
  ],
];

/** Ranges in a row: each one is cut, with its side. */
const REPEATED_RANGES = [
  'de 1 a 9 - de 20 a 30',
  'de 1 a 9 - de 20 a 30 - lado par',
  'de 1 a 9 - lado par - de 20 a 30 - lado ímpar',
  'até 9 - do km 1 ao km 2 - de 20 ao fim (lado par)',
  'lado par - de 1 a 9',
];

/** A side after numbers in a form the cut does not know: half a stretch says less than the whole of it. */
const UNKNOWN_STRETCHES = [
  'Avenida Um - entre 500 e 600 - lado par',
  'Avenida Um - 500 a 600 - lado ímpar',
  'Avenida Um - a partir de 500 - lado par',
  'Rodovia Um, do km 5 ao km 9 - lado par',
  'Rodovia Um km 5 - lado par',
  'Avenida Um, 500 a 600 - lado par',
  'Avenida Um 500 a 600 - lado par',
  'Avenida Um (de 5 a 9) - lado par',
  'Avenida Um, de nº 5 a 9 - lado par',
  'Rodovia BR-101, km5 a km9 - lado par',
  'Avenida Um - 500 a 600 - Centro - lado par',
  // Stretches told without a digit, set off from the name.
  'Avenida Um - de s/n a s/n - lado par',
  'Avenida Um, s/n - lado par',
  'Avenida Um (s/n) - lado par',
  'Avenida Um s/n - lado par',
  'Avenida Um - do início ao fim - lado par',
  'Avenida Um, do início ao fim - lado par',
  'Avenida Um (do início ao fim) - lado par',
  'Avenida Um - até o fim - lado par',
  'Rodovia Um - km zero - lado par',
  'Avenida Um - de quinhentos a seiscentos - lado par',
  'Avenida Um [do início ao fim] - lado par',
  'Avenida Um: do início ao fim - lado par',
  'Avenida Um \u2013 do início ao fim - lado par',
  'Avenida Um- do início ao fim - lado par',
  "Avenida Um' do início ao fim - lado par",
  'Avenida Um\u2019 do início ao fim - lado par',
  "Avenida Um'do início ao fim - lado par",
  'Avenida Um\ndo início ao fim - lado par',
  'Avenida Um\tdo início ao fim - lado par',
  'Avenida Um\u00A0do início ao fim - lado par',
  'Avenida Um  do início ao fim - lado par',
  'Avenida Um. Do início ao fim - lado par',
  'Avenida Um.do início ao fim - lado par',
  'Avenida Um-do início ao fim - lado par',
  'Avenida Um-de quinhentos a seiscentos - lado par',
  // Signs that Unicode counts as letters or marks.
  'Avenida Um\u02BC do início ao fim - lado par',
  'Avenida Um\u02BCdo início ao fim - lado par',
  'Avenida Um \u02BC do início ao fim - lado par',
  'Avenida Um º do início ao fim - lado par',
  'Avenida Um ª do início ao fim - lado par',
  'Avenida Um\u3164do início ao fim - lado par',
  'Avenida Um \u3164 do início ao fim - lado par',
  'Avenida Um\u0315 do início ao fim - lado par',
  'Avenida Um \u0301 do início ao fim - lado par',
  'Rua Nª Senhora - lado par',
  // Numbers that are not ASCII digits.
  'Avenida Um - de \uFF15 a \uFF19 - lado par',
  'Avenida Um \uFF15 a \uFF19 - lado par',
  'Avenida Um \u2167 - lado par',
  // Sides in a row, and a side of unread numbers before a range.
  'Avenida Um - lado par - lado ímpar',
  'Avenida Um - lado par - lado ímpar - de 1 a 9',
  'Avenida Um, 500 a 600 - lado par - de 700 a 800 - lado ímpar',
  // A part of the name's own reads the same as a stretch in words.
  'Rua Um - Setor Sul - lado ímpar',
  // A sign of the name's own reads the same as one that sets a stretch off.
  "Rua dos Reis' - lado par",
  'Av. Dr. Arnaldo - lado par',
  "Rua Olho d'Água - lado par",
  'Rua Olho d\u2019Água - lado par',
  'Rua Mogi-Mirim - lado ímpar',
  // A number that is the name's own reads the same as one of a stretch.
  'Rua 25 de Janeiro - lado par',
  'Rodovia BR-101 - lado par',
];

/** Streets that start with a range or a side: there is no name to answer. */
const NAMELESS = [
  'de 1 a 9 - de 20 a 30',
  'de 1 a 9 - de 20 a 30 - lado par',
  'até 5 - até 9',
  'lado par - lado ímpar',
  'lado par - de 1 a 9',
  'do km 1 ao km 2 - lado par - de 3 ao fim',
  'de 1 a 9 - Centro - de 20 a 30',
  '- de 1 a 9 - de 20 a 30',
];

/** Streets with digits in any shape, none of them a range the cut reads. */
const NUMBERED_PREFIXES = [
  'Rua 5',
  'Rua 25 de Janeiro',
  'Rua C-137',
  'Rodovia BR-101',
  'Rodovia Um km5',
  'Rodovia Um, km 139/140',
  'Avenida Um, nº 5',
  'Avenida Um 5-9',
  'Avenida Um (5 a 9)',
  'Avenida Um [de 5 a 9]',
  'Avenida Um: 1.500 e 1.600',
  'Avenida Um - 5º ao 9º',
  'Avenida Um - 5 - Centro',
  'Avenida Um - Jardim (Fase 2)',
];

const WHOLE_NAMES = [
  'Rua 5 - Setor Sul',
  'Rua Vinte e Cinco de Março',
  'Avenida Paulista',
  'Rua 25 de Janeiro',
  'Quadra 5 - Lote 10',
  'Rua C-137',
  'Rua 10 - de Maio',
  'Travessa do Lado Par',
  'Avenida Um - até o Rio',
  'Rua Nova - de 1822 a Independência',
  'Avenida Central - lado par da praça',
  'Rua Sete - até 500 - Setor Sul',
  'Rodovia Dom Pedro I, km 139/140',
  'Rodovia BR-101 - km 47',
  'Avenida Paulista, 1728',
  'Avenida das Américas, 5150 Loja 1',
  'Avenida Um - Vila Nova (Jardim Sul)',
];

describe.each(PROVIDERS)('the street of a $name lookup', ({ provider, bodyOf }) => {
  const streetOf = async (street: unknown) => {
    const outcome = await provider.lookup('01310100', answering(bodyOf(street)));
    return outcome.status === 'found' ? outcome.address.street : outcome;
  };

  it('keeps every other field of the ranged answer', async () => {
    const body = bodyOf('Avenida Paulista - de 612 a 1510 - lado par');

    expect(await provider.lookup('01310100', answering(body))).toEqual({
      status: 'found',
      address: { postalCode: '01310100', street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'São Paulo', state: 'SP' },
    });
  });

  it.each(RANGES)('cuts "%s" after the name', async (range) => {
    expect(await streetOf(`Avenida Paulista - ${range}`)).toBe('Avenida Paulista');
  });

  it.each(REPEATED_RANGES)('cuts every range of "%s"', async (ranges) => {
    expect(await streetOf(`Avenida Um - ${ranges}`)).toBe('Avenida Um');
  });

  it('cuts only the range from a name that has a dash and a number of its own', async () => {
    expect(await streetOf('Rua 5 - Setor Sul - de 1 a 99 - lado ímpar')).toBe('Rua 5 - Setor Sul');
  });

  it.each(LIVE_STREETS)('answers "%s" as "%s"', async (street, name) => {
    expect(await streetOf(street)).toBe(name);
  });

  it('cuts a side alone after a name of letters and single spaces', async () => {
    expect(await streetOf('Avenida Um - lado par')).toBe('Avenida Um');
    expect(await streetOf('Praça da Sé - lado ímpar'.normalize('NFD'))).toBe('Praça da Sé'.normalize('NFD'));
  });

  it.each(NUMBERED_PREFIXES)('answers "%s" bare after a range it reads, and as it came after a side alone', async (prefix) => {
    for (const side of ['', ' - lado par', ' - lado ímpar', ' - LADO IMPAR']) {
      expect(await streetOf(`${prefix}${side}`)).toBe(`${prefix}${side}`);
      for (const range of ['de 1 a 99', 'até 610/611', 'do km 47,001 ao fim']) {
        expect(await streetOf(`${prefix} - ${range}${side}`)).toBe(prefix);
      }
    }
  });

  it.each(UNKNOWN_STRETCHES)('leaves "%s" whole, never without its side alone', async (street) => {
    expect(await streetOf(street)).toBe(street);
  });

  it.each(NAMELESS)('answers "%s", a stretch with no name, as it came', async (street) => {
    expect(await streetOf(street)).toBe(street);
  });

  it.each(WHOLE_NAMES)('keeps "%s" whole', async (street) => {
    expect(await streetOf(street)).toBe(street);
  });

  it('never turns a street into empty text, and no street stays null', async () => {
    expect(await streetOf('- lado par')).toBe('- lado par');
    expect(await streetOf('de 1 a 99')).toBe('de 1 a 99');
    expect(await streetOf('')).toBeNull();
    expect(await streetOf(undefined)).toBeNull();
  });
});
