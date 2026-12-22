import { useCallback, type Dispatch, type SetStateAction } from 'react';

import { announceRemoved, halt, turnOf, type Ctl } from './control';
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
      ctl.rest.current = restOf(current) ?? ctl.rest.current;
      ctl.file.current = file;
      ctl.setView({ stage: 'sending', fraction: 0, asset: null, failure: null, again: null });
      void startSend(ctl, file, turnOf(ctl));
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

  /** Stops a send. With none running there is nothing to stop: the tile and the follow are left as they are. */
  const abort = useCallback((): void => {
    if (ctl.view.current.stage !== 'sending') return;
    halt(ctl);
    ctl.setView(ctl.rest.current);
  }, [ctl]);

  const remove = useCallback((): void => {
    const shown = ctl.view.current.asset;
    const had = shown ?? ctl.rest.current.asset;
    halt(ctl);
    ctl.file.current = null;
    const before = ctl.rest.current.asset;
    ctl.rest.current = EMPTY;
    ctl.setView(EMPTY);
    if (had) announceRemoved(ctl, [shown, before]);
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
      halt(ctl);
      ctl.file.current = null;
      ctl.rest.current = EMPTY;
      ctl.setView(EMPTY);
      announceRemoved(ctl, [asset]);
    } else if (asset) {
      ctl.setView({ ...current, stage: asset.status === 'ready' ? 'ready' : 'processing', failure: null, again: null });
      // a follow that gave up (a failure, or a conversion that took long) is started again
      if (current.stage === 'failed' || current.failure?.kind === 'conversion_slow') setNonce((n) => n + 1);
    } else {
      halt(ctl);
      ctl.file.current = null;
      ctl.setView(ctl.rest.current);
    }
  }, [ctl, setNonce]);

  return { pick, retry, abort, remove, dismissFailure };
}
