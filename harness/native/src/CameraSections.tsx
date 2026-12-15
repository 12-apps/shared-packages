import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { PRODUCT_CODE_FORMATS, QrCamera, type CameraFault } from '@12-apps/ui/media/QrCamera';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/**
 * FUT-6993's QrCamera through the PUBLISHED native build: `expo-camera`'s
 * `CameraView` under the aim frame and the veil. A container has no camera, so
 * the panes that show the look are inactive (the ground, the veil and the
 * frame, square for a QR and 5:2 for a barcode), and the active pane shows the
 * fault path: with no camera permission granted, `expo-camera` reports the
 * refusal and the pane hands up `denied`. The fault is drawn as a host draws
 * it, a notice in the pane's `children`, and cleared by the host when it stops
 * the camera; Stop then Start is the retry, which meets `denied` again and
 * reports it again. `camera.spec.ts` asserts both.
 */
export function CameraSection(): React.JSX.Element {
  const [active, setActive] = React.useState(true);
  const [fault, setFault] = React.useState<CameraFault | null>(null);
  const [faults, setFaults] = React.useState(0);
  const [reads, setReads] = React.useState<string[]>([]);
  const onFault = (next: CameraFault): void => {
    setFault(next);
    setFaults((count) => count + 1);
  };
  const toggle = (): void => {
    if (active) setFault(null);
    setActive((on) => !on);
  };
  return (
    <Section title="QrCamera" testID="section-qr-camera">
      <Box style={{ height: 280 }} testID="qr-camera-qr-host">
        <QrCamera active={false} onRead={() => undefined} dataTestId="qr-camera-qr" />
      </Box>
      <Box style={{ height: 200 }} testID="qr-camera-bar-host">
        <QrCamera active={false} formats={PRODUCT_CODE_FORMATS} onRead={() => undefined} found dataTestId="qr-camera-bar" />
      </Box>
      <Box style={{ height: 280 }} testID="qr-camera-live-host">
        <QrCamera
          active={active}
          onRead={(text) => setReads((seen) => [...seen, text])}
          onFault={onFault}
          onLive={(live) => live && setFault(null)}
          dataTestId="qr-camera-live"
        >
          <Box p={2}>
            <Text style={{ color: '#fff' }} testID="qr-camera-overlay">
              Point the camera at a code.
            </Text>
          </Box>
          {fault ? (
            <Box p={2} testID="qr-camera-fault-notice">
              <Text style={{ color: '#fff' }}>{`No picture: ${fault}. Stop, then Start to try again.`}</Text>
            </Box>
          ) : null}
        </QrCamera>
      </Box>
      <Button size="sm" onClick={toggle} testID="qr-camera-toggle">
        {active ? 'Stop' : 'Start'}
      </Button>
      <Text testID="qr-camera-fault">{`fault: ${fault ?? 'none'}`}</Text>
      <Text testID="qr-camera-faults">{`faults reported: ${faults}`}</Text>
      <Text testID="qr-camera-reads">{`reads: ${reads.length}`}</Text>
    </Section>
  );
}
