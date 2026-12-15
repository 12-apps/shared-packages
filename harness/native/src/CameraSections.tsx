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
 * refusal and the pane hands up `denied`. `camera.spec.ts` asserts both.
 */
export function CameraSection(): React.JSX.Element {
  const [fault, setFault] = React.useState<CameraFault | null>(null);
  const [reads, setReads] = React.useState<string[]>([]);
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
          active
          onRead={(text) => setReads((seen) => [...seen, text])}
          onFault={setFault}
          dataTestId="qr-camera-live"
        >
          <Box p={2}>
            <Text style={{ color: '#fff' }} testID="qr-camera-overlay">
              Point the camera at a code.
            </Text>
          </Box>
        </QrCamera>
      </Box>
      <Text testID="qr-camera-fault">{`fault: ${fault ?? 'none'}`}</Text>
      <Text testID="qr-camera-reads">{`reads: ${reads.length}`}</Text>
    </Section>
  );
}
