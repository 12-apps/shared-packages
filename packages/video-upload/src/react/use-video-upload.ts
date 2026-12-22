import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

import { useFilePicker } from '@12-apps/ui/form/FilePicker';

import { useActions } from './actions';
import { useCtl, useHostAsset, useMounted } from './control';
import type { WebVideoFailure } from './failures';
import { useFollowStatus } from './follow-status';
import { ACCEPT, phaseOf, viewOf, type VideoAsset, type VideoPhase, type VideoUploadBinding, type View } from './view';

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
  /** The video the host holds, or none. Read when the screen opens and whenever its key changes. */
  asset?: VideoAsset | null;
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
  /** Stop sending, with no failure shown. The server's copy of the bytes, if any, is its sweep's. */
  abort: () => void;
  /** Forget the video: stops everything, and a late answer never brings it back. The host is told. */
  remove: () => void;
  /** Hide a failure and return to what was there before the pick. */
  dismissFailure: () => void;
  /** Open the file picker. Call it from a press: a browser refuses one opened later. */
  openPicker: () => void;
  /** The tile renders the hidden input with this ref; a host that never renders the tile cannot open the picker. */
  pickerRef: RefObject<HTMLInputElement | null>;
  /**
   * The tile puts this on its outer box. After a remove or a cancel the focus is moved
   * there, so a keyboard is not left on a button that is gone.
   */
  landRef: RefObject<HTMLDivElement | null>;
}

function posterUrlOf(binding: VideoUploadBinding, view: View): string | null {
  if (view.stage !== 'ready' || !view.asset || !binding.mediaUrl) return null;
  const key = binding.core.posterKeyOf(view.asset.videoKey);
  return key ? binding.mediaUrl(key) : null;
}

/** Moves the focus to the tile once a remove or a cancel has changed what it shows. */
function useLanding(stage: View['stage']) {
  const landRef = useRef<HTMLDivElement | null>(null);
  const pending = useRef(false);
  useEffect(() => {
    if (!pending.current) return;
    pending.current = false;
    landRef.current?.focus();
  }, [stage]);
  const landAfter = useCallback(
    (action: () => void) => (): void => {
      pending.current = true;
      action();
    },
    [],
  );
  return { landRef, landAfter };
}

export function useBoundVideoUpload(binding: VideoUploadBinding, options: UseVideoUploadOptions = {}): VideoUploadState {
  const [view, setView] = useState<View>(() => viewOf(options.asset, binding.messages));
  const [nonce, setNonce] = useState(0);
  const { inputRef, open } = useFilePicker();
  const ctl = useCtl(binding, options.onChange, view, setView);
  useMounted(ctl);
  useHostAsset(ctl, options.asset);
  const actions = useActions(ctl, setNonce);
  const { landRef, landAfter } = useLanding(view.stage);
  useFollowStatus(ctl, view, nonce);

  const failure = view.failure ? { ...view.failure, retryable: view.failure.retryable && view.again !== null } : null;
  return {
    phase: phaseOf(view),
    progress: view.stage === 'sending' ? view.fraction : null,
    asset: view.asset,
    posterUrl: posterUrlOf(binding, view),
    failure,
    accept: ACCEPT,
    ...actions,
    abort: landAfter(actions.abort),
    remove: landAfter(actions.remove),
    openPicker: open,
    pickerRef: inputRef,
    landRef,
  };
}
