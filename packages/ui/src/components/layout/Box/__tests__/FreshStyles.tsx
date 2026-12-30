import { __unsafe_useEmotionCache as useEmotionCache } from '@emotion/react';
import * as React from 'react';

const caches = new Set<NonNullable<ReturnType<typeof useEmotionCache>>>();

/** Notes the styles its content writes, for {@link clearStyles}. */
export function FreshStyles({ children }: React.PropsWithChildren): React.JSX.Element {
  const cache = useEmotionCache();
  React.useEffect(() => void (cache && caches.add(cache)), [cache]);
  return <>{children}</>;
}

/** Takes the written styles away after a case: jsdom reads every rule of the document for each colour asked of it. */
export const clearStyles = (): void => {
  caches.forEach((cache) => {
    cache.sheet.flush();
    Object.assign(cache, { inserted: {}, registered: {} });
  });
};
