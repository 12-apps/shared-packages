/**
 * The native entry carries the port's key, navigation type and matcher.
 *
 * Run under the native lane (`react-native` aliased to react-native-web), so
 * the entry is loaded the way Metro resolves it: `index.native.ts`, with
 * `.native` siblings first.
 */
import { describe, expect, it } from 'vitest';

import * as nativeEntry from './index.native';

describe('navigation/Link native entry', () => {
  it('exports matchPath and useNavigationType', () => {
    expect(typeof nativeEntry.matchPath).toBe('function');
    expect(typeof nativeEntry.useNavigationType).toBe('function');
  });

  it("matches with react-router's semantics, as the web build does", () => {
    expect(nativeEntry.matchPath({ path: '/:storeSlug/orders', end: false }, '/a/orders/7')).toEqual({
      params: { storeSlug: 'a' },
      pathname: '/a/orders',
    });
    expect(nativeEntry.matchPath('/:storeSlug/orders', '/a/orders/7')).toBeNull();
  });
});
