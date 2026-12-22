import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import * as React from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import {
  needsOneDimensional,
  QR_ONLY,
  resolvePalette,
  type CameraFault,
  type QrCameraBaseProps,
  type QrCameraPalette,
  type ScanFormat,
} from './QrCamera.base';
import { AIM, aimSize, belowAimTop } from './QrCamera.metrics';
import { useReportCamera } from './use-report-camera';
import type { InlineLevel } from '../../../platform/inline-level';

export type { CameraFault, QrCameraBaseProps, QrCameraPalette, ScanFormat } from './QrCamera.base';

/** The native `QrCamera`: the shared contract, nothing more. */
export type QrCameraProps = QrCameraBaseProps;

/** The web's format names, as `expo-camera` spells them. */
const BARCODE_TYPE: Record<ScanFormat, BarcodeType> = {
  qr_code: 'qr',
  ean_13: 'ean13',
  ean_8: 'ean8',
  upc_a: 'upc_a',
  upc_e: 'upc_e',
  code_128: 'code128',
};

/**
 * The permission, asked once per activation. A refusal is `denied`, whether
 * the person refused the prompt just now or earlier and the platform no longer
 * asks (`canAskAgain` false). A request that throws is `failed`.
 */
function usePermission(active: boolean): {
  granted: boolean;
  fault: CameraFault | null;
} {
  const [permission, requestPermission] = useCameraPermissions();
  const asked = React.useRef(false);
  const [fault, setFault] = React.useState<CameraFault | null>(null);
  // The activation an answer belongs to: one that lands after `active` went
  // false is dropped, or it would greet the next activation with a stale fault.
  const activation = React.useRef(0);
  React.useEffect(() => {
    if (active) return;
    activation.current += 1;
    asked.current = false;
    setFault(null);
  }, [active]);
  React.useEffect(() => {
    if (!active || !permission || permission.granted) return;
    if (permission.canAskAgain && !asked.current) {
      asked.current = true;
      const asking = activation.current;
      // The answer itself says whether it was refused: a second refusal can
      // leave the permission state as it was, and nothing would re-run.
      requestPermission().then(
        (answer) => {
          if (asking === activation.current && !answer.granted) setFault('denied');
        },
        () => {
          if (asking === activation.current) setFault('failed');
        },
      );
      return;
    }
    setFault('denied');
  }, [active, permission, requestPermission]);
  return { granted: permission?.granted ?? false, fault };
}

/** `once`: spent after the first read, until `active` goes false. */
function useSpent(active: boolean): [boolean, () => boolean] {
  const [spent, setSpent] = React.useState(false);
  // Set in the same call as the read, not on the next render: a scanner fires
  // several scans of one code before the unmount lands, and `once` means one.
  const taken = React.useRef(false);
  React.useEffect(() => {
    if (active) return;
    taken.current = false;
    setSpent(false);
  }, [active]);
  const take = React.useCallback(() => {
    if (taken.current) return false;
    taken.current = true;
    setSpent(true);
    return true;
  }, []);
  return [spent, take];
}

/**
 * The veil: four bands round the aim frame. A device has no spread shadow to
 * clip, so the bands are drawn where the web draws the frame's shadow.
 */
function Veil({ pane, aim, colour }: { pane: Size; aim: Size; colour: string }): React.JSX.Element {
  const side = (pane.width - aim.width) / 2;
  const top = (pane.height - aim.height) / 2;
  const band = { position: 'absolute' as const, backgroundColor: colour };
  return (
    <>
      <View style={[band, { left: 0, right: 0, top: 0, height: top }]} />
      <View style={[band, { left: 0, right: 0, bottom: 0, height: top }]} />
      <View style={[band, { left: 0, top, width: side, height: aim.height }]} />
      <View style={[band, { right: 0, top, width: side, height: aim.height }]} />
    </>
  );
}

interface Size {
  width: number;
  height: number;
}

interface CameraRun {
  fault: CameraFault | null;
  running: boolean;
  live: boolean;
  handleScan: (scan: { data: string }) => void;
  onReady: () => void;
  onMountError: () => void;
}

/**
 * Whether the camera runs, and the callbacks `CameraView` reports to: the
 * permission, a mount error, `once` and readiness, reported up as a fault and
 * as `live`.
 */
function useCameraRun(
  active: boolean,
  once: boolean,
  { onRead, onFault, onLive }: Pick<QrCameraProps, 'onRead' | 'onFault' | 'onLive'>,
): CameraRun {
  const permission = usePermission(active);
  const [mountFault, setMountFault] = React.useState<CameraFault | null>(null);
  const [ready, setReady] = React.useState(false);
  const [spent, spend] = useSpent(active);

  React.useEffect(() => {
    if (active) return;
    setMountFault(null);
  }, [active]);

  const fault = permission.fault ?? mountFault;
  const running = active && !spent && permission.granted && fault === null;
  const live = running && ready;
  React.useEffect(() => {
    if (!running) setReady(false);
  }, [running]);
  useReportCamera(fault, live, onFault, onLive);

  const read = React.useRef(onRead);
  read.current = onRead;
  const handleScan = React.useCallback(
    ({ data }: { data: string }) => {
      if (once && !spend()) return;
      read.current(data);
    },
    [once, spend],
  );
  const onReady = React.useCallback(() => setReady(true), []);
  const onMountError = React.useCallback(() => setMountFault('failed'), []);
  return { fault, running, live, handleScan, onReady, onMountError };
}

