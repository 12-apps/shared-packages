import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { BoxForm } from '@12-apps/ui/layout/BoxForm';
import { BoxImage } from '@12-apps/ui/layout/BoxImage';
import { BoxInput } from '@12-apps/ui/layout/BoxInput';
import { Text } from '@12-apps/ui/typography/Text';
import * as React from 'react';

import { Section } from './Section';

/**
 * FUT-7895: the element boxes through the PUBLISHED native build: a
 * `Pressable`, a `View` whose `onSubmit` its submitting button runs, a
 * `TextInput` and an `Image`, laid out by the same props as the web's.
 */
const PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60"><rect width="80" height="60" fill="#f59e0b"/><circle cx="40" cy="30" r="20" fill="#b45309"/></svg>',
)}`;
const DAYS = ['Mon', 'Tue', 'Wed'];

export function ElementBoxesSection(): React.JSX.Element {
  const [day, setDay] = React.useState('Mon');
  const [code, setCode] = React.useState('');
  const [sent, setSent] = React.useState('Nothing sent');
  return (
    <Section title="Element boxes" testID="section-element-boxes">
      <BoxImage src={PICTURE} alt="A pizza" width={80} height={60} radius="lg" testID="element-image" />
      <BoxForm
        aria-label="Postal code"
        noValidate
        gap={1.5}
        maxWidth={320}
        onSubmit={(event) => {
          event.preventDefault();
          setSent(`Sent ${code} on ${day}`);
        }}
        testID="element-form"
      >
        <Box direction="row" gap={1}>
          {DAYS.map((name) => (
            <BoxButton
              key={name}
              type="button"
              aria-pressed={day === name}
              disabled={name === 'Wed'}
              onClick={() => setDay(name)}
              px={2}
              py={1}
              radius="md"
              bordered
              borderColor={day === name ? 'primary' : 'divider'}
              bg={day === name ? 'selected' : 'paper'}
              testID={`element-day-${name}`}
            >
              <Text color={name === 'Wed' ? 'secondary' : undefined}>{name}</Text>
            </BoxButton>
          ))}
        </Box>
        <BoxInput
          aria-label="Code"
          type="tel"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          p={1}
          bordered
          radius="md"
          bg="paper"
          testID="element-input"
        />
        <BoxButton type="submit" p={1} radius="md" bordered bg="selected" align="center" testID="element-submit">
          <Text>Save</Text>
        </BoxButton>
      </BoxForm>
      <Text testID="element-sent">{sent}</Text>
    </Section>
  );
}
