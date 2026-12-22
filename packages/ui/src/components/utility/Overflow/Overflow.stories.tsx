import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';

import { splitToFit, useMeasuredWidth } from './index';
import { Chip } from '../../data-display/Chip';
import { Box } from '../../layout/Box';

const PARTS = ['Itens', 'Serviço', 'Gorjeta', 'Desconto', 'Entrega', 'Taxa'];
const PART_WIDTH = 96;
const MORE_WIDTH = 56;
const GAP = 8;

/**
 * One row that keeps what fits and counts the rest as "+N". The measured box
 * spreads `measureProps` and has no horizontal padding: native measures the
 * border box.
 */
function CollapsingRow() {
  const { width, measureProps } = useMeasuredWidth();
  const { inline, overflow } = splitToFit(PARTS, {
    widthOf: () => PART_WIDTH,
    keyOf: (part) => part,
    gap: GAP,
    available: width || Number.POSITIVE_INFINITY,
    overflowCost: MORE_WIDTH,
  });
  return (
    <Box {...measureProps} direction="row" gap={1} maxWidth={390}>
      {inline.map((part) => (
        <Box key={part} width={PART_WIDTH}>
          <Chip label={part} />
        </Box>
      ))}
      {overflow.length > 0 ? (
        <Box width={MORE_WIDTH}>
          <Chip label={`+${overflow.length}`} />
        </Box>
      ) : null}
    </Box>
  );
}

const meta: Meta<typeof CollapsingRow> = {
  title: 'Utility/Overflow',
  component: CollapsingRow,
  parameters: { layout: 'fullscreen' },
  tags: ['component:Overflow'],
};

export default meta;
type Story = StoryObj<typeof meta>;

/** Never wider than a phone, so the row collapses at any canvas width. */
export const CollapsesIntoMore: Story = {
  play: async ({ canvasElement }) => {
    await expect(await within(canvasElement).findByText(/^\+[1-9]$/)).toBeVisible();
  },
};
