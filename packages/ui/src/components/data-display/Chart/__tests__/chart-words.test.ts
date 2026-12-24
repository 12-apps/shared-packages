import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { cutWords, faceOf, shareToFit, widthOf, type Face } from '../chart-words';

/** jsdom has no canvas: this one writes a small letter 10 wide and a capital 20, whatever the type. */
const asked: string[] = [];
const PEN = {
  font: '',
  measureText: (words: string) => {
    asked.push(words);
    return { width: [...words].reduce((sum, letter) => sum + (letter === letter.toLowerCase() ? 10 : 20), 0) };
  },
};

beforeAll(() => {
  // The chart keeps the first canvas it gets, so one is enough for the file.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(PEN as unknown as CanvasRenderingContext2D & ImageBitmapRenderingContext & WebGL2RenderingContext);
});

afterAll(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  asked.length = 0;
  document.body.replaceChildren();
});

const faceIn = (style: Partial<CSSStyleDeclaration>): Face => {
  const element = document.createElement('p');
  Object.assign(element.style, { fontSize: '10px' }, style);
  document.body.append(element);
  return faceOf(element);
};
/** The words the canvas is asked for, under a `text-transform`. */
const drawnIn = (textTransform: string, words: string): string | undefined => {
  widthOf(words, faceIn({ textTransform }));
  return asked.at(-1);
};

describe('widthOf', () => {
  it('measures the words as the page turns them', () => {
    expect(drawnIn('uppercase', 'Almoço executivo')).toBe('ALMOÇO EXECUTIVO');
    expect(drawnIn('lowercase', 'Almoço Executivo')).toBe('almoço executivo');
    expect(drawnIn('capitalize', 'almoço da casa, (guarda-chuva) R$ 10')).toBe('Almoço Da Casa, (Guarda-Chuva) R$ 10');
    // A capital that the page finds in the words stays one.
    expect(drawnIn('capitalize', 'pIX')).toBe('PIX');
  });

  it('leaves them as they are under any other value', () => {
    for (const textTransform of ['', 'none', 'full-width']) expect(drawnIn(textTransform, 'Preço médio')).toBe('Preço médio');
  });

  it('counts the space after each letter that is drawn, not of those that were given', () => {
    // One letter given, two drawn.
    expect(widthOf('ß', faceIn({ textTransform: 'uppercase', letterSpacing: '3px' }))).toBe(2 * 20 + 2 * 3);
  });

  it('adds the space between words once for each space that is drawn', () => {
    const spaced = faceIn({ wordSpacing: '7px' });
    expect(widthOf('um a um', spaced)).toBe(7 * 10 + 2 * 7);
    expect(widthOf('  um   a  um ', spaced)).toBe(7 * 10 + 2 * 7);
    // An amount of money is written with a space that does not break.
    expect(widthOf('r$\u00a010', spaced)).toBe(5 * 10 + 7);
    expect(widthOf('umaum', spaced)).toBe(5 * 10);
  });

  it('keeps the space between words when the type shrinks', () => {
    const spaced = faceIn({ wordSpacing: '7px' });
    expect(widthOf('um a um', { ...spaced, em: 0.5 })).toBe(7 * 10 + 2 * 7);
  });

  it('counts a percentage as a share of the type, as a browser draws it', () => {
    // The type is 10 px.
    expect(widthOf('um a um', faceIn({ wordSpacing: '50%' }))).toBe(7 * 10 + 2 * 5);
    expect(widthOf('um a um', faceIn({ wordSpacing: '-50%' }))).toBe(7 * 10 - 2 * 5);
    expect(widthOf('um', faceIn({ letterSpacing: '10%' }))).toBe(2 * 10 + 2 * 1);
  });

  it('shrinks a percentage with the type, and not the px beside it', () => {
    expect(widthOf('um a um', { ...faceIn({ wordSpacing: '50%' }), em: 0.5 })).toBe(7 * 10 + 2 * 2.5);
    expect(widthOf('um a um', { ...faceIn({ wordSpacing: 'calc(50% + 7px)' }), em: 0.5 })).toBe(7 * 10 + 2 * (2.5 + 7));
    expect(widthOf('um a um', { ...faceIn({ wordSpacing: 'calc(50% - 7px)' }), em: 0.5 })).toBe(7 * 10 + 2 * (2.5 - 7));
  });
});

describe('words with no room, in capitals', () => {
  const capitals = (): Face => faceIn({ textTransform: 'uppercase' });

  it('are made smaller', () => {
    expect(shareToFit('total', 100, faceIn({}), 0.5)).toBe(1);
    expect(shareToFit('total', 90, capitals(), 0.5)).toBeLessThan(1);
  });

  it('are cut at the room their capitals need, in their own letters', () => {
    const face = capitals();
    // The ellipsis is 10, and a capital 20.
    expect(cutWords('faturamento', 70, (words) => widthOf(words, face))).toBe('fat…');
  });
});
