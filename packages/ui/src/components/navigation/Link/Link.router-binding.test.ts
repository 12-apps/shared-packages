/**
 * The documented binding compiles against the real router (FUT-6984 R1 B1).
 *
 * `NavigationBinding` must accept react-router's own four hooks unchanged, the
 * way `Link.base.ts` tells a host to bind them. react-router's
 * `NavigateFunction` is two overloads, `(to, options?)` and `(delta)`, so a
 * single `(to: string | number, options?)` signature does not accept it under
 * `strictFunctionTypes` (TS2322). This file is type-checked by
 * `check-types`. If the binding stops fitting, that step fails, not only a
 * runtime assertion. react-router is a devDependency only: ui never imports it
 * at runtime.
 */
import { useHref, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import { describe, expect, expectTypeOf, it } from 'vitest';

import type { NavigateFunction, NavigationBinding, NavigationLocation, NavigationType } from './Link.base';

const ROUTER: NavigationBinding = { useNavigate, useLocation, useParams, useHref };
const ROUTER_WITH_TYPE: NavigationBinding = { useNavigate, useLocation, useParams, useHref, useNavigationType };

describe('NavigationBinding against react-router', () => {
  it("takes the router's four hooks unchanged", () => {
    expect(Object.keys(ROUTER).sort()).toEqual(['useHref', 'useLocation', 'useNavigate', 'useParams']);
  });

  it("is satisfied by react-router's navigate, path and delta forms alike", () => {
    expectTypeOf<ReturnType<typeof useNavigate>>().toExtend<NavigateFunction>();
    expectTypeOf<NavigateFunction>().toBeCallableWith('/loja/x', { replace: true, state: { from: 'a' } });
    expectTypeOf<NavigateFunction>().toBeCallableWith(-1);
  });

  it("takes the router's useNavigationType unchanged, and its location's key", () => {
    expect(Object.keys(ROUTER_WITH_TYPE)).toContain('useNavigationType');
    expectTypeOf<ReturnType<typeof useNavigationType>>().toExtend<NavigationType>();
    expectTypeOf<ReturnType<typeof useLocation>['key']>().toExtend<NavigationLocation['key']>();
  });
});
