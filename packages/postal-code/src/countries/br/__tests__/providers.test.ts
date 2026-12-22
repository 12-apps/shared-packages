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

  it('cuts only the range from a name that has a dash and a number of its own', async () => {
    expect(await streetOf('Rua 5 - Setor Sul - de 1 a 99 - lado ímpar')).toBe('Rua 5 - Setor Sul');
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
