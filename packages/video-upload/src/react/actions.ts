import { useCallback, type Dispatch, type SetStateAction } from 'react';

import { halt, type Ctl } from './control';
import { startSend } from './send';
import { EMPTY, type View } from './view';

/** What a view returns to when a replacement is cancelled or closed: the video, with no message over it. */
function restOf(current: View): View | null {
  if (current.stage === 'sending') return null;
  if (!current.asset) return current.stage === 'empty' ? current : null;
  if (current.asset.status === 'failed' || current.failure?.kind === 'video_gone') return current;
  return { ...current, stage: current.asset.status === 'ready' ? 'ready' : 'processing', failure: null, again: null };
}

interface Actions {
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
      ctl.rest.current = restOf(current) ?? ctl.rest.current;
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

  /**
   * Close a message. Over a send that failed it returns to what was there before the pick.
   * Over a video the host holds it never loses the video: a conversion still running goes on
   * and is followed; a video that failed, or is gone, is cleared for the host too.
   */
  const dismissFailure = useCallback((): void => {
    const current = ctl.view.current;
    const { asset } = current;
    if (asset && (asset.status === 'failed' || current.failure?.kind === 'video_gone')) {
      ctl.run.current += 1;
      ctl.file.current = null;
      ctl.rest.current = EMPTY;
      ctl.setView(EMPTY);
      ctl.onChange.current?.(null);
    } else if (asset) {
      ctl.setView({ ...current, stage: asset.status === 'ready' ? 'ready' : 'processing', failure: null, again: null });
      if (current.stage === 'failed') setNonce((n) => n + 1);
    } else {
      ctl.run.current += 1;
      ctl.file.current = null;
      ctl.setView(ctl.rest.current);
    }
  }, [ctl, setNonce]);

  return { pick, retry, abort, remove, dismissFailure };
}
