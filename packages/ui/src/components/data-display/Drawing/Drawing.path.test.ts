import { describe, expect, it } from 'vitest';

import { readablePath, readablePoints } from './Drawing.path';

describe('readablePath', () => {
  it.each([
    'M10 10 L20 20 Z',
    'm1,2l3,4h5v6H7V8z',
    'M0 0C1 2 3 4 5 6S7 8 9 10Q1 2 3 4T5 6',
    'M0 0A5 5 0 0 1 10 10a5,5,0,1,0,1,1',
    'M0 0a1 1 0 011 1',
    'M.5.5L-1-2+3+4',
    'M1. 2.e1L1e-2 3E+4',
    'M 0 0 10 10 20 20',
    'M0 0z m5 5 z',
    ' \n\tM0,0\r\nL1,1 \n',
    'M0 0,L1 1,',
    '',
  ])('leaves %j as written', (d) => {
    expect(readablePath(d)).toBe(d);
  });

  it('closes up a space before a comma, which the device refuses after an arc flag', () => {
    expect(readablePath('M0 0A5 5 0 0 , 1 , 10 10')).toBe('M0 0A5 5 0 0, 1, 10 10');
  });

  it.each([
    ['words', 'garbage', ''],
    ['no first move', 'L1 1', ''],
    ['a number first', '10 10', ''],
    ['a move with no point', 'M', ''],
    ['half a point', 'M0 0 L1', 'M0 0 '],
    ['an unknown command', 'M0 0 L1 1 X 2', 'M0 0 L1 1 '],
    ['a lone sign', 'M0 0 L1 -', 'M0 0 '],
    ['a lone dot', 'M0 0 L. 1', 'M0 0 '],
    ['an exponent with no digits', 'M0 0 L1 1e+', 'M0 0 L1 1'],
    ['a number too large', 'M0 0 L1e39 1', 'M0 0 '],
    ['numbers after a close', 'M0 0z 1 1', 'M0 0z '],
    ['two commas', 'M0,,0', ''],
    ['a flag that is not 0 or 1', 'M0 0A5 5 0 2 1 9 9', 'M0 0'],
    ['a unit', 'M0 0 L10px 10px', 'M0 0 '],
    ['an undefined value', 'M0 0 Lundefined 1', 'M0 0 '],
  ])('cuts %s where the device would throw', (_case, d, expected) => {
    expect(readablePath(d).trimEnd()).toBe(expected.trimEnd());
  });
});

describe('readablePoints', () => {
  it.each([
    ['0,0 10,0 5,8', '0 0 10 0 5 8'],
    ['10-20-30-40', '10 -20 -30 -40'],
    [' 1 2 3 ', '1 2'],
    ['0 0 a b 1 1', '0 0'],
    ['nothing', ''],
  ])('reads %j as %j', (points, expected) => {
    expect(readablePoints(points)).toBe(expected);
  });
});
