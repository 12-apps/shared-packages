import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';

import { useFilePicker } from '@12-apps/ui/form/FilePicker';

import { useActions } from './actions';
import { useCtl, useMounted } from './control';
import type { WebVideoFailure } from './failures';
import { useFollowStatus } from './follow-status';
import { useHostSync } from './host-sync';
import { ACCEPT, phaseOf, type VideoAsset, type VideoPhase, type VideoUploadBinding, type View } from './view';

export type { VideoAsset, VideoPhase, VideoUploadBinding };

/**
 * Sending a video from the browser and following it until it plays.
 *
 * One hook, bound to a host's config by `createWebVideoUpload`. It checks the file in the
 * browser with the SAME core the server uses (size, then the format read from the bytes,
 * never the declared type), sends the raw bytes in one POST with progress, then asks the
 * status with a back-off until it is `ready` or `failed`.
 *
 * The server is the authority on everything: the checks here only save a person a round
 * trip, and the duration a browser can read from a file is never used to refuse it.
 */

/** What the host passes the hook. */
export interface UseVideoUploadOptions {
  /**
   * The id of what holds the video (a product, an ad). Required. Another subject is a clean
   * start: the send in flight is aborted, and the file, the failure and every answer on its way
   * are forgotten, so nothing of one product reaches the next. Pass it even when the screen
   * holds one video only.
   */
  subject: string;
  /**
   * The video the host holds, or none, when the screen opens and whenever `subject` changes.
   * Read at those two moments only: a re-render, a refetch or the host passing back what
   * `onChange` gave it changes nothing. To change the video under the same subject, call `reset`.
   */
  initialAsset?: VideoAsset | null;
  /** The host's save: called with the asset when it is accepted, settles or fails, and with `null` when removed. */
  onChange?: (asset: VideoAsset | null) => void;
}

/** What the hook gives a screen. */
export interface VideoUploadState {
  phase: VideoPhase;
  /** Fraction of the bytes sent, 0 to 1, while `sending`; `null` when the browser cannot tell. */
  progress: number | null;
  asset: VideoAsset | null;
  /** The poster's URL once the video is `ready` and the host gave `mediaUrl`; else `null` (the tile draws a neutral ground). */
  posterUrl: string | null;
  /** Why it failed, with `retryable` true only when a retry can do something. */
  failure: WebVideoFailure | null;
  /** The file picker's `accept`, from the same allowlist as the server. */
  accept: string;
  /** Check, send and follow `file`. A second file while one is sending replaces it. */
  pick: (file: File) => void;
  /** Do again what failed: send the same file, or ask the status again. */
  retry: () => void;
  /** Stop a send, with no failure shown. With no send running it does nothing. The server's copy of the bytes, if any, is its sweep's. */
  abort: () => void;
  /** Forget the video: stops everything, and a late answer never brings it back. The host is told. */
  remove: () => void;
  /**
   * The host changed the video under the same subject (it discarded edits, reloaded the record):
   * show `asset`, or none, and follow it when it is converting. Everything running is stopped and
   * forgotten, as for a new subject. The host is not told: it is where `asset` came from.
   */
  reset: (asset: VideoAsset | null) => void;
  /** Hide a failure and return to what was there before the pick. */
  dismissFailure: () => void;
  /** Open the file picker. Call it from a press: a browser refuses one opened later. */
  openPicker: () => void;
  /** The tile renders the hidden input with this ref; a host that never renders the tile cannot open the picker. */
  pickerRef: RefObject<HTMLInputElement | null>;
  /**
   * The tile puts this on its outer box. After a pick, a retry, a close, a cancel or a remove
   * the focus is moved there, so a keyboard is not left on a button that is gone.
   */
  landRef: RefObject<HTMLDivElement | null>;
}

function posterUrlOf(binding: VideoUploadBinding, view: View): string | null {
  if (view.stage !== 'ready' || !view.asset || !binding.mediaUrl) return null;
  const key = binding.core.posterKeyOf(view.asset.videoKey);
  return key ? binding.mediaUrl(key) : null;
}

/**
 * Moves the focus to the tile once an action has changed what it shows (a pick, a retry, a
 * close, a cancel, a removal), so a keyboard is never left on a button that is gone. The move
 * is a counter the effect reads after the render the action caused: it cannot fire later, for
 * an answer that comes back or a render the action did not cause.
 */
function useLanding(actions: Pick<VideoUploadState, 'pick' | 'retry' | 'abort' | 'remove' | 'dismissFailure'>) {
  const landRef = useRef<HTMLDivElement | null>(null);
  const [landed, setLanded] = useState(0);
  useEffect(() => {
    if (landed > 0) landRef.current?.focus();
  }, [landed]);
  const { pick, retry, abort, remove, dismissFailure } = actions;
  const landing = useMemo(() => {
    const land =
      <Args extends unknown[]>(action: (...args: Args) => void) =>
      (...args: Args): void => {
        action(...args);
        setLanded((n) => n + 1);
      };
    return { pick: land(pick), retry: land(retry), abort: land(abort), remove: land(remove), dismissFailure: land(dismissFailure) };
  }, [pick, retry, abort, remove, dismissFailure]);
  return { landRef, landing };
}

export function useBoundVideoUpload(binding: VideoUploadBinding, options: UseVideoUploadOptions): VideoUploadState {
  const { inputRef, open } = useFilePicker();
  const { ctl, view } = useCtl(binding, options);
  useMounted(ctl);
  useHostSync(ctl, options);
  const actions = useActions(ctl);
  const { landRef, landing } = useLanding(actions);
  useFollowStatus(ctl, view);

  const failure = view.failure ? { ...view.failure, retryable: view.failure.retryable && view.again !== null } : null;
  return {
    phase: phaseOf(view),
    progress: view.stage === 'sending' ? view.fraction : null,
    asset: view.asset,
    posterUrl: posterUrlOf(binding, view),
    failure,
    accept: ACCEPT,
    ...landing,
    reset: actions.reset,
    openPicker: open,
    pickerRef: inputRef,
    landRef,
  };
}
