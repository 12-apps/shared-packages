import * as React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { DESCRIPTION_ITEM_TEST_ID, isPlainValue } from './DescriptionItem.base';
import {
  DESCRIPTION_ITEM_LABEL_GAP,
  DESCRIPTION_ITEM_LABEL_MAX,
  DESCRIPTION_ITEM_ROW_GAP,
  DESCRIPTION_ITEM_VALUE_LINE,
  FLEX_ALIGN,
} from './DescriptionItem.metrics';
import type { DescriptionItemProps } from './DescriptionItem.types.native';
import { childTestId, resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Text } from '../../typography/Text/Text.native';
import { textStepOf } from '../../typography/Text/Text.metrics';

const VALUE_SIZE = 'sm';
const VALUE_LINE_HEIGHT = DESCRIPTION_ITEM_VALUE_LINE / textStepOf(VALUE_SIZE).fontSize;

/**
 * The native `DescriptionItem`: a small uppercase label over (or beside) its
 * value. React Native text takes no alignment from the box around it, so
 * `align` is given to the label and to a plain value themselves.
 */
export const DescriptionItem: React.FC<DescriptionItemProps> = ({
  label,
  value,
  orientation = 'vertical',
  align = 'start',
  style,
  ...ids
}) => {
  const theme = useUiTheme();
  const horizontal = orientation === 'horizontal';
  const box: ViewStyle = horizontal
    ? { flexDirection: 'row', alignItems: 'center', gap: theme.spacing(DESCRIPTION_ITEM_ROW_GAP) }
    : { flexDirection: 'column', alignItems: FLEX_ALIGN[align] };

  return (
    <View testID={resolveTestId(ids, DESCRIPTION_ITEM_TEST_ID)} style={[styles.root, box, style]}>
      <Text
        variant="caption"
        size="xs"
        color="secondary"
        align={align}
        testID={childTestId(ids, 'label', DESCRIPTION_ITEM_TEST_ID)}
        style={{
          textTransform: 'uppercase',
          ...(horizontal
            ? { flexShrink: 0, maxWidth: DESCRIPTION_ITEM_LABEL_MAX }
            : { marginBottom: DESCRIPTION_ITEM_LABEL_GAP }),
        }}
      >
        {label}
      </Text>
      <View
        testID={childTestId(ids, 'value', DESCRIPTION_ITEM_TEST_ID)}
        style={horizontal ? { flexShrink: 1, minWidth: 0 } : { maxWidth: '100%' }}
      >
        {isPlainValue(value) ? (
          <Text variant="body" size={VALUE_SIZE} weight="semibold" align={align} lineHeight={VALUE_LINE_HEIGHT}>
            {value}
          </Text>
        ) : (
          value
        )}
      </View>
    </View>
  );
};

DescriptionItem.displayName = 'DescriptionItem';

// Capped, because a view in a row never shrinks here as a web flex item does.
const styles = StyleSheet.create({ root: { maxWidth: '100%' } });
