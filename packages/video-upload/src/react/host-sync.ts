import { useLayoutEffect } from 'react';

import { startOver, type Ctl, type HostOptions } from './control';

/**
 * What the host passes, taken in at the commit and never during a render.
 *
 * The subject and `onChange` are committed together in one layout effect: an answer can only
 * arrive between two tasks, and by then the new subject has retired every answer of the old
 * one, so none of them reaches the new `onChange`.
 *
 * The hook owns its video, like an uncontrolled input: `initialAsset` is read when the screen
 * opens and when the subject changes, and nothing else the host passes is read as the video.
 * A host that changes the video under the same subject says so with `reset`.
 */
export function useHostSync(ctl: Ctl, options: HostOptions): void {
  const { subject, initialAsset, onChange } = options;
  // no dependency list: the new `onChange` has to be committed with every commit
  useLayoutEffect(() => {
    ctl.onChange.current = onChange;
    if (subject === ctl.subject.current) return;
    ctl.subject.current = subject;
    startOver(ctl, initialAsset ?? null);
  });
}
