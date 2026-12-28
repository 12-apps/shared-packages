import { useCallback } from 'react';

import { halt, startOver, turnOf, type Ctl } from './control';
import { startSend } from './send';
import { EMPTY, type VideoAsset, type View } from './view';

/** What a view returns to when a replacement is cancelled or closed: the video, with no message over it. */
function restOf(current: View): View | null {
  if (current.stage === 'sending') return null;
  if (!current.asset) return current.stage === 'empty' ? current : null;
  if (current.asset.status === 'failed' || current.failure?.kind === 'video_gone') return current;
  return { ...current, stage: current.asset.status === 'ready' ? 'ready' : 'processing', failure: null, again: null };
}

/**
 * Close the message over a video the host keeps. A follow that gave up (a failure, or a
 * conversion that took long) starts again, as a new start of the view; one still running (the
 * lost-answers message) only loses the message.
 */
function closeMessage(ctl: Ctl, current: View, asset: VideoAsset): void {
  const stage = asset.status === 'ready' ? 'ready' : 'processing';
  const gaveUp = current.stage === 'failed' || current.failure?.kind === 'conversion_slow';
  if (gaveUp) ctl.setView({ ...current, stage, failure: null, again: null });
  else ctl.setView((v) => ({ ...v, stage, failure: null, again: null }));
}

interface Actions {
  pick: (file: File) => void;
  retry: () => void;
  abort: () => void;
  remove: () => void;
  dismissFailure: () => void;
  reset: (asset: VideoAsset | null) => void;
}

/** The five things a screen can do to the video. Each retires every answer still on its way. */
export function useActions(ctl: Ctl): Actions {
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
    }
  }, [ctl, pick]);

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
    if (!asset) {
      halt(ctl);
      ctl.file.current = null;
      ctl.setView(ctl.rest.current);
    } else if (asset.status === 'failed' || current.failure?.kind === 'video_gone') {
      halt(ctl);
      ctl.file.current = null;
      ctl.rest.current = EMPTY;
      ctl.setView(EMPTY);
      ctl.onChange.current?.(null);
    } else {
      closeMessage(ctl, current, asset);
    }
  }, [ctl]);

  /** The host changed the video under the same subject: a clean start on it. The host is not told. */
  const reset = useCallback((asset: VideoAsset | null): void => startOver(ctl, asset), [ctl]);

  return { pick, retry, abort, remove, dismissFailure, reset };
}
