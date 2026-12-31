import { useEffect, useRef, useState } from 'react';

import { useListSearch } from '@12-apps/app-shell/react/server-data-views';

const WRITE_AFTER_MS = 250;

/**
 * The roster's `q` param behind a box of our own: what is typed shows at once,
 * and the address (so the roster's read) follows after a pause, back on page 1.
 */
export function useUrlSearch(): [string, (value: string) => void] {
  const [params, setParams] = useListSearch();
  const inUrl = params.get('q') ?? '';
  const [text, setText] = useState(inUrl);
  const written = useRef(inUrl);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The address changed by itself (back, forward, "Limpar"): the box follows.
  useEffect(() => {
    if (inUrl === written.current) return;
    written.current = inUrl;
    setText(inUrl);
  }, [inUrl]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const change = (value: string): void => {
    setText(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      written.current = value;
      setParams(
        (current) => {
          // Copied through its text: React Native's params cannot be copied from an object.
          const next = new URLSearchParams(current.toString());
          if (value) next.set('q', value);
          else next.delete('q');
          next.delete('page');
          return next;
        },
        { replace: true },
      );
    }, WRITE_AFTER_MS);
  };
  return [text, change];
}
