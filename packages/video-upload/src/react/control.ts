import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

import type { VideoSend } from './video-request';
import { EMPTY, viewOf, type VideoAsset, type VideoUploadBinding, type View } from './view';

/**
 * The mutable parts of one hook instance, shared by the send, the actions and the status
 * follow. A ref, not state, because a late answer has to read what is true NOW: the run
 * number says which pick or follow an answer belongs to, the subject says whose it is, and
 * any change of either retires every answer still on its way.
 */
export interface Ctl {
  /** The view as last set, by this hook: `setView` writes it at once, so an action never reads a stale one. */
  view: { current: View };
  /** What the tile shows again after an abort or a dismissed failure. */
  rest: { current: View };
  run: { current: number };
  /** The id of what holds the video, as last committed with `onChange`: the two change together. */
  subject: { current: string };
  /** The key of the host's asset as last applied: a re-render with the same key changes nothing. */
  hostKey: { current: string | null };
  /** The keys this hook handed to the host, or removed, under this subject: the host giving one back is an echo. */
  seen: { current: Set<string> };
  send: { current: VideoSend | null };
  file: { current: File | null };
  mounted: { current: boolean };
  binding: { current: VideoUploadBinding };
  onChange: { current: ((asset: VideoAsset | null) => void) | undefined };
  setView: Dispatch<SetStateAction<View>>;
}

/** Whose answer it is: the pick or the follow, under the subject it started with. */
export interface Turn {
  run: number;
  subject: string;
}

export const turnOf = (ctl: Ctl): Turn => ({ run: ctl.run.current, subject: ctl.subject.current });

/** True while nothing has retired the turn: the same run, still the committed subject, still mounted. */
export const isCurrent = (ctl: Ctl, turn: Turn): boolean =>
  ctl.mounted.current && ctl.run.current === turn.run && ctl.subject.current === turn.subject;

/** Retire every answer on its way and stop the send in flight. */
export function halt(ctl: Ctl): void {
  ctl.run.current += 1;
  ctl.send.current?.abort();
  ctl.send.current = null;
}

/** Tell the host, and remember the key: the host giving it back later is its answer, not a change of mind. */
export function announce(ctl: Ctl, asset: VideoAsset): void {
  ctl.seen.current.add(asset.videoKey);
  ctl.onChange.current?.(asset);
}

/** Tell the host the video is gone, and remember its keys, so its late answers never bring it back. */
export function announceRemoved(ctl: Ctl, assets: (VideoAsset | null)[]): void {
  for (const asset of assets) if (asset) ctl.seen.current.add(asset.videoKey);
  ctl.onChange.current?.(null);
}

export interface HostOptions {
  subject: string;
  asset?: VideoAsset | null;
  onChange?: (asset: VideoAsset | null) => void;
}

/** The view state and the refs around it. `setView` keeps `ctl.view` current at the moment it is called. */
export function useCtl(binding: VideoUploadBinding, options: HostOptions): { ctl: Ctl; view: View } {
  const [view, setState] = useState<View>(() => viewOf(options.asset, binding.messages));
  const made = useRef<Ctl | null>(null);
  if (!made.current) {
    const ctl: Ctl = {
      view: { current: view },
      rest: { current: view.asset ? view : EMPTY },
      run: { current: 0 },
      subject: { current: options.subject },
      hostKey: { current: options.asset?.videoKey ?? null },
      seen: { current: new Set() },
      send: { current: null },
      file: { current: null },
      mounted: { current: false },
      binding: { current: binding },
      onChange: { current: options.onChange },
      setView: (next) => {
        ctl.view.current = typeof next === 'function' ? next(ctl.view.current) : next;
        setState(ctl.view.current);
      },
    };
    made.current = ctl;
  }
  made.current.binding.current = binding;
  return { ctl: made.current, view };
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
