/** The path string each target spells. Where each one lands is compared with react-router in `navigate-object.test.tsx`. */
import { describe, expect, it } from 'vitest';

import type { NavigateTarget } from './Link.base';
import { targetToPath } from './navigate-target';

const SPELLED: readonly (readonly [NavigateTarget, string])[] = [
  [{ pathname: '/loja/a', search: 'a=1', hash: 'topo' }, '/loja/a?a=1#topo'],
  [{ pathname: '/loja/a', search: '?a=1', hash: '#topo' }, '/loja/a?a=1#topo'],
  [{ pathname: '/loja/a' }, '/loja/a'],
  [{ pathname: 'itens' }, 'itens'],
  [{ pathname: '..', search: 'a=1' }, '..?a=1'],
  [{ pathname: '' }, '.?'],
  [{ pathname: '.' }, '.?'],
  [{ pathname: '', search: '?', hash: '#' }, '.?'],
  [{ pathname: '', search: 'a=1' }, '.?a=1'],
  [{ pathname: '/loja/a', search: '', hash: '' }, '/loja/a'],
  [{ pathname: '/loja/a', search: '?', hash: '#' }, '/loja/a'],
  [{ search: 'a=1' }, '?a=1'],
  [{ search: 'a=1&volta=/x?y' }, '?a=1&volta=/x?y'],
  [{ hash: 'topo' }, '#topo'],
  [{ search: '', hash: 'topo' }, '#topo'],
  [{ search: '' }, '?'],
  [{ search: '?' }, '?'],
  [{ hash: '' }, '?'],
  [{ hash: '#' }, '?'],
  [{ pathname: undefined, search: undefined, hash: undefined }, '?'],
  [{}, '?'],
];

describe('targetToPath', () => {
  it.each(SPELLED)('spells %j as %s', (target, path) => {
    expect(targetToPath(target)).toBe(path);
  });

  it.each([
    [{ pathname: '/loja/a?b=1' }, /"\?" cannot be in a target's pathname; give it in the search field/],
    [{ pathname: '/loja/a#topo' }, /"#" cannot be in a target's pathname; give it in the hash field/],
    [{ search: 'a=1#topo' }, /"#" cannot be in a target's search; give it in the hash field/],
  ])('refuses %j, which would name another address', (target, message) => {
    expect(() => targetToPath(target)).toThrow(message);
  });
});
