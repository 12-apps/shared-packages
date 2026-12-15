import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import * as React from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import {
  needsOneDimensional,
  QR_ONLY,
  resolvePalette,
  type CameraFault,
  type QrCameraBaseProps,
  type ScanFormat,
} from './QrCamera.base';
import { AIM, aimSize } from './QrCamera.metrics';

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
};

/**
 * The permission, asked once per activation. A refusal is `denied`, whether
 * the person refused the prompt just now or earlier and the platform no longer
 * asks (`canAskAgain` false). A request that throws is `failed`.
 */
function usePermission(active: boolean): { granted: boolean; fault: CameraFault | null } {
  const [permission, requestPermission] = useCameraPermissions();
  const asked = React.useRef(false);
  const [fault, setFault] = React.useState<CameraFault | null>(null);
  React.useEffect(() => {
    if (active) return;
    asked.current = false;
    setFault(null);
  }, [active]);
  React.useEffect(() => {
    if (!active || !permission || permission.granted) return;
    if (permission.canAskAgain && !asked.current) {
      asked.current = true;
      requestPermission().catch(() => setFault('failed'));
      return;
    }
    setFault('denied');
  }, [active, permission, requestPermission]);
  return { granted: permission?.granted ?? false, fault };
}

/** `once`: spent after the first read, until `active` goes false. */
function useSpent(active: boolean): [boolean, () => void] {
  const [spent, setSpent] = React.useState(false);
  React.useEffect(() => {
    if (!active) setSpent(false);
  }, [active]);
  return [spent, React.useCallback(() => setSpent(true), [])];
}

/** Hand the camera's state up when it changes, through held callbacks. */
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
    if (first.current && !live) return;
    first.current = false;
    held.current.onLive?.(live);
  }, [live]);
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
  dataTestId,
}: QrCameraProps): React.JSX.Element {
  const permission = usePermission(active);
  const [mountFault, setMountFault] = React.useState<CameraFault | null>(null);
  const [ready, setReady] = React.useState(false);
  const [spent, spend] = useSpent(active);
  const [pane, setPane] = React.useState<Size>({ width: 0, height: 0 });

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
      read.current(data);
      if (once) spend();
    },
    [once, spend],
  );

  const colours = resolvePalette(palette);
  const oneDimensional = needsOneDimensional(formats);
  const aim = aimSize(pane, { oneDimensional, aimRatio });
  const barcodeTypes = formats.map((format) => BARCODE_TYPE[format]);
  const testId = (part: string): string | undefined => (dataTestId ? `${dataTestId}-${part}` : undefined);
  const onLayout = (event: LayoutChangeEvent): void => {
    const { width, height } = event.nativeEvent.layout;
    setPane({ width, height });
  };

  return (
    <View testID={dataTestId} onLayout={onLayout} style={[styles.pane, { backgroundColor: colours.ground }]}>
      {running ? (
        <CameraView
          testID={testId('video')}
          style={StyleSheet.absoluteFill}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes }}
          onBarcodeScanned={handleScan}
          onCameraReady={() => setReady(true)}
          onMountError={() => setMountFault('failed')}
        />
      ) : null}
      {fault === null && pane.width > 0 ? (
        <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
          <Veil pane={pane} aim={aim} colour={colours.veil} />
          <View
            testID={testId('reticle')}
            aria-hidden={aimChildren ? undefined : true}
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
            {aimChildren}
          </View>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pane: { flex: 1, position: 'relative', overflow: 'hidden', minHeight: 0 },
  aim: { position: 'absolute', borderWidth: AIM.border },
});
