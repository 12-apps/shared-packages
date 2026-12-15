import Box from '@mui/material/Box/index.js';
import { useTheme, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { rem } from '../../../tokens/relative';
import {
  needsOneDimensional,
  QR_ONLY,
  resolvePalette,
  type CameraFault,
  type QrCameraBaseProps,
  type QrCameraPalette,
} from './QrCamera.base';
import { AIM } from './QrCamera.metrics';
import { useQrCamera } from './use-qr-camera';

export type { CameraFault, QrCameraBaseProps, QrCameraPalette, ScanFormat } from './QrCamera.base';

/** The web `QrCamera`: the shared contract, nothing more. */
export type QrCameraProps = QrCameraBaseProps;

/**
 * Hand the camera's state up whenever it changes, through held callbacks: a
 * host's callback is a fresh function on every render, and depending on it
 * would re-report on every render instead of on every change.
 */
function useReportCamera(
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

/**
 * `once`: spent after the first read, until `active` goes false. Kept here
 * rather than in the hook, so the hook's own contract (keep reading) is the one
 * its tests describe, and a spent camera turns off through `active` like any
 * other exit.
 */
function useOnce(active: boolean, once: boolean, onRead: (text: string) => void): [boolean, (text: string) => void] {
  const [spent, setSpent] = React.useState(false);
  React.useEffect(() => {
    if (!active) setSpent(false);
  }, [active]);
  const read = React.useRef(onRead);
  read.current = onRead;
  const handle = React.useCallback(
    (text: string) => {
      read.current(text);
      if (once) setSpent(true);
    },
    [once],
  );
  return [spent, handle];
}

/** The aim frame's width, in CSS: the pane is its own size container. */
function aimWidth(theme: Theme, oneDimensional: boolean, aimRatio: number | undefined): string {
  if (oneDimensional) return `min(${AIM.barShare * 100}cqw, ${rem(theme, AIM.barMax)})`;
  if (aimRatio !== undefined) return `calc(min(100cqw, 100cqh) * ${aimRatio})`;
  return `min(${AIM.qrShare * 100}cqw, ${rem(theme, AIM.qrMax)})`;
}

interface AimFrameProps {
  oneDimensional: boolean;
  aimRatio: number | undefined;
  live: boolean;
  found: boolean;
  colours: QrCameraPalette;
  dataTestId: string | undefined;
  children: React.ReactNode;
}

/**
 * The aim frame, centred over the preview. Hidden from assistive tech unless
 * something hangs from it, which must then be heard. The veil is the frame's
 * own shadow, clipped by the pane.
 */
function AimFrame({
  oneDimensional,
  aimRatio,
  live,
  found,
  colours,
  dataTestId,
  children,
}: AimFrameProps): React.JSX.Element {
  const theme = useTheme();
  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}
    >
      <Box
        {...(children ? {} : { 'aria-hidden': true })}
        {...(found ? { 'data-solid': '' } : {})}
        data-testid={dataTestId}
        sx={{
          position: 'relative',
          flexShrink: 0,
          width: aimWidth(theme, oneDimensional, aimRatio),
          aspectRatio: oneDimensional ? '5 / 2' : '1 / 1',
          border: `${rem(theme, AIM.border)} solid`,
          borderColor: live ? colours.aim : colours.aimIdle,
          borderRadius: aimRatio !== undefined && !oneDimensional ? 5 : 3,
          boxShadow: `0 0 0 100vmax ${colours.veil}`,
          bgcolor: found ? colours.wash : undefined,
          pointerEvents: 'auto',
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

/**
 * A camera preview that reads codes (FUT-6993): it fills the box it is given,
 * draws the aim frame and the veil around it, and hands up each decoded text.
 *
 * The lens is on while `active` and nothing else holds it off; every exit —
 * `active` going false, unmount, a fault, a read with `once` — stops every
 * track, so the phone's camera light goes out. See `./use-qr-camera` for the
 * lifecycle and `./decode` for the decoder.
 *
 * The pane is a size container and needs a definite size: `flex: 1` in a
 * column, or a height. It reserves nothing for its `children`, which are drawn
 * over the preview.
 */
export function QrCamera({
  active,
  formats = QR_ONLY,
  onRead,
  onFault,
  onLive,
  once = false,
  aimRatio,
  found = false,
  palette,
  children,
  aimChildren,
  dataTestId,
}: QrCameraProps): React.JSX.Element {
  const [spent, handleRead] = useOnce(active, once, onRead);
  const camera = useQrCamera(active && !spent, handleRead, formats);
  useReportCamera(camera.fault, camera.live, onFault, onLive);

  const colours = resolvePalette(palette);
  const oneDimensional = needsOneDimensional(formats);
  const testId = (part: string): string | undefined => (dataTestId ? `${dataTestId}-${part}` : undefined);

  return (
    <Box
      data-testid={dataTestId}
      data-live={camera.live ? '' : undefined}
      sx={{
        position: 'relative',
        flex: 1,
        width: '100%',
        height: '100%',
        minHeight: 0,
        overflow: 'hidden',
        containerType: 'size',
        bgcolor: colours.ground,
      }}
    >
      <Box
        component="video"
        ref={camera.videoRef}
        muted
        playsInline
        autoPlay
        data-testid={testId('video')}
        sx={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          display: 'block',
        }}
      />
      {camera.fault ? null : (
        <AimFrame
          oneDimensional={oneDimensional}
          aimRatio={aimRatio}
          live={camera.live}
          found={found}
          colours={colours}
          dataTestId={testId('reticle')}
        >
          {aimChildren}
        </AimFrame>
      )}
      {children}
    </Box>
  );
}
