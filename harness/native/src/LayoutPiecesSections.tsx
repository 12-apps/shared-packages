import { Icon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { Columns } from '@12-apps/ui/layout/Columns';
import { List } from '@12-apps/ui/layout/List';
import { Stack } from '@12-apps/ui/layout/Stack';
import { TargetCard } from '@12-apps/ui/layout/TargetCard';
import { useBreakpointDown, useBreakpointUp, useCoarsePointer } from '@12-apps/ui/provider';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/**
 * FUT-6991's layout pieces through the PUBLISHED native build: the breakpoint
 * hooks, Columns by its own width, Box placement and borders, Text's line
 * props and the device glyphs. `layout-pieces.spec.ts` measures them at a
 * phone and a computer width, light and dark.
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

function BreakpointReadout(): React.JSX.Element {
  const phone = useBreakpointDown('sm');
  const desktop = useBreakpointUp('md');
  const touch = useCoarsePointer();
  return (
    <Stack direction="row" gap={2} testID="pieces-breakpoints">
      <Text testID="pieces-down-sm">{`down sm: ${phone ? 'yes' : 'no'}`}</Text>
      <Text testID="pieces-up-md">{`up md: ${desktop ? 'yes' : 'no'}`}</Text>
      <Text testID="pieces-coarse">{`coarse pointer: ${touch ? 'yes' : 'no'}`}</Text>
    </Stack>
  );
}

/** FUT-7062: a press anywhere on the card is the heading's button's press. */
function Target(): React.JSX.Element {
  const [presses, setPresses] = React.useState(0);
  return (
    <TargetCard heading="Printers" onClick={() => setPresses((count) => count + 1)} testID="pieces-target">
      <Text testID="pieces-target-presses">{`Opened ${presses} times`}</Text>
    </TargetCard>
  );
}

/** FUT-7069: rows with and without the optional cells share the list's columns. */
function Downloads(): React.JSX.Element {
  return (
    <List columns={{ tracks: [1, 'auto', 'auto'], from: 640, gap: 2 }} aria-label="Downloads" testID="pieces-list">
      <List.Item py={1}>
        <List.Cell column={1}><Text>Desktop app</Text></List.Cell>
        <List.Cell column={2} testID="pieces-list-get-a"><Text>Get</Text></List.Cell>
        <List.Cell column={3} testID="pieces-list-link-a"><Text>Copy</Text></List.Cell>
      </List.Item>
      <List.Item py={1} bordered="top">
        <List.Cell column={1}><Text>Phone app</Text></List.Cell>
        <List.Cell column={2} testID="pieces-list-get-b"><Text>Open the store</Text></List.Cell>
      </List.Item>
      <List.Item py={1} bordered="top">
        <List.Cell column={1} testID="pieces-list-name-c"><Text>Printer driver</Text></List.Cell>
        <List.Cell column={3} testID="pieces-list-link-c"><Text>Copy the address</Text></List.Cell>
      </List.Item>
    </List>
  );
}

function Card({ title, testID }: { title: string; testID: string }): React.JSX.Element {
  return (
    <Box bordered radius="lg" bg="paper" px={2} py={1.75} gap={1} minWidth={0} testID={testID}>
      <Text weight="semibold">{title}</Text>
      <Text color="secondary" size="sm">
        Two cards that stack below 760px of their own box.
      </Text>
    </Box>
  );
}

export function LayoutPiecesSection(): React.JSX.Element {
  return (
    <Section title="Layout pieces" testID="section-layout-pieces">
      <BreakpointReadout />
      <Box maxWidth={240}>
        <Text balance testID="pieces-balanced">A heading long enough to wrap over two even lines</Text>
      </Box>
      <Columns columns={[3, 2]} from={760} gap={2} align="start" testID="pieces-columns">
        <Card title="Install the device" testID="pieces-col-a" />
        <Card title="Waiting devices" testID="pieces-col-b" />
      </Columns>
      <Box align="center" testID="pieces-centred-host">
        <Columns columns={[1, 1]} from={500} gap={1} testID="pieces-centred">
          <Card title="Centred A" testID="pieces-centred-a" />
          <Card title="Centred B" testID="pieces-centred-b" />
          <Card title="Centred C" testID="pieces-centred-c" />
        </Columns>
      </Box>
      <Stack direction="row" gap={1} testID="pieces-row-host">
        <Text testID="pieces-row-label">Beside</Text>
        <Columns columns={[1, 1]} from={500} gap={1} testID="pieces-row">
          <Card title="Row A" testID="pieces-row-a" />
          <Card title="Row B" testID="pieces-row-b" />
        </Columns>
      </Stack>
      <Box align="center" testID="pieces-cmax-host">
        <Box maxWidth={400} testID="pieces-cmax-pane">
          <Columns columns={[1, 1]} from={300} gap={1} testID="pieces-cmax">
            <Card title="Max A" testID="pieces-cmax-a" />
            <Card title="Max B" testID="pieces-cmax-b" />
          </Columns>
        </Box>
        <Box width="100%" maxWidth={400} testID="pieces-cfull-pane">
          <Columns columns={[1, 1]} from={300} gap={1} testID="pieces-cfull">
            <Card title="Full A" testID="pieces-cfull-a" />
            <Card title="Full B" testID="pieces-cfull-b" />
          </Columns>
        </Box>
      </Box>
      <Box align="center" testID="pieces-cexact-host">
        <Box maxWidth={400} testID="pieces-cexact-pane">
          <Columns columns={[1, 1]} from={400} gap={1} testID="pieces-cexact">
            <Card title="Exact A: a title long enough to pass the pane's 400px cap on one line" testID="pieces-cexact-a" />
            <Card title="Exact B: a title long enough to pass the pane's 400px cap on one line" testID="pieces-cexact-b" />
          </Columns>
        </Box>
      </Box>
      <Box position="relative" overflow="hidden" height={160} maxWidth={320} radius="lg" bg="neutral" testID="pieces-pane">
        <Box position="absolute" top={0} left={0} right={0} zIndex={2} p={1} bg="paper" testID="pieces-bar">
          <Text size="sm">Bar over the camera</Text>
        </Box>
        <Box position="absolute" inset={0} top={40} align="center" justify="center" testID="pieces-fill">
          <Box width={80} aspectRatio={1} radius="lg" bordered borderColor="primary" testID="pieces-reticle" />
        </Box>
      </Box>
      <Box bordered="bottom" borderColor="divider" pb={1} testID="pieces-edge">
        <Text variant="heading" size="xl" weight="bold" noWrap tabularNums tracking={0.08} testID="pieces-code">
          483 920
        </Text>
      </Box>
      <Target />
      <Downloads />
      <Stack direction="row" gap={1.5} wrap testID="pieces-glyphs">
        {DEVICE_GLYPHS.map((name) => (
          <Icon key={name} name={name} size="lg" label={name} testID={`pieces-glyph-${name}`} />
        ))}
      </Stack>
    </Section>
  );
}
