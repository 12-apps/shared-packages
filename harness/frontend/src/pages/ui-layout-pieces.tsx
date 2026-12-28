import { Icon } from '@12-apps/ui/icons';
import LockOpenOutlined from '@12-apps/ui/icons/glyphs/LockOpenOutlined';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { Columns } from '@12-apps/ui/layout/Columns';
import { List } from '@12-apps/ui/layout/List';
import { Stack } from '@12-apps/ui/layout/Stack';
import { TargetCard } from '@12-apps/ui/layout/TargetCard';
import CssBaseline from '@12-apps/ui/mui/CssBaseline';
import { ThemeProvider, createTheme } from '@12-apps/ui/mui/styles';
import { Link, NavigationProvider, type NavigationBinding } from '@12-apps/ui/navigation/Link';
import { useBreakpointDown, useBreakpointUp, useCoarsePointer, useUiColor } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';
import { useMemo, useState } from 'react';

/**
 * FUT-6991's layout pieces through the PUBLISHED web build: the breakpoint
 * hooks, Columns by its own width, Box placement and borders, Text's line
 * props and the device glyphs. The native harness renders the same pieces
 * from the native build; `ui-layout-pieces.spec.ts` measures this one.
 *
 * `?mode=dark` in the hash's query wraps the page in the dark palette, the way
 * a host's own theme switch would, so a run gate can shoot both modes.
 */
const DEVICE_GLYPHS = [
  'TvOutlined',
  'ScaleOutlined',
  'PrintOutlined',
  'CreditScoreOutlined',
  'LocalAtmOutlined',
  'DeliveryDiningOutlined',
  'LocalDiningOutlined',
  'LockOutlined',
] as const;

function BreakpointReadout() {
  const phone = useBreakpointDown('sm');
  const desktop = useBreakpointUp('md');
  const touch = useCoarsePointer();
  return (
    <Stack direction="row" gap={2} dataTestId="pieces-breakpoints">
      <Text dataTestId="pieces-down-sm">{`down sm: ${phone ? 'yes' : 'no'}`}</Text>
      <Text dataTestId="pieces-up-md">{`up md: ${desktop ? 'yes' : 'no'}`}</Text>
      <Text dataTestId="pieces-coarse">{`coarse pointer: ${touch ? 'yes' : 'no'}`}</Text>
    </Stack>
  );
}

/** FUT-8337: one palette colour as a value, the mode's own primary. */
function ColourReadout() {
  return <Text dataTestId="pieces-ui-color">{`primary: ${useUiColor('primary.main')}`}</Text>;
}

/** FUT-7062: a press anywhere on the card is the heading's button's press. */
function Target() {
  const [presses, setPresses] = useState(0);
  return (
    <TargetCard heading="Printers" onClick={() => setPresses((count) => count + 1)} dataTestId="pieces-target">
      <Text dataTestId="pieces-target-presses">{`Opened ${presses} times`}</Text>
    </TargetCard>
  );
}

/** FUT-7069: rows with and without the optional cells share the list's columns. */
function Downloads() {
  return (
    <List columns={{ tracks: [1, 'auto', 'auto'], from: 640, gap: 2 }} aria-label="Downloads" dataTestId="pieces-list">
      <List.Item py={1}>
        <List.Cell column={1}><Text>Desktop app</Text></List.Cell>
        <List.Cell column={2} dataTestId="pieces-list-get-a"><Text>Get</Text></List.Cell>
        <List.Cell column={3} dataTestId="pieces-list-link-a"><Text>Copy</Text></List.Cell>
      </List.Item>
      <List.Item py={1} bordered="top">
        <List.Cell column={1}><Text>Phone app</Text></List.Cell>
        <List.Cell column={2} dataTestId="pieces-list-get-b"><Text>Open the store</Text></List.Cell>
      </List.Item>
      <List.Item py={1} bordered="top">
        <List.Cell column={1} dataTestId="pieces-list-name-c"><Text>Printer driver</Text></List.Cell>
        <List.Cell column={3} dataTestId="pieces-list-link-c"><Text>Copy the address</Text></List.Cell>
      </List.Item>
    </List>
  );
}

function Card({ title, testId }: { title: string; testId: string }) {
  return (
    <Box bordered radius="lg" bg="paper" px={2} py={1.75} gap={1} minWidth={0} dataTestId={testId}>
      <Text weight="semibold">{title}</Text>
      <Text color="secondary" size="sm">
        Two cards that stack below 760px of their own box.
      </Text>
    </Box>
  );
}

/** A router that goes nowhere: the link here is measured, not followed. */
const ROUTER: NavigationBinding = {
  useNavigate: () => () => undefined,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
};

