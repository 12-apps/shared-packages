import Box from '@mui/material/Box/index.js';
import { useTheme, type Theme } from '@mui/material/styles/index.js';

import {
  DESCRIPTION_ITEM_TEST_ID,
  type DescriptionItemAlign,
  type DescriptionItemBaseProps,
} from './DescriptionItem.base';
import { DESCRIPTION_ITEM_LABEL_GAP, DESCRIPTION_ITEM_ROW_GAP, FLEX_ALIGN } from './DescriptionItem.metrics';
import { rem } from '../../../tokens/relative';
import { Text } from '../../typography/Text/Text';
import { ownWords } from '../../../platform/words-around';

export interface DescriptionItemProps extends DescriptionItemBaseProps {
  /**
   * Optional CSS class name
   */
  className?: string;
}

/**
 * DescriptionItem - A label-value pair component for displaying read-only information
 *
 * Used for displaying structured metadata, properties, or descriptive information
 * in a consistent vertical layout with a label above the value.
 *
 * @example
 * ```tsx
 * <DescriptionItem
 *   label="Incident ID"
 *   value="INC-12345"
 * />
 * ```
 *
 * @example
 * ```tsx
 * <DescriptionItem
 *   label="Status"
 *   value={<Chip label="Active" color="success" />}
 * />
 * ```
 */
// Vertical stacks the label above the value; horizontal sets them side by side
// with the label sized to its content.
const containerSx = (isHorizontal: boolean, align: DescriptionItemAlign) => ({
  display: 'flex',
  flexDirection: isHorizontal ? ('row' as const) : ('column' as const),
  alignItems: isHorizontal ? 'center' : FLEX_ALIGN[align],
  gap: isHorizontal ? DESCRIPTION_ITEM_ROW_GAP : 0,
  // `alignItems` places the two boxes; `textAlign` handles a label or value
  // that WRAPS, whose second line would otherwise fall back to flush-left
  // inside a box the alignment had already centred.
  textAlign: align,
});

const labelStyle = (theme: Theme, isHorizontal: boolean) => ({
  textTransform: 'uppercase' as const,
  marginBottom: isHorizontal ? 0 : rem(theme, DESCRIPTION_ITEM_LABEL_GAP),
  minWidth: isHorizontal ? ('fit-content' as const) : undefined,
  flexShrink: isHorizontal ? 0 : undefined,
});

const makeTestId =
  (dataTestId?: string) =>
  (suffix: string): string =>
    `${dataTestId || DESCRIPTION_ITEM_TEST_ID}-${suffix}`;

export const DescriptionItem: React.FC<DescriptionItemProps> = ({
  label,
  value,
  orientation = 'vertical',
  align = 'start',
  className,
  'data-testid': dataTestId,
}) => {
  const theme = useTheme();
  const isHorizontal = orientation === 'horizontal';
  const testId = makeTestId(dataTestId);

  return ownWords(
    <Box
      className={className}
      sx={containerSx(isHorizontal, align)}
      data-testid={dataTestId || DESCRIPTION_ITEM_TEST_ID}
    >
      <Text
        variant="caption"
        size="xs"
        color="secondary"
        // Unfaded: the caption's dimming takes the secondary colour under 4.5:1.
        fade={false}
        style={labelStyle(theme, isHorizontal)}
        data-testid={testId('label')}
      >
        {label}
      </Text>
      <Box data-testid={testId('value')}>
        {/* Plain text gets the component's own typography; anything else is
            rendered as given. */}
        {typeof value === 'string' || typeof value === 'number' ? (
          <Text variant="body" size="sm" weight="semibold">
            {value}
          </Text>
        ) : (
          value
        )}
      </Box>
    </Box>
  );
};

DescriptionItem.displayName = 'DescriptionItem';
