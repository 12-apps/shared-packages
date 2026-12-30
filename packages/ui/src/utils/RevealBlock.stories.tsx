import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';

import { revealBlock } from './reveal-block';
import { Button } from '../components/form/Button';
import { Box } from '../components/layout/Box';
import { Stack } from '../components/layout/Stack';
import { Text } from '../components/typography/Text';

// `revealBlock` is web only, so the native Storybook leaves this out.
const meta: Meta = { title: 'Utils/revealBlock', tags: ['native-skip'] };

export default meta;
type Story = StoryObj;

/** The bar's height in px: `revealBlock` reads and writes device pixels. */
const BAR_PX = 48;

function LandDemo(): React.ReactElement {
  const section = React.useRef<HTMLDivElement>(null);
  return (
    <Stack gap={2}>
      <Button onClick={() => revealBlock(section.current, { align: 'start', gap: 0, topInset: BAR_PX })}>
        Land at the top
      </Button>
      <Button
        onClick={() =>
          revealBlock(section.current, {
            align: 'start',
            gap: 0,
            // The bar counts only when the landing is far enough down to show it.
            topInset: (blockTop) => (blockTop > BAR_PX * 3 ? BAR_PX : 0),
          })
        }
      >
        Land, asking how much is covered
      </Button>
      <div style={{ height: 240, overflowY: 'auto' }}>
        <div style={{ position: 'sticky', top: 0, height: BAR_PX }}>
          <Box bg="paper">
            <Text>A pinned bar</Text>
          </Box>
        </div>
        <div style={{ height: 160 }}>
          <Text>Before the section</Text>
        </div>
        <div ref={section} style={{ height: 120 }}>
          <Text>The section</Text>
        </div>
        <div style={{ height: 320 }}>
          <Text>After the section</Text>
        </div>
      </div>
    </Stack>
  );
}

export const LandAtTheTop: Story = { render: () => <LandDemo /> };
