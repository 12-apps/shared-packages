import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';

import type { VideoSend } from './video-request';
import { EMPTY, viewOf, type VideoAsset, type VideoUploadBinding, type View } from './view';

/**
 * The mutable parts of one hook instance, shared by the send, the actions and the status
 * follow. A ref, not state, because a late answer has to read what is true NOW: the run
 * number says which pick or follow an answer belongs to, and any change of it retires every
 * answer still on its way.
 */
export interface Ctl {
  view: { current: View };
  /** What the tile shows again after an abort or a dismissed failure. */
  rest: { current: View };
  run: { current: number };
  send: { current: VideoSend | null };
  file: { current: File | null };
  mounted: { current: boolean };
  binding: { current: VideoUploadBinding };
  onChange: { current: ((asset: VideoAsset | null) => void) | undefined };
  setView: Dispatch<SetStateAction<View>>;
}

/** Retire every answer on its way and stop the send in flight. */
export function halt(ctl: Ctl): void {
  ctl.run.current += 1;
  ctl.send.current?.abort();
  ctl.send.current = null;
}

export function useCtl(
  binding: VideoUploadBinding,
  onChange: ((asset: VideoAsset | null) => void) | undefined,
  view: View,
  setView: Dispatch<SetStateAction<View>>,
): Ctl {
  const ctl = useRef<Ctl>({
    view: { current: view },
    rest: { current: view.stage === 'ready' ? view : EMPTY },
    run: { current: 0 },
    send: { current: null },
    file: { current: null },
    mounted: { current: false },
    binding: { current: binding },
    onChange: { current: onChange },
    setView,
  }).current;
  ctl.view.current = view;
  ctl.binding.current = binding;
  ctl.onChange.current = onChange;
  ctl.setView = setView;
  return ctl;
}

/**
 * The mounted flag is set in the effect, not at render, so StrictMode's mount, unmount,
 * mount leaves it true. A send still running at a real unmount is aborted: a server that
 * already has the bytes goes on converting, and its sweep reclaims what no row points to.
 */
export function useMounted(ctl: Ctl): void {
  useEffect(() => {
    ctl.mounted.current = true;
    return () => {
      ctl.mounted.current = false;
      halt(ctl);
    };
  }, [ctl]);
}

/** The host's asset, when its key is not the one on screen (a reopened screen, another product). */
export function useHostAsset(ctl: Ctl, asset: VideoAsset | null | undefined): void {
  const hostKey = asset?.videoKey ?? null;
  useEffect(() => {
    const current = ctl.view.current;
    if (current.stage === 'sending' || (current.asset?.videoKey ?? null) === hostKey) return;
    halt(ctl);
    const next = viewOf(asset, ctl.binding.current.messages);
    ctl.rest.current = next.stage === 'ready' ? next : EMPTY;
    ctl.setView(next);
    // `asset` is read for its key only.
  }, [ctl, hostKey]);
}
