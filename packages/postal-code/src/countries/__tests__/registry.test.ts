import { describe, expect, it, vi } from 'vitest';

import type { GetJson, JsonAnswer } from '../../core/types';
import { brasilApiProvider, toUf, viaCepProvider } from '../br/providers';
import { isPostalCountryCode, POSTAL_COUNTRIES, postalCountry } from '../index';

const answering = (answer: JsonAnswer) => vi.fn<GetJson>(() => Promise.resolve(answer));

describe('country registry', () => {
  it('holds Brazil, with its rules and its providers in fallback order', () => {
    const brazil = postalCountry('BR');

    expect(Object.keys(POSTAL_COUNTRIES)).toEqual(['BR']);
    expect(brazil.code).toBe('BR');
    expect(brazil.normalize('01310-100')).toBe('01310100');
    expect(brazil.isValid('01310-100')).toBe(true);
    expect(brazil.isValid('01310100')).toBe(true);
    expect(brazil.isValid('0131010')).toBe(false);
    expect(brazil.mask('01310100')).toBe('01310-100');
    expect(brazil.fields).toEqual(['street', 'neighborhood', 'city', 'state']);
    expect(brazil.providers.map((provider) => provider.name)).toEqual(['brasilapi', 'viacep']);
  });

  it('tells a known country code from an unknown one', () => {
    expect(isPostalCountryCode('BR')).toBe(true);
    expect(isPostalCountryCode('US')).toBe(false);
    expect(isPostalCountryCode('toString')).toBe(false);
    expect(() => postalCountry('US')).toThrow(/no registry entry for country "US"/);
  });
});

describe('BrasilAPI provider', () => {
  it('asks the v2 endpoint with the bare code and maps the body', async () => {
    const http = answering({
      kind: 'json',
      body: { cep: '01310100', state: 'sp', city: 'Sao Paulo', neighborhood: ' Bela Vista ', street: 'Avenida Paulista' },
    });

    expect(await brasilApiProvider.lookup('01310100', http)).toEqual({
      status: 'found',
      address: { postalCode: '01310100', street: 'Avenida Paulista', neighborhood: 'Bela Vista', city: 'Sao Paulo', state: 'SP' },
    });
    expect(http).toHaveBeenCalledWith('https://brasilapi.com.br/api/cep/v2/01310100');
  });

  it('keeps a range placeholder with no street as found', async () => {
    const http = answering({ kind: 'json', body: { cep: '78890000', state: 'MT', city: 'Sorriso', neighborhood: '', street: '' } });

    expect(await brasilApiProvider.lookup('78890000', http)).toEqual({
      status: 'found',
      address: { postalCode: '78890000', street: null, neighborhood: null, city: 'Sorriso', state: 'MT' },
    });
  });

  it('calls a 404 or a body with no code notFound, and passes a failure through', async () => {
    expect(await brasilApiProvider.lookup('99999999', answering({ kind: 'notFound' }))).toEqual({ status: 'notFound' });
    expect(await brasilApiProvider.lookup('99999999', answering({ kind: 'json', body: { city: 'X' } }))).toEqual({ status: 'notFound' });
    expect(await brasilApiProvider.lookup('99999999', answering({ kind: 'json', body: null }))).toEqual({ status: 'notFound' });
    expect(await brasilApiProvider.lookup('99999999', answering({ kind: 'failed', reason: 'limited' }))).toEqual({
      status: 'failed',
      reason: 'limited',
    });
  });
});

describe('ViaCEP provider', () => {
  it('asks the json endpoint with the bare code and maps the body', async () => {
    const http = answering({
      kind: 'json',
      body: { cep: '13010-000', logradouro: 'Rua A', bairro: 'Centro', localidade: 'Campinas', uf: 'SP' },
    });

    expect(await viaCepProvider.lookup('13010000', http)).toEqual({
      status: 'found',
      address: { postalCode: '13010000', street: 'Rua A', neighborhood: 'Centro', city: 'Campinas', state: 'SP' },
    });
    expect(http).toHaveBeenCalledWith('https://viacep.com.br/ws/13010000/json/');
  });

  it('calls a 200 with erro (string or boolean), a 404 or a body with no code notFound', async () => {
    for (const body of [{ erro: true }, { erro: 'true' }, {}]) {
      expect(await viaCepProvider.lookup('99999999', answering({ kind: 'json', body }))).toEqual({ status: 'notFound' });
    }
    expect(await viaCepProvider.lookup('99999999', answering({ kind: 'notFound' }))).toEqual({ status: 'notFound' });
  });

  it('passes a failure through with its reason', async () => {
    expect(await viaCepProvider.lookup('99999999', answering({ kind: 'failed', reason: 'timeout' }))).toEqual({
      status: 'failed',
      reason: 'timeout',
    });
  });
});

describe('toUf', () => {
  it('keeps one of the 27 federative units, uppercased, and drops anything else', () => {
    expect(toUf('sp')).toBe('SP');
    expect(toUf(' RJ ')).toBe('RJ');
    expect(toUf('ZZ')).toBeNull();
    expect(toUf('')).toBeNull();
    expect(toUf(undefined)).toBeNull();
  });
});
