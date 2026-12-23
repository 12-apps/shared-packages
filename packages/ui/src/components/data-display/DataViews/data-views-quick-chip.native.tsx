/**
 * A QUICK FILTER, on the native renderer: the pill on the bar and the row
 * inside "Mais", with the label and count the web's draw. Both write the same
 * filter value; what a quick filter is lives in `data-views-quick-types.ts`.
 */
import * as React from 'react';
import { Pressable } from 'react-native';

import type { QuickFilterConfig } from './data-views-quick-types';
import { Icon } from '../../../icons/Icon.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import type { ColorValue } from '../../../tokens/vocabulary';
import { CHECKBOX_GLYPH, glyphSize } from '../../form/Checkbox/Checkbox.metrics';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/** The count's colour: the attention the rows need (`error` is the vocabulary's `danger`), or the muted ink. */
export function quickToneColor(tone: QuickFilterConfig['tone']): ColorValue {
  if (tone === undefined) return 'secondary';
  return tone === 'error' ? 'danger' : tone;
}

/** Props of {@link QuickChip} and {@link QuickRow}: the web's. */
export interface QuickFilterProps {
  quick: QuickFilterConfig;
  active: boolean;
  onToggle: () => void;
  testIdPrefix: string;
}

/**
 * The pill on the bar: a button that says whether it is pressed. On, it is
 * drawn in the body ink with the surface's colour on it, as the web's is.
 */
export function QuickChip({ quick, active, onToggle, testIdPrefix }: QuickFilterProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      role="button"
      // `aria-pressed` is what a browser announces; React Native reads `selected`.
      aria-pressed={active}
      accessibilityState={{ selected: active }}
      testID={`${testIdPrefix}-quick-${quick.id}`}
      onPress={onToggle}
    >
      <Box
        direction="row"
        align="center"
        gap={0.75}
        minHeight={fieldHeightPx(theme.fieldHeight)}
        px={1.5}
        radius="full"
        bordered
        borderColor={active ? 'text' : 'field'}
        bg={active ? 'inverse' : 'paper'}
      >
        <Text size={13} weight="medium" color="neutral" ink={active ? 'inverse' : 'main'}>
          {quick.label}
        </Text>
        {quick.count === undefined ? null : (
          // On, the count is the label's ink dimmed, as the web's `inherit` at 0.75 is.
          <Box opacity={active ? 0.75 : 1}>
            <Text size={13} tabularNums color={quickToneColor(quick.tone)} ink={active ? 'inverse' : 'main'}>
              {quick.count}
            </Text>
          </Box>
        )}
      </Box>
    </Pressable>
  );
}
(QuickChip as InlineLevel).inlineLevel = true;

/**
 * The same chip inside "Mais": one checkbox row, the box, the label and the
 * count, pressed anywhere, as the web's `<label>` is.
 */
export function QuickRow({ quick, active, onToggle, testIdPrefix }: QuickFilterProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Pressable
      role="checkbox"
      aria-checked={active}
      aria-label={quick.label}
      testID={`${testIdPrefix}-more-quick-${quick.id}`}
      onPress={onToggle}
    >
      <Box direction="row" align="center" gap={0.25} pr={1} minHeight={fieldHeightPx(theme.fieldHeight)}>
        {/* The native Checkbox's own glyph and inks: primary when on, the muted ink when off. */}
        <Box p={1.125}>
          <Icon
            name={active ? CHECKBOX_GLYPH.checked : CHECKBOX_GLYPH.unchecked}
            size={glyphSize('small')}
            color={active ? 'primary' : 'neutral'}
          />
        </Box>
        <Box grow={1} shrink={1}>
          <Text size={13} color={active ? 'primary' : 'neutral'}>
            {quick.label}
          </Text>
        </Box>
        {quick.count === undefined ? null : (
          <Text size={13} tabularNums color={quickToneColor(quick.tone)}>
            {quick.count}
          </Text>
        )}
      </Box>
    </Pressable>
  );
}
(QuickRow as InlineLevel).inlineLevel = false;
