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
  /** The key of the host's asset as last applied: a re-render with the same key changes nothing. */
  hostKey: { current: string | null };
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
  hostKey: string | null,
): Ctl {
  const ctl = useRef<Ctl>({
    view: { current: view },
    rest: { current: view.asset ? view : EMPTY },
    run: { current: 0 },
    hostKey: { current: hostKey },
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

/**
 * The host's asset, when its key changed since the last one applied (a reopened screen, another
 * product). A change aborts a send in flight: nothing of it may reach the new `onChange`. The
 * key of our own accepted upload or removal is the echo of what the view shows, and changes
 * nothing. The same key again changes nothing either, so a re-render never aborts a send.
 */
export function useHostAsset(ctl: Ctl, asset: VideoAsset | null | undefined): void {
  const hostKey = asset?.videoKey ?? null;
  useEffect(() => {
    if (hostKey === ctl.hostKey.current) return;
    ctl.hostKey.current = hostKey;
    const current = ctl.view.current;
    if (current.stage !== 'sending' && (current.asset?.videoKey ?? null) === hostKey) return;
    halt(ctl);
    ctl.file.current = null;
    const next = viewOf(asset, ctl.binding.current.messages);
    ctl.rest.current = next.asset ? next : EMPTY;
    ctl.setView(next);
    // `asset` is read for its key only.
  }, [ctl, hostKey]);
}
