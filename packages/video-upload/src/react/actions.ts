import { useCallback, type Dispatch, type SetStateAction } from 'react';

import { halt, type Ctl } from './control';
import { startSend } from './send';
import { EMPTY } from './view';

export interface Actions {
  pick: (file: File) => void;
  retry: () => void;
  abort: () => void;
  remove: () => void;
  dismissFailure: () => void;
}

/** The five things a screen can do to the video. Each retires every answer still on its way. */
export function useActions(ctl: Ctl, setNonce: Dispatch<SetStateAction<number>>): Actions {
  const pick = useCallback(
    (file: File): void => {
      const current = ctl.view.current;
      halt(ctl);
      const run = ctl.run.current;
      if (current.stage === 'empty' || current.stage === 'ready') ctl.rest.current = current;
      ctl.file.current = file;
      ctl.setView({ stage: 'sending', fraction: 0, asset: null, failure: null, again: null });
      void startSend(ctl, file, run);
    },
    [ctl],
  );

  const retry = useCallback((): void => {
    const current = ctl.view.current;
    if (current.again === 'send' && ctl.file.current) {
      pick(ctl.file.current);
    } else if (current.again === 'poll' && current.asset) {
      ctl.setView({ ...current, stage: 'processing', failure: null, again: null });
      setNonce((n) => n + 1);
    }
  }, [ctl, pick, setNonce]);

  const abort = useCallback((): void => {
    halt(ctl);
    ctl.setView(ctl.rest.current);
  }, [ctl]);

  const remove = useCallback((): void => {
    const had = ctl.view.current.asset ?? ctl.rest.current.asset;
    halt(ctl);
    ctl.file.current = null;
    ctl.rest.current = EMPTY;
    ctl.setView(EMPTY);
    if (had) ctl.onChange.current?.(null);
  }, [ctl]);

  const dismissFailure = useCallback((): void => {
    ctl.run.current += 1;
    ctl.file.current = null;
    ctl.setView(ctl.rest.current);
  }, [ctl]);

  return { pick, retry, abort, remove, dismissFailure };
}