/** An action closing a sentence, a tile's number, and a text link a finger can press. */
function SentencePieces() {
  return (
    <NavigationProvider binding={ROUTER}>
      <List bullets gap={0.5} dataTestId="pieces-bullets">
        <List.Item dataTestId="pieces-bullet-row">
          <Text dataTestId="pieces-sentence">The printer is offline. </Text>
          <Button variant="text" size="sm" underline inline dataTestId="pieces-inline">Reconnect it</Button>
        </List.Item>
        <List.Item>
          <Text>Two screens wait for a name.</Text>
        </List.Item>
      </List>
      <Text variant="figure" dataTestId="pieces-figure">12</Text>
      <Stack direction="row" gap={3} dataTestId="pieces-links">
        <Link to="/a" dataTestId="pieces-link">Plain link</Link>
        <Link to="/b" minTapHeight={40} dataTestId="pieces-link-tall">Tall link</Link>
      </Stack>
    </NavigationProvider>
  );
}

function Pieces() {
  return (
    <Box gap={3} p={2} bg="default" dataTestId="ui-layout-pieces-page">
      <Text variant="heading" size="lg">Layout pieces</Text>
      <BreakpointReadout />
      <ColourReadout />
      <Box maxWidth={240}>
        <Text balance dataTestId="pieces-balanced">A heading long enough to wrap over two even lines</Text>
      </Box>
      <SentencePieces />
      <Columns columns={[3, 2]} from={760} gap={2} align="start" dataTestId="pieces-columns">
        <Card title="Install the device" testId="pieces-col-a" />
        <Card title="Waiting devices" testId="pieces-col-b" />
      </Columns>
      <Box align="center" dataTestId="pieces-centred-host">
        <Columns columns={[1, 1]} from={500} gap={1} dataTestId="pieces-centred">
          <Card title="Centred A" testId="pieces-centred-a" />
          <Card title="Centred B" testId="pieces-centred-b" />
          <Card title="Centred C" testId="pieces-centred-c" />
        </Columns>
      </Box>
      <Stack direction="row" gap={1} dataTestId="pieces-row-host">
        <Text dataTestId="pieces-row-label">Beside</Text>
        <Columns columns={[1, 1]} from={500} gap={1} dataTestId="pieces-row">
          <Card title="Row A" testId="pieces-row-a" />
          <Card title="Row B" testId="pieces-row-b" />
        </Columns>
      </Stack>
      <Box align="center" dataTestId="pieces-cmax-host">
        <Box maxWidth={400} dataTestId="pieces-cmax-pane">
          <Columns columns={[1, 1]} from={300} gap={1} dataTestId="pieces-cmax">
            <Card title="Max A" testId="pieces-cmax-a" />
            <Card title="Max B" testId="pieces-cmax-b" />
          </Columns>
        </Box>
        <Box width="100%" maxWidth={400} dataTestId="pieces-cfull-pane">
          <Columns columns={[1, 1]} from={300} gap={1} dataTestId="pieces-cfull">
            <Card title="Full A" testId="pieces-cfull-a" />
            <Card title="Full B" testId="pieces-cfull-b" />
          </Columns>
        </Box>
      </Box>
      <Box align="center" dataTestId="pieces-cexact-host">
        <Box maxWidth={400} dataTestId="pieces-cexact-pane">
          <Columns columns={[1, 1]} from={400} gap={1} dataTestId="pieces-cexact">
            <Card title="Exact A: a title long enough to pass the pane's 400px cap on one line" testId="pieces-cexact-a" />
            <Card title="Exact B: a title long enough to pass the pane's 400px cap on one line" testId="pieces-cexact-b" />
          </Columns>
        </Box>
      </Box>
      <Box position="relative" overflow="hidden" height={160} maxWidth={320} radius="lg" bg="neutral" dataTestId="pieces-pane">
        <Box position="absolute" top={0} left={0} right={0} zIndex={2} p={1} bg="paper" dataTestId="pieces-bar">
          <Text size="sm">Bar over the camera</Text>
        </Box>
        <Box position="absolute" inset={0} top={40} align="center" justify="center" dataTestId="pieces-fill">
          <Box width={80} aspectRatio={1} radius="lg" bordered borderColor="primary" dataTestId="pieces-reticle" />
        </Box>
      </Box>
      <Box bordered="bottom" borderColor="divider" pb={1} dataTestId="pieces-edge">
        <Text variant="heading" size="xl" weight="bold" noWrap tabularNums tracking={0.08} dataTestId="pieces-code">
          483 920
        </Text>
      </Box>
      <Target />
      <Downloads />
      <Stack direction="row" gap={1.5} wrap dataTestId="pieces-glyphs">
        {DEVICE_GLYPHS.map((name) => (
          <Icon key={name} name={name} size="lg" label={name} dataTestId={`pieces-glyph-${name}`} />
        ))}
        <Icon glyph={LockOpenOutlined} size="lg" label="LockOpenOutlined" dataTestId="pieces-glyph-LockOpenOutlined" />
      </Stack>
    </Box>
  );
}

export function UiLayoutPiecesPage() {
  const dark = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('mode') === 'dark';
  const theme = useMemo(
    () => (dark ? createTheme({ palette: { mode: 'dark', primary: { main: '#818CF8' }, secondary: { main: '#A78BFA' } } }) : null),
    [dark],
  );
  return theme ? (
    <ThemeProvider theme={theme}>
      {/* A host sets the body colour; icons paint in currentColor. */}
      <CssBaseline />
      <Pieces />
    </ThemeProvider>
  ) : (
    <Pieces />
  );
}
