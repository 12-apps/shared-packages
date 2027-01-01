import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { BoxLink } from './BoxLink';
import { Alert } from '../../data-display/Alert';
import { RecordingRouter } from '../../navigation/Link/Link.stories.fixture';
import { InlineText } from '../../typography/InlineText';
import { Text } from '../../typography/Text';
import { Box } from '../Box';

const meta: Meta<typeof BoxLink> = {
  title: 'Layout/BoxLink',
  component: BoxLink,
  parameters: { layout: 'centered' },
  tags: ['autodocs'],
};

export default meta;
type Story = StoryObj;

/** With no props but its address it is the browser's own link; the text inside writes its own ink, under the browser's blue line. */
export const NoLookOfItsOwn: Story = {
  render: () => (
    <BoxLink href="#help">
      <Text>Help</Text>
    </BoxLink>
  ),
};

/** The look is the caller's, by `Box`'s props: a row and a card that are links. */
export const DrawnByTheBoxProps: Story = {
  render: () => (
    <RecordingRouter>
      <Box gap={1}>
        <BoxLink to="/orders/7" direction="row" gap={2} px={2} py={1} radius="md" bordered bg="paper" focusRing={{ width: 2 }}>
          <Text weight="bold">Order 7</Text>
          <Text>Table 4</Text>
        </BoxLink>
        <BoxLink to={{ search: 'tab=paid' }} p={2} radius="md" bg="selected" focusRing={{ width: 2 }}>
          <Text>Paid orders</Text>
        </BoxLink>
      </Box>
    </RecordingRouter>
  ),
};

/** `underline` says when the line shows. Left out, the platform's own. */
export const Underlined: Story = {
  render: () => (
    <Box gap={1}>
      <BoxLink href="#help">Left out</BoxLink>
      <BoxLink href="#help" underline="none">
        None
      </BoxLink>
      <BoxLink href="#help" underline="hover">
        Under a pointer
      </BoxLink>
      <BoxLink href="#help" underline="always">
        Always
      </BoxLink>
    </Box>
  ),
};

/** The web's `color` gives the anchor and its line an ink that holds in both modes: a named one, or the text's around it. */
export const UnderlinedInAnInk: Story = {
  tags: ['native-skip'],
  render: () => (
    <Box gap={1}>
      <BoxLink href="#help" underline="always" color="text.primary">
        Always, in the text ink
      </BoxLink>
      <BoxLink href="#help" underline="hover" color="primary.main">
        Under a pointer, in the brand
      </BoxLink>
      <Text color="secondary" as="div">
        Ask in <BoxLink href="#help" underline="always" color="inherit">the help page</BoxLink>.
      </Text>
    </Box>
  ),
};

/** `underline="soft"` with `color="inherit"`: the words in a notice's own ink, the line in the brand's colour at 40%. */
export const SoftInANotice: Story = {
  render: () => (
    <Alert variant="warning" animate={false} description="O fuso da loja não é conhecido.">
      <BoxLink href="#fuso" underline="soft" color="inherit" alignSelf="start">
        <InlineText weight="semibold">Abrir o fuso</InlineText>
      </BoxLink>
    </Alert>
  ),
};
