import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { PRODUCT_CODE_FORMATS, QrCamera, type CameraFault } from '@12-apps/ui/media/QrCamera';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { Text } from '@12-apps/ui/typography/Text';
import { useMemo, useState } from 'react';

/**
 * FUT-6993's QrCamera through the PUBLISHED web build. `ui-qr-camera.spec.ts`
 * drives it with Chromium's fake camera playing a frame that holds a QR, so
 * the read is real (getUserMedia, the frame grab, the decoder chosen in the
 * browser); without a camera permission the same pane reports `denied`, and
 * with no camera at all `missing`. A fault is drawn as the host draws it, a
 * notice in the pane's `children`, and cleared by the host: on Stop, and when
 * frames come back. Stop then Start is the retry. The second pane is a 1D ask,
 * inactive: its 5:2 frame over the ground.
 *
 * `?mode=dark` wraps the page in the dark palette, so a run gate shoots both.
 */
function Camera() {
  const [active, setActive] = useState(true);
  const [live, setLive] = useState(false);
  const [fault, setFault] = useState<CameraFault | null>(null);
  const [faults, setFaults] = useState(0);
  const [read, setRead] = useState<string | null>(null);
  const onFault = (next: CameraFault) => {
    setFault(next);
    setFaults((count) => count + 1);
  };
  const onLive = (next: boolean) => {
    setLive(next);
    if (next) setFault(null);
  };
  const toggle = () => {
    if (active) setFault(null);
    setActive((on) => !on);
  };
  return (
    <Box gap={2} p={2} bg="default" dataTestId="ui-qr-camera-page">
      <Text variant="heading" size="lg">QR camera</Text>
      <Box height={360} maxWidth={640} dataTestId="qr-live-host">
        <QrCamera
          active={active}
          onRead={setRead}
          onFault={onFault}
          onLive={onLive}
          found={read !== null}
          dataTestId="qr-live"
        >
          <Box position="absolute" top={0} left={0} right={0} p={1.5} direction="row" justify="space-between" align="center">
            <Text size="sm" style={{ color: '#fff' }}>
              Point the camera at a code.
            </Text>
            <Button size="sm" variant="solid" onClick={toggle} dataTestId="qr-toggle">
              {active ? 'Stop' : 'Start'}
            </Button>
          </Box>
          {fault ? (
            <Box position="absolute" left={0} right={0} bottom={0} p={2} dataTestId="qr-fault-notice">
              <Text size="sm" style={{ color: '#fff' }}>
                {`No picture: ${fault}. Stop, then Start to try again.`}
              </Text>
            </Box>
          ) : null}
        </QrCamera>
      </Box>
      <Box direction="row" gap={2} wrap>
        <Text dataTestId="qr-state">{`live: ${live ? 'yes' : 'no'}`}</Text>
        <Text dataTestId="qr-fault">{`fault: ${fault ?? 'none'}`}</Text>
        <Text dataTestId="qr-faults">{`faults reported: ${faults}`}</Text>
        <Text dataTestId="qr-read">{`read: ${read ?? 'none'}`}</Text>
      </Box>
      <Box height={220} maxWidth={640} dataTestId="qr-bar-host">
        <QrCamera active={false} formats={PRODUCT_CODE_FORMATS} onRead={() => undefined} dataTestId="qr-bar" />
      </Box>
    </Box>
  );
}

export function UiQrCameraPage() {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(
    () => (dark ? createTheme({ palette: { mode: 'dark', primary: { main: '#818CF8' }, secondary: { main: '#A78BFA' } } }) : null),
    [dark],
  );
  return theme ? (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Camera />
    </ThemeProvider>
  ) : (
    <Camera />
  );
}
