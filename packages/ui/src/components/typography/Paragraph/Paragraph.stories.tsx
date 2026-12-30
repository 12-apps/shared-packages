import Box from '@mui/material/Box/index.js';
import Paper from '@mui/material/Paper/index.js';
import Stack from '@mui/material/Stack/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { Paragraph } from './Paragraph';
import { COLOR_VALUES, SIZE_VALUES } from '../../../tokens/scales';

const meta: Meta<typeof Paragraph> = {
  title: 'Typography/Paragraph',
  component: Paragraph,
  parameters: {
    layout: 'padded',
    docs: {
      description: {
        component:
          'A semantic paragraph component with multiple visual variants for different content contexts. Features lead text styling, muted text, small text, and configurable sizing options.',
      },
    },
  },
  tags: ['autodocs', 'component:Paragraph'],
  argTypes: {
    variant: {
      control: { type: 'select' },
      options: ['default', 'lead', 'muted', 'small'],
      description: 'Paragraph style variant',
    },
    color: {
      control: { type: 'select' },
      options: COLOR_VALUES,
      description: 'Theme color',
    },
    size: {
      control: { type: 'select' },
      options: SIZE_VALUES,
      description: 'Size variant',
    },
  },
};

export default meta;
type Story = StoryObj<typeof meta>;

const sampleText = `Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.`;

const longText = `Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum. Sed ut perspiciatis unde omnis iste natus error sit voluptatem accusantium doloremque laudantium, totam rem aperiam, eaque ipsa quae ab illo inventore veritatis et quasi architecto beatae vitae dicta sunt explicabo.`;

export const Default: Story = {
  args: {
    children: sampleText,
  },
};

export const AllVariants: Story = {
  render: () => (
    <Stack spacing={3}>
      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Default Paragraph</h4>
          <Paragraph variant="default">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Lead Paragraph</h4>
          <Paragraph variant="lead">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Small Paragraph</h4>
          <Paragraph variant="small">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Muted Paragraph</h4>
          <Paragraph variant="muted">{sampleText}</Paragraph>
        </Paper>
      </Box>
    </Stack>
  ),
};

export const AllSizes: Story = {
  render: () => (
    <Stack spacing={3}>
      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Extra Small (xs)</h4>
          <Paragraph size="xs">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Small (sm)</h4>
          <Paragraph size="sm">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Medium (md) - Default</h4>
          <Paragraph size="md">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Large (lg)</h4>
          <Paragraph size="lg">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Extra Large (xl)</h4>
          <Paragraph size="xl">{sampleText}</Paragraph>
        </Paper>
      </Box>
    </Stack>
  ),
};

export const AllStates: Story = {
  render: () => (
    <Stack spacing={3}>
      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Neutral (default)</h4>
          <Paragraph color="neutral">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Primary Color</h4>
          <Paragraph color="primary">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Secondary Color</h4>
          <Paragraph color="secondary">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Success Color</h4>
          <Paragraph color="success">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Warning Color</h4>
          <Paragraph color="warning">{sampleText}</Paragraph>
        </Paper>
      </Box>

      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Danger Color</h4>
          <Paragraph color="danger">{sampleText}</Paragraph>
        </Paper>
      </Box>
    </Stack>
  ),
};

export const InteractiveStates: Story = {
  render: () => (
    <Stack spacing={3}>
      <Box>
        <Paper sx={{ p: 3 }}>
          <h3>Article Example</h3>
          <Paragraph variant="lead" size="lg" color="primary">
            This is a lead paragraph with large size and primary color. It's designed to grab
            attention and introduce the main content.
          </Paragraph>

          <Paragraph>
            This is a regular paragraph that follows the lead paragraph. It uses default styling for
            comfortable reading.
          </Paragraph>

          <Paragraph variant="small" color="secondary">
            This is a small paragraph with secondary color, often used for additional information or
            footnotes.
          </Paragraph>

          <Paragraph variant="muted">
            This is a muted paragraph that provides supplementary information without competing for
            attention.
          </Paragraph>
        </Paper>
      </Box>
    </Stack>
  ),
};

export const Responsive: Story = {
  render: () => (
    <Stack spacing={3}>
      <Box>
        <Paper sx={{ p: 2 }}>
          <h4>Responsive Behavior</h4>
          <Paragraph
            style={{
              fontSize: 'clamp(14px, 2.5vw, 18px)',
              lineHeight: 1.6,
            }}
          >
            This paragraph adjusts its font size and line height based on screen size for optimal
            readability across devices.
          </Paragraph>
        </Paper>
      </Box>
    </Stack>
  ),
};

// Additional helpful stories
export const LongContent: Story = {
  render: () => (
    <Stack spacing={3}>
      <Box>
        <Paper sx={{ p: 3 }}>
          <h4>Long Content Handling</h4>
          <Paragraph variant="lead">{longText}</Paragraph>

          <Paragraph>{longText}</Paragraph>

          <Paragraph variant="small">{longText}</Paragraph>
        </Paper>
      </Box>
    </Stack>
  ),
};

/** An address someone typed, in a narrow column: it breaks instead of leaving the box. */
export const LongWord: Story = {
  render: () => (
    <Box sx={{ width: 220 }}>
      <Paper sx={{ p: 2 }}>
        <Paragraph wrapAnywhere>
          Enviamos um link para uma.pessoa.com.nome.comprido@empresa-de-exemplo.com.br
        </Paragraph>
      </Paper>
    </Box>
  ),
};

export const WithCustomStyling: Story = {
  render: () => (
    <Stack spacing={3}>
      <Box>
        <Paper sx={{ p: 3 }}>
          <h4>Custom Styling Examples</h4>
          <Paragraph
            variant="lead"
            style={{
              textAlign: 'center',
              background: 'linear-gradient(45deg, #FE6B8B 30%, #FF8E53 90%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            This paragraph demonstrates custom styling with gradient text and center alignment.
          </Paragraph>

          <Paragraph
            style={{
              border: '1px solid',
              borderColor: 'rgba(0, 0, 0, 0.12)',
              borderRadius: 16,
              padding: 16,
              backgroundColor: '#fafafa',
            }}
          >
            This paragraph has a custom border and background, making it stand out from the rest of
            the content.
          </Paragraph>
        </Paper>
      </Box>
    </Stack>
  ),
};
