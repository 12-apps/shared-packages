/**
 * The port's types, compiled by `check-types`: the target object, the scroll
 * option and named params are taken, and what hosts read back or implement
 * (`ReturnType`, `Parameters`, `NavigateFunction`) is what it was before them.
 */
import { useNavigate as useRouterNavigate } from 'react-router-dom';
import { describe, expectTypeOf, it } from 'vitest';

import type { useNavigate, useParams } from './index';
import type { NavigateFunction, NavigateTarget, NavigationBinding, PortNavigateFunction } from './index';

type Params = Readonly<Record<string, string | undefined>>;
declare const usePort: { navigate: typeof useNavigate; params: typeof useParams };
declare const picked: string | NavigateTarget;

/** Never called: each line only has to compile. */
function forms() {
  const navigate = usePort.navigate();
  navigate('/x');
  navigate('/x', { replace: true, state: 1, preventScrollReset: true });
  navigate(-1);
  navigate({ pathname: '/x', search: 'a=1', hash: 'h' }, { replace: true });
  navigate({ search: undefined });
  navigate(picked);
  // @ts-expect-error a part it does not know is a typo
  navigate({ path: '/x' });
  // @ts-expect-error a delta takes no options
  navigate(-1, { replace: true });
  const { slug } = usePort.params<{ slug: string }>();
  expectTypeOf(slug).toEqualTypeOf<string | undefined>();
  // @ts-expect-error the route does not name it
  void usePort.params<{ slug: string }>().outro;
  return usePort.params().qualquer;
}

/** A host's navigate written before the scroll option: it reads the options it knows. */
const older = (_to: string | number, _options?: { readonly replace?: boolean; readonly state?: unknown }): void => undefined;

describe('the port, as types', () => {
  it('takes the new forms', () => {
    expectTypeOf(forms).returns.toEqualTypeOf<string | undefined>();
  });

  it('keeps what a host reads back', () => {
    expectTypeOf<ReturnType<typeof useNavigate>>().toEqualTypeOf<NavigateFunction>();
    expectTypeOf<Parameters<PortNavigateFunction>>().toEqualTypeOf<Parameters<NavigateFunction>>();
    expectTypeOf<PortNavigateFunction>().toExtend<NavigateFunction>();
    expectTypeOf<ReturnType<typeof useParams>>().toEqualTypeOf<Params>();
    expectTypeOf<typeof useNavigate>().toExtend<NavigationBinding['useNavigate']>();
    expectTypeOf<typeof useParams>().toExtend<NavigationBinding['useParams']>();
  });

  it('is implemented by a host as before', () => {
    expectTypeOf(older).toExtend<NavigateFunction>();
    expectTypeOf<ReturnType<typeof useRouterNavigate>>().toExtend<NavigateFunction>();
  });
});
