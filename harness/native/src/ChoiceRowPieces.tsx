import { Icon } from '@12-apps/ui/icons';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { ChoiceRow } from '@12-apps/ui/layout/ChoiceRow';
import { RowButton } from '@12-apps/ui/layout/RowButton';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';
import { View } from 'react-native';

/** Two short labels that fit, and two long ones that do not. */
function FirstPairs(): React.JSX.Element {
  return (
    <>
      <ChoiceRow label="Receipt" maxWidth={480} dataTestId="choice-short">
        <Button variant="outline" testID="choice-short-a">Print</Button>
        <Button testID="choice-short-b">Send</Button>
      </ChoiceRow>
      <Box maxWidth={320}>
        <ChoiceRow label="Charge" dataTestId="choice-long">
          <Button variant="outline" icon={<Icon name="PrintOutlined" />} testID="choice-long-a">Print the customer copy</Button>
          <Button testID="choice-long-b">Continue without printing</Button>
        </ChoiceRow>
      </Box>
    </>
  );
}

/** Options whose own words change when they are pressed. */
function ChangingPairs(): React.JSX.Element {
  const [long, setLong] = React.useState(false);
  const [offer, setOffer] = React.useState(false);
  return (
    <>
      <Box maxWidth={320}>
        <ChoiceRow dataTestId="choice-changed">
          <Button testID="choice-changed-a" onPress={() => setLong((was) => !was)}>{long ? 'Take the whole payment again' : 'Again'}</Button>
          <Button variant="outline" testID="choice-changed-b">Back</Button>
        </ChoiceRow>
      </Box>
      <Box maxWidth={320}>
        <ChoiceRow label="Address" dataTestId="choice-cards">
          <RowButton aria-label="Home" bordered p={1} onClick={() => setOffer((was) => !was)} testID="choice-cards-a">
            <Text>Home</Text>
            {offer ? <Text>Only until the end of today</Text> : null}
            <Text>Home address</Text>
          </RowButton>
          <RowButton aria-label="Work" bordered p={1} onClick={() => undefined} testID="choice-cards-b">
            <Text>Work</Text>
            <Text>Work address</Text>
          </RowButton>
        </ChoiceRow>
      </Box>
    </>
  );
}

/**
 * A row's room, which prints the last width its own layout event told it. The
 * row's event is sent before its room's, so once the room prints a width, the
 * row has answered for that width.
 */
function EdgeRoom({ testID, children }: { testID: string; children: React.ReactNode }): React.JSX.Element {
  const [told, setTold] = React.useState<number | null>(null);
  return (
    <View testID={testID} onLayout={(event) => setTold(event.nativeEvent.layout.width)}>
      {children}
      <Text testID={`${testID}-told`}>{String(told)}</Text>
    </View>
  );
}

/**
 * The pairs `choice-row.spec.ts` lays out at every width around the one where they stop fitting.
 * The spec reads them alone, at `?view=choice-edge`.
 */
export function EdgePairs(): React.JSX.Element {
  return (
    <>
      <EdgeRoom testID="choice-edge-buttons-room">
        <ChoiceRow dataTestId="choice-edge-buttons">
          <Button testID="choice-edge-buttons-a">Cobrar agora</Button>
          <Button variant="outline" testID="choice-edge-buttons-b">Cobrar depois</Button>
        </ChoiceRow>
      </EdgeRoom>
      <EdgeRoom testID="choice-edge-cards-room">
        <ChoiceRow dataTestId="choice-edge-cards">
          <RowButton aria-label="Casa" bordered p={2} onClick={() => undefined} testID="choice-edge-cards-a"><Text>Casa</Text></RowButton>
          <RowButton aria-label="Trabalho agora" bordered p={2} onClick={() => undefined} testID="choice-edge-cards-b">
            <Text>Trabalho agora</Text>
          </RowButton>
        </ChoiceRow>
      </EdgeRoom>
    </>
  );
}

/** Options that fill their place. */
function FullWidthPairs(): React.JSX.Element {
  return (
    <>
      <Box maxWidth={320}>
        <ChoiceRow dataTestId="choice-full">
          <Button fullWidth testID="choice-full-a">Print</Button>
          <Button fullWidth variant="outline" testID="choice-full-b">Send</Button>
        </ChoiceRow>
      </Box>
      <Box maxWidth={320}>
        <ChoiceRow dataTestId="choice-full-long">
          <Button fullWidth testID="choice-full-long-a">Print the customer copy</Button>
          <Button fullWidth variant="outline" testID="choice-full-long-b">Send</Button>
        </ChoiceRow>
      </Box>
    </>
  );
}

/** An option that shows progress, whose words the other option changes. */
function ProgressPair(): React.JSX.Element {
  const [sending, setSending] = React.useState(false);
  return (
    <Box maxWidth={320}>
      <ChoiceRow dataTestId="choice-progress">
        <Button progress={{ fraction: sending ? 0.5 : null, label: sending ? 'Sending the photo, about 5 s' : 'Sending' }} testID="choice-progress-a">
          Publish
        </Button>
        <Button variant="outline" onPress={() => setSending((was) => !was)} testID="choice-progress-b">Back</Button>
      </ChoiceRow>
    </Box>
  );
}

/** A row beside a button, a row of one and a row of three. */
function OtherRows(): React.JSX.Element {
  return (
    <>
      <Box direction="row" gap={1} maxWidth={480} testID="choice-beside-room">
        <Box flex={1}>
          <ChoiceRow dataTestId="choice-beside">
            <Button testID="choice-beside-a">Print</Button>
            <Button variant="outline" testID="choice-beside-b">Send it later</Button>
          </ChoiceRow>
        </Box>
        <Button fullWidth testID="choice-beside-next">Continue</Button>
      </Box>
      <ChoiceRow maxWidth={480} dataTestId="choice-one">
        <Button testID="choice-one-a">Continue</Button>
      </ChoiceRow>
      <Box maxWidth={320}>
        <ChoiceRow label="Way to pay" dataTestId="choice-three">
          <Button variant="outline" labelAlign="start" icon={<Icon name="CreditScoreOutlined" />} testID="choice-three-a">Credit</Button>
          <Button variant="outline" labelAlign="start" testID="choice-three-b">
            A meal voucher whose name is far too long to stay on one line of this narrow row
          </Button>
          <RowButton aria-label="Pay in cash" onClick={() => undefined} testID="choice-three-c"><Text>Cash</Text></RowButton>
        </ChoiceRow>
      </Box>
    </>
  );
}

/**
 * FUT-7948's `ChoiceRow` through the PUBLISHED native build.
 * `choice-row.spec.ts` measures where its options land.
 */
export function ChoiceRowPieces(): React.JSX.Element {
  return (
    <Box gap={2} testID="choice-pieces">
      <FirstPairs />
      <ChangingPairs />
      <EdgePairs />
      <FullWidthPairs />
      <ProgressPair />
      <OtherRows />
    </Box>
  );
}
