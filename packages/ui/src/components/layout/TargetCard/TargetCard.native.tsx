import * as React from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { pointedEdge, targetCardLayout } from './TargetCard.base';
import { TARGET_CARD_METRICS } from './TargetCard.metrics';
import type { TargetCardProps } from './TargetCard.types.native';
import { resolveTestId } from '../../../platform/test-id';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { Text } from '../../typography/Text/Text.native';
import type { BoxBaseProps } from '../Box/Box.base';
import { borderColorOf, contentTheme, groundInside } from '../Box/box-colors';
import { nativeBoxLayout, resolveBoxLayout, splitBoxProps } from '../Box/box-layout';
import type { InlineLevel } from '../../../platform/inline-level';
import type { TooltipHold } from '../../../platform/tooltip-press';
import { renderTextChildren, renderTextRuns } from '../../../platform/text-children';
import { ownWords } from '../../../platform/words-around';

/** The border while a finger is down: the web's hover border. */
export function targetCardPressed(theme: UiTheme, own: BoxBaseProps, inside: UiTheme, down: boolean): ViewStyle | null {
  return down ? { borderColor: pointedEdge(borderColorOf(theme, 'primary', { inside: groundInside(theme, own) }), inside) } : null;
}

/**
 * The native `TargetCard`: one `Pressable`, role button. It takes no label of
 * its own, so the device names it from its text, the heading first and the
 * rest read after it; the icon is hidden from that reading.
 */
export const TargetCard = React.forwardRef<View, TargetCardProps>((props, ref) => {
  const { heading, headingLevel: _headingLevel, onClick, icon, children, as: _as, ...boxProps } = props;
  const theme = useUiTheme();
  const { layout } = splitBoxProps(boxProps);
  const { onPressIn, onLongPress } = props as TooltipHold;
  const own = targetCardLayout(layout);
  const box = resolveBoxLayout(own, theme);
  const resolved = nativeBoxLayout(box);
  // The words stand on the card's own ground, as in a `Box` of the same `bg`.
  const inside = contentTheme(theme, own, box.backgroundColor);
  // Before the box props, so a `radius` of the caller's replaces it.
  const corner: ViewStyle = { borderRadius: theme.radius.md * TARGET_CARD_METRICS.radiusFactor };
  return ownWords(
    <Pressable
      ref={ref}
      role="button"
      onPress={onClick}
      onPressIn={onPressIn}
      onLongPress={onLongPress}
      testID={resolveTestId(layout)}
      style={({ pressed }) => [corner, resolved as ViewStyle, targetCardPressed(theme, own, inside, pressed)]}
    >
      <UiThemeContext.Provider value={inside}>
        {icon ? (
          <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {renderTextChildren(icon, { color: inside.palette.text.primary })}
          </View>
        ) : null}
        <Text variant="body" size="lg" weight="semibold">
          {heading}
        </Text>
        {renderTextRuns(children, (run, key) => (
          <Text key={key} variant="body">
            {run}
          </Text>
        ))}
      </UiThemeContext.Provider>
    </Pressable>
  );
});

TargetCard.displayName = 'TargetCard';
(TargetCard as InlineLevel).inlineLevel = false;
