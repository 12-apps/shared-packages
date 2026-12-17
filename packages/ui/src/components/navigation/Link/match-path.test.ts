/**
 * `matchPath` against react-router's own.
 *
 * The cases are the patterns a waiter's floor reads today with react-router's
 * `matchPath` (its mesa layers, exact, and its floor, with `end: false`), and
 * the edges of the semantics: trailing slashes, encoded params, case, optional
 * params and the splat. Each case is asserted twice: against the expected
 * answer, and equal to react-router-dom's answer for the same input
 * (react-router is a devDependency only: ui never imports it at runtime).
 */
import { matchPath as routerMatchPath } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { matchPath, type PathPattern } from './match-path';

/** react-router's answer, cut to the two fields the port returns. */
function routerAnswer(pattern: PathPattern | string, pathname: string) {
  const found = routerMatchPath(pattern, pathname);
  return found === null ? null : { params: { ...found.params }, pathname: found.pathname };
}

function expectBoth(pattern: PathPattern | string, pathname: string, expected: ReturnType<typeof matchPath>): void {
  const ours = matchPath(pattern, pathname);
  expect(ours).toEqual(expected);
  expect(ours === null ? null : { params: { ...ours.params }, pathname: ours.pathname }).toEqual(routerAnswer(pattern, pathname));
}

describe('matchPath on the waiter floor patterns', () => {
  it.each([
    ['/:tenantSlug/tables/operacao/mesa/:tableId', '/loja-a/tables/operacao/mesa/t8', { tenantSlug: 'loja-a', tableId: 't8' }],
    ['/:tenantSlug/tables/operacao/mesa/:tableId/pedido', '/loja-a/tables/operacao/mesa/t8/pedido', { tenantSlug: 'loja-a', tableId: 't8' }],
    [
      '/:tenantSlug/tables/operacao/mesa/:tableId/pedido/revisar',
      '/loja-a/tables/operacao/mesa/t8/pedido/revisar',
      { tenantSlug: 'loja-a', tableId: 't8' },
    ],
    ['/:tenantSlug/tables/visao-geral/mesa/:tableId/fechar', '/loja-a/tables/visao-geral/mesa/t8/fechar', { tenantSlug: 'loja-a', tableId: 't8' }],
    [
      '/:tenantSlug/tables/operacao/mesa/:tableId/rodada/:ticketId',
      '/loja-a/tables/operacao/mesa/t8/rodada/k2',
      { tenantSlug: 'loja-a', tableId: 't8', ticketId: 'k2' },
    ],
  ])('%s matches %s exactly', (pattern, pathname, params) => {
    expectBoth(pattern, pathname, { params, pathname });
  });

  it('a layer pattern does not swallow a deeper or a shallower address (exact by default)', () => {
    expectBoth('/:tenantSlug/tables/operacao/mesa/:tableId', '/loja-a/tables/operacao/mesa/t8/pedido', null);
    expectBoth('/:tenantSlug/tables/operacao/mesa/:tableId/pedido', '/loja-a/tables/operacao/mesa/t8', null);
    expectBoth('/:tenantSlug/tables/operacao/mesa/:tableId', '/loja-a/tables/visao-geral/mesa/t8', null);
  });

  it('the floor, with end: false, matches the floor and anything under it on a segment boundary', () => {
    const floor = { path: '/:tenantSlug/tables/visao-geral', end: false };
    expectBoth(floor, '/loja-a/tables/visao-geral', { params: { tenantSlug: 'loja-a' }, pathname: '/loja-a/tables/visao-geral' });
    expectBoth(floor, '/loja-a/tables/visao-geral/mesa/t8/fechar', {
      params: { tenantSlug: 'loja-a' },
      pathname: '/loja-a/tables/visao-geral',
    });
    expectBoth(floor, '/loja-a/tables/visao-geral-2', null);
    expectBoth(floor, '/loja-a/tables/operacao/mesa/t8', null);
  });
});

describe('matchPath edges', () => {
  it('ignores a trailing slash on the pathname and on the pattern', () => {
    expectBoth('/loja/:slug', '/loja/a/', { params: { slug: 'a' }, pathname: '/loja/a/' });
    expectBoth('/loja/:slug/', '/loja/a', { params: { slug: 'a' }, pathname: '/loja/a' });
    expectBoth({ path: '/loja', end: false }, '/loja/', { params: {}, pathname: '/loja' });
  });

  it('keeps an encoded param as spelled, except %2F, which reads as a slash', () => {
    expectBoth('/mesa/:tableId', '/mesa/a%20b', { params: { tableId: 'a%20b' }, pathname: '/mesa/a%20b' });
    expectBoth('/mesa/:tableId', '/mesa/a%2Fb', { params: { tableId: 'a/b' }, pathname: '/mesa/a%2Fb' });
  });

  it('matches letters in any case unless caseSensitive', () => {
    expectBoth('/Loja/:slug', '/loja/A', { params: { slug: 'A' }, pathname: '/loja/A' });
    expectBoth({ path: '/Loja/:slug', caseSensitive: true }, '/loja/A', null);
  });

  it('reads an optional param as undefined when the pathname leaves it out', () => {
    expectBoth('/loja/:slug?', '/loja', { params: { slug: undefined }, pathname: '/loja' });
    expectBoth('/loja/:slug?', '/loja/a', { params: { slug: 'a' }, pathname: '/loja/a' });
  });

  it('takes the rest of the pathname as the splat', () => {
    expectBoth('/docs/*', '/docs/a/b', { params: { '*': 'a/b' }, pathname: '/docs/a/b' });
    expectBoth('/docs/*', '/docs', { params: { '*': '' }, pathname: '/docs' });
    expectBoth('*', '/anything', { params: { '*': 'anything' }, pathname: '/anything' });
  });

  it('treats regex characters in the pattern as text', () => {
    expectBoth('/a.b/(c)', '/a.b/(c)', { params: {}, pathname: '/a.b/(c)' });
    expectBoth('/a.b', '/axb', null);
  });

  it('answers null when nothing matches, and for an empty param segment', () => {
    expectBoth('/loja/:slug', '/outra/a', null);
    expectBoth('/loja/:slug', '/loja/', null);
  });

  it('an optional static segment leaves the params in place (where react-router shifts them)', () => {
    expect(matchPath('/a?/:b', '/a/x')).toEqual({ params: { b: 'x' }, pathname: '/a/x' });
    expect(matchPath('/a?/:b', '/x')).toEqual({ params: { b: 'x' }, pathname: '/x' });
  });

  it('refuses a pattern with more optional segments than react-router allows', () => {
    const path = Array.from({ length: 13 }, (_, index) => `/:p${index}?`).join('');
    expect(() => matchPath(path, '/a')).toThrow(/exceeds the limit of 12 optional segments/);
  });
});
