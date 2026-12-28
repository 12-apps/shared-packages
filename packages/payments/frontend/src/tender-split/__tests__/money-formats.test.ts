import { describe, expect, it } from 'vitest';

import { moneyFormats } from '../tender-split.base';

/**
 * The currency sign both builds draw is what is left of a formatted zero once
 * its digits are taken out: Hermes has `format` on every platform and
 * `formatToParts` on Android only. These cases pin it to what
 * `formatToParts` answers, which is what the web build used to read.
 */
const partsSign = (locale: string, currency: string): string | undefined =>
  new Intl.NumberFormat(locale, { style: 'currency', currency })
    .formatToParts(0)
    .find((part) => part.type === 'currency')?.value;

/** No-break spaces, plain ones and the marks a right-to-left locale writes around a sign. */
const EDGES = /^[\s\u200e\u200f\u061c]|[\s\u200e\u200f\u061c]$/u;

describe('the currency sign', () => {
  it.each([
    ['before the number, after a no-break space', 'pt-BR', 'BRL', 'R$'],
    ['before the number, touching it', 'en-US', 'USD', '$'],
    ['after the number, after a no-break space', 'de-DE', 'EUR', '€'],
    ['after the number, with a dot of its own', 'da-DK', 'DKK', 'kr.'],
    ['a currency with no decimals', 'ja-JP', 'JPY', '￥'],
    ['a currency with three decimals', 'en-US', 'KWD', 'KWD'],
    ['a foreign currency', 'pt-BR', 'USD', 'US$'],
    ['digits that are not ASCII', 'ar-EG', 'EGP', 'ج.م.'],
  ])('%s', (_case, locale, currency, sign) => {
    expect(moneyFormats(locale, currency).sign.replace(/[\u200e\u200f]/gu, '')).toBe(sign);
  });

  const LOCALES = ['pt-BR', 'pt-PT', 'en-US', 'en-GB', 'es-AR', 'es-ES', 'fr-FR', 'fr-CH', 'de-DE', 'de-CH', 'it-IT', 'nl-NL', 'da-DK', 'pl-PL', 'tr-TR', 'ru-RU', 'he-IL', 'ar-EG', 'fa-IR', 'hi-IN', 'th-TH', 'ja-JP', 'ko-KR', 'zh-CN'];

  it.each(LOCALES)('is the one formatToParts names, in every currency: %s', (locale) => {
    for (const currency of Intl.supportedValuesOf('currency')) {
      expect([currency, moneyFormats(locale, currency).sign]).toEqual([currency, partsSign(locale, currency)]);
    }
  });

  it('carries no space of its own', () => {
    for (const locale of LOCALES) expect(moneyFormats(locale, 'BRL').sign).not.toMatch(EDGES);
  });
});

describe('the amounts', () => {
  const plain = (text: string): string => text.replace(/\s/gu, ' ');

  it('writes the sign and the cents, zero and a negative amount included', () => {
    const money = moneyFormats('pt-BR', 'BRL');
    expect([8200, 0, 5, -4440, 123456789].map((cents) => plain(money.full(cents)))).toEqual([
      'R$ 82,00', 'R$ 0,00', 'R$ 0,05', '-R$ 44,40', 'R$ 1.234.567,89',
    ]);
  });

  it('writes a field without the sign, always with two decimals', () => {
    const money = moneyFormats('pt-BR', 'BRL');
    expect([8200, 0, 5, 123456].map(money.amount)).toEqual(['82,00', '0,00', '0,05', '1.234,56']);
    expect(moneyFormats('ja-JP', 'JPY').amount(8200)).toBe('82.00');
  });
});