interface AimFrameProps {
  pane: Size;
  oneDimensional: boolean;
  aimRatio: number | undefined;
  live: boolean;
  found: boolean;
  colours: QrCameraPalette;
  testID: string | undefined;
  children: React.ReactNode;
}

/**
 * The veil and the aim frame, centred in the measured pane. The frame is
 * hidden from assistive tech unless something hangs from it.
 */
function AimFrame({
  pane,
  oneDimensional,
  aimRatio,
  live,
  found,
  colours,
  testID,
  children,
}: AimFrameProps): React.JSX.Element {
  const aim = aimSize(pane, { oneDimensional, aimRatio });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <Veil pane={pane} aim={aim} colour={colours.veil} />
      <View
        testID={testID}
        aria-hidden={children ? undefined : true}
        style={[
          styles.aim,
          {
            left: (pane.width - aim.width) / 2,
            top: (pane.height - aim.height) / 2,
            width: aim.width,
            height: aim.height,
            borderColor: live ? colours.aim : colours.aimIdle,
            borderRadius: aimRatio !== undefined && !oneDimensional ? AIM.ratioRadius : AIM.radius,
            backgroundColor: found ? colours.wash : 'transparent',
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

interface BelowAimProps {
  pane: Size;
  oneDimensional: boolean;
  aimRatio: number | undefined;
  testID: string | undefined;
  children: React.ReactNode;
}

/**
 * The `belowAim` layer: the slot across the pane, its top on the frame's lower
 * edge while it fits under it, else raised over the frame so it ends
 * `AIM.belowGap` above the pane's bottom (`belowAimTop`). The slot's height is
 * its own measured one; before it is measured the slot starts on the edge.
 */
function BelowAim({ pane, oneDimensional, aimRatio, testID, children }: BelowAimProps): React.JSX.Element | null {
  const [slotHeight, setSlotHeight] = React.useState(0);
  if (children === undefined || children === null) return null;
  const aim = aimSize(pane, { oneDimensional, aimRatio });
  const onLayout = (event: LayoutChangeEvent): void => setSlotHeight(event.nativeEvent.layout.height);
  return (
    <View testID={testID} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      <View onLayout={onLayout} pointerEvents="box-none" style={[styles.below, { top: belowAimTop(pane, aim, slotHeight) }]}>
        {children}
      </View>
    </View>
  );
}

/**
 * The native `QrCamera`: `expo-camera`'s `CameraView`, mounted only while the
 * camera should run. Unmounting it is what releases the camera, so every exit
 * — `active` going false, unmount, a refused permission, a mount error, a read
 * with `once` — unmounts it, and the camera light goes out.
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
  belowAim,
  dataTestId,
}: QrCameraProps): React.JSX.Element {
  const run = useCameraRun(active, once, { onRead, onFault, onLive });
  const [pane, setPane] = React.useState<Size>({ width: 0, height: 0 });
  const colours = resolvePalette(palette);
  const testId = (part: string): string | undefined => (dataTestId ? `${dataTestId}-${part}` : undefined);
  const onLayout = (event: LayoutChangeEvent): void => {
    const { width, height } = event.nativeEvent.layout;
    setPane({ width, height });
  };

  return (
    <View testID={dataTestId} onLayout={onLayout} style={[styles.pane, { backgroundColor: colours.ground }]}>
      {run.running ? (
        <CameraView
          testID={testId('video')}
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{
            barcodeTypes: formats.map((format) => BARCODE_TYPE[format]),
          }}
          onBarcodeScanned={run.handleScan}
          onCameraReady={run.onReady}
          onMountError={run.onMountError}
        />
      ) : null}
      {run.fault === null && pane.width > 0 ? (
        <>
          <AimFrame
            pane={pane}
            oneDimensional={needsOneDimensional(formats)}
            aimRatio={aimRatio}
            live={run.live}
            found={found}
            colours={colours}
            testID={testId('reticle')}
          >
            {aimChildren}
          </AimFrame>
          <BelowAim
            pane={pane}
            oneDimensional={needsOneDimensional(formats)}
            aimRatio={aimRatio}
            testID={testId('below-aim')}
          >
            {belowAim}
          </BelowAim>
        </>
      ) : null}
      {children}
    </View>
  );
}

(QrCamera as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  pane: { flex: 1, position: 'relative', overflow: 'hidden', minHeight: 0 },
  aim: { position: 'absolute', borderWidth: AIM.border },
  below: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
