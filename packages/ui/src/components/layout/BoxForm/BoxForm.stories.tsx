import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { BoxForm } from './BoxForm';
import { Button } from '../../form/Button';
import { Text } from '../../typography/Text';
import { Box } from '../Box';
import { BoxButton } from '../BoxButton';
import { BoxInput } from '../BoxInput';

const meta: Meta<typeof BoxForm> = {
  title: 'Layout/BoxForm',
  component: BoxForm,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj<typeof meta>;

function PostalCodeDemo() {
  const [code, setCode] = React.useState('');
  const [sent, setSent] = React.useState('');
  return (
    <BoxForm
      aria-label="Postal code"
      noValidate
      gap={1.5}
      width={280}
      onSubmit={(event) => {
        event.preventDefault();
        setSent(code);
      }}
    >
      <Text weight="semibold">Postal code</Text>
      <BoxInput aria-label="Code" inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} p={1} bordered radius="md" bg="paper" />
      <Box direction="row" gap={1}>
        <BoxButton type="submit" px={2} py={1} radius="md" bg="selected" bordered>
          <Text>Save</Text>
        </BoxButton>
        <Button type="button" variant="text" onClick={() => setCode('')}>Clear</Button>
      </Box>
      <Text color="secondary">{sent === '' ? 'Nothing sent' : `Sent ${sent}`}</Text>
    </BoxForm>
  );
}

/** With a `gap` it lays its fields out as a `Stack`. */
export const FieldsInAColumn: Story = { render: () => <PostalCodeDemo /> };
