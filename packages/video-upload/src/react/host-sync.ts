import { useLayoutEffect } from 'react';

import { EMPTY, viewOf, type VideoAsset } from './view';
import { halt, type Ctl, type HostOptions } from './control';

/**
 * What the host passes, taken in at the commit and never during a render.
 *
 * The subject and `onChange` are committed together in one layout effect: an answer can only
 * arrive between two tasks, and by then the new subject has retired every answer of the old
 * one, so none of them reaches the new `onChange`.
 *
 * Within one subject the person's last action wins. The host passing back a key this hook
 * gave it (or removed) is its echo and changes nothing: that is how a removed video never
 * comes back, and a send never dies of an answer to the one before it. A key the hook never
 * saw is the host's own change, and is taken when no send is running.
 */

/** Retire everything of the old view and show what `asset` holds. */
function take(ctl: Ctl, asset: VideoAsset | null): void {
  halt(ctl);
  ctl.file.current = null;
  ctl.hostKey.current = asset?.videoKey ?? null;
  const next = viewOf(asset, ctl.binding.current.messages);
  ctl.rest.current = next.asset ? next : EMPTY;
  ctl.setView(next);
}

/** Another subject is a clean start: the keys the hook gave out for the old one mean nothing here. */
function startOver(ctl: Ctl, asset: VideoAsset | null): void {
  ctl.seen.current = new Set();
  take(ctl, asset);
}

/** The host's asset has another key under the same subject. */
function applyHost(ctl: Ctl, asset: VideoAsset | null): void {
  const before = ctl.hostKey.current;
  const key = asset?.videoKey ?? null;
  ctl.hostKey.current = key;
  const sending = ctl.view.current.stage === 'sending';
  if (key === null) {
    // its answer to our removal, or a null while a send runs, is an echo; the host letting go of
    // the video the tile shows is not
    const shown = ctl.view.current.asset?.videoKey ?? null;
    if (!sending && shown !== null && shown === before) take(ctl, null);
    return;
  }
  if (ctl.seen.current.has(key)) return;
  if (sending) {
    // the pick stays; what a cancel or a close returns to is now the host's video
    const next = viewOf(asset, ctl.binding.current.messages);
    ctl.rest.current = next.asset ? next : EMPTY;
    return;
  }
  take(ctl, asset);
}

export function useHostSync(ctl: Ctl, options: HostOptions): void {
  const { subject, asset, onChange } = options;
  const key = asset?.videoKey ?? null;
  // no dependency list: the new `onChange` has to be committed with every commit, and it is the
  // subject and the key that decide what else happens
  useLayoutEffect(() => {
    const another = subject !== ctl.subject.current;
    ctl.subject.current = subject;
    ctl.onChange.current = onChange;
    if (another) startOver(ctl, asset ?? null);
    else if (key !== ctl.hostKey.current) applyHost(ctl, asset ?? null);
  });
}
