import { describe, expect, it } from 'vitest';

import { canGiveWay, heldPieces, wholePieces } from './Label.pieces';

const NO_BREAK = '\u00a0';

describe('Label: the pieces that stay whole', () => {
  it.each<[string, string, string[]]>([
    ['a space', 'Rua e número', ['Rua', 'e', 'número']],
    ['a line break and a tab', 'Rua\ne\tnúmero', ['Rua', 'e', 'número']],
    ['a zero-width space', 'conta\u200bcorrente', ['conta', 'corrente']],
    ['a hyphen between letters', 'Auto-atendimento da loja', ['Auto-', 'atendimento', 'da', 'loja']],
    ['each hyphen of a phrase', 'Segunda-feira e terça-feira', ['Segunda-', 'feira', 'e', 'terça-', 'feira']],
    ['a hyphen before a digit, as Chromium does', 'CNPJ 12.345.678/0001-90', ['CNPJ', '12.345.678/0001-', '90']],
    ['an en dash', 'Segunda\u2013sexta 9h\u201318h', ['Segunda\u2013', 'sexta', '9h\u2013', '18h']],
    ['both sides of an em dash', 'Entrega\u2014retirada', ['Entrega', '\u2014', 'retirada']],
    ['a Japanese character', '日本の住所', ['日', '本', 'の', '住', '所']],
    ['a Korean syllable', '한국어', ['한', '국', '어']],
    ['a rare character of two units', '𠮷野', ['𠮷', '野']],
    ['the change between Japanese and Latin letters or digits', '姓nome番号1', ['姓', 'nome', '番', '号', '1']],
  ])('ends a piece at %s', (_case, text, pieces) => {
    expect(wholePieces(text)).toEqual(pieces);
  });

  it.each<[string, string]>([
    ['a no-break space', `R$${NO_BREAK}1.234,56`],
    ['a narrow no-break space', '10\u202fkg'],
    ['a figure space', '10\u2007kg'],
    ['a zero-width no-break space', 'a\ufeffb'],
    ['a no-break hyphen', 'e\u2011mail'],
    ['a slash between letters', 'Entrega/retirada/consumo'],
    ['a slash before a digit', '1/2'],
    ['a minus and its number', '-1.234,56'],
    ['a minus after the sign of a currency', 'R$-5,00'],
    ['a minus in brackets', '(-5)'],
    ['a minus after another sign', '+-5'],
    ['a slash or a hyphen at the end', 'a/-'],
    ['the signs of an e-mail', 'ana.lima@loja.com'],
    ['Japanese punctuation with its character', '\u300c本\u300d\u3002'],
  ])('keeps together %s', (_case, text) => {
    expect(wholePieces(text)).toEqual([text]);
  });

  it('holds each piece once, and the first 18 letters of a longer one', () => {
    expect(heldPieces('de casa de praia')).toEqual(['de', 'casa', 'praia']);
    expect(heldPieces(`${'a'.repeat(18)} ${'b'.repeat(19)}`)).toEqual(['a'.repeat(18), 'b'.repeat(18)]);
  });

  it.each<[string, boolean]>([
    ['', false],
    ['CEP', false],
    ['a'.repeat(18), false],
    ['a'.repeat(19), true],
    [`R$${NO_BREAK}9`, false],
    ['Rua e número', true],
    ['e-mail', true],
  ])('says whether %j can be drawn narrower', (text, narrower) => {
    expect(canGiveWay(text)).toBe(narrower);
  });
});
