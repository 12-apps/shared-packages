import { useEffect, useRef, useState } from 'react';

import type { VideoSend } from './video-request';
import { EMPTY, viewOf, type Fresh, type VideoAsset, type VideoUploadBinding, type View } from './view';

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
  /** The last start number given to a view (see `View.start`). */
  starts: { current: number };
  send: { current: VideoSend | null };
  file: { current: File | null };
  mounted: { current: boolean };
  binding: { current: VideoUploadBinding };
  onChange: { current: ((asset: VideoAsset | null) => void) | undefined };
  /** An updater keeps the view's start number; a view given whole is a new start and gets the next one. */
  setView: (next: Fresh | ((view: View) => View)) => void;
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

/**
 * A clean start on `asset` (the host's video, or none): everything running is retired, the
 * file and what a cancel returns to are forgotten, and the video is shown, and followed when
 * it is converting. It never tells the host: the host is where `asset` came from.
 */
export function startOver(ctl: Ctl, asset: VideoAsset | null): void {
  halt(ctl);
  ctl.file.current = null;
  const next = viewOf(asset, ctl.binding.current.messages);
  ctl.rest.current = next.asset ? next : EMPTY;
  ctl.setView(next);
}

export interface HostOptions {
  subject: string;
  initialAsset?: VideoAsset | null;
  onChange?: (asset: VideoAsset | null) => void;
}

/** The view state and the refs around it. `setView` keeps `ctl.view` current at the moment it is called. */
export function useCtl(binding: VideoUploadBinding, options: HostOptions): { ctl: Ctl; view: View } {
  const [view, setState] = useState<View>(() => viewOf(options.initialAsset, binding.messages));
  const made = useRef<Ctl | null>(null);
  if (!made.current) {
    const ctl: Ctl = {
      view: { current: view },
      rest: { current: view.asset ? view : EMPTY },
      run: { current: 0 },
      subject: { current: options.subject },
      starts: { current: 0 },
      send: { current: null },
      file: { current: null },
      mounted: { current: false },
      binding: { current: binding },
      onChange: { current: options.onChange },
      setView: (next) => {
        ctl.starts.current += typeof next === 'function' ? 0 : 1;
        ctl.view.current = typeof next === 'function' ? next(ctl.view.current) : { ...next, start: ctl.starts.current };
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
