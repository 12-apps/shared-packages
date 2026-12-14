import * as React from 'react';

import { RadioGroup } from '../../form/RadioGroup';
import { Heading } from '../../typography/Heading';
import { Text } from '../../typography/Text';
import { Panel } from '../Panel';

/** A first-run step drawn in a `Panel`, at a given frame width, recording its submits. */
export function TillStep({ width, rows = 3 }: { width: number; rows?: number }) {
  const [value, setValue] = React.useState('r1');
  const [sent, setSent] = React.useState('nothing yet');
  return (
    <div style={{ width, height: 420, display: 'flex' }}>
      <Panel
        dataTestId="panel"
        title={
          <Heading level="h1" size="h3" weight="bold">
            Which till is this computer?
          </Heading>
        }
        hint={
          <Text variant="body" size="sm" color="secondary" as="p">
            Pick the till that stands next to this computer.
          </Text>
        }
        aside={<Text dataTestId="panel-sent">{`sent ${sent}`}</Text>}
        actions={[{ label: 'Back', onClick: () => setSent('back'), dataTestId: 'panel-back' }]}
        submit={{ label: `Use ${value}` }}
        onSubmit={() => setSent(value)}
      >
        <RadioGroup
          variant="rows"
          aria-label="Which till is this computer?"
          value={value}
          onChange={(_event, next) => setValue(next)}
          options={Array.from({ length: rows }, (_, i) => ({ value: `r${i + 1}`, label: `Till ${i + 1}`, description: 'no station yet' }))}
        />
      </Panel>
    </div>
  );
}
