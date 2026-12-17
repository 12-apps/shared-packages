/**
 * Reporting the camera's state up, shared by both renderers (FUT-6993). React
 * alone: no DOM and no react-native, so the native build can import it.
 */
import * as React from 'react';

import type { CameraFault } from './QrCamera.base';

/**
 * Hand the camera's state up whenever it changes, through held callbacks: a
 * host's callback is a fresh function on every render, and depending on it
 * would re-report on every render instead of on every change.
 */
export function useReportCamera(
  fault: CameraFault | null,
  live: boolean,
  onFault: ((fault: CameraFault) => void) | undefined,
  onLive: ((live: boolean) => void) | undefined,
): void {
  const held = React.useRef({ onFault, onLive });
  held.current = { onFault, onLive };
  React.useEffect(() => {
    if (fault) held.current.onFault?.(fault);
  }, [fault]);
  const first = React.useRef(true);
  React.useEffect(() => {
    // The first render's `false` is not a change: nothing was live before it.
    if (first.current && !live) return;
    first.current = false;
    held.current.onLive?.(live);
  }, [live]);
}
