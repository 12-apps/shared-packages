import * as React from 'react';
import { Animated, ScrollView, View, useWindowDimensions } from 'react-native';

import { bubbleLook } from './InteractiveTooltip.look.native';
import { PULSE } from './InteractiveTooltip.metrics';
import type { InteractiveTooltipProps } from './InteractiveTooltip.types.native';
import { AnchoredLayer, type LayerPanel } from '../../../platform/anchored-layer.native';
import { useLoopedProgress } from '../../../platform/animation';
import type { InlineLevel } from '../../../platform/inline-level';
import { usePressOpen, usePressTrigger } from '../../../platform/press-trigger.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId } from '../../../platform/test-id';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { widthCap } from '../../../platform/width-cap';
import { themeOnGrounds } from '../../../provider/PageTheme.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { TOOLTIP_MAX_WIDTH } from '../Tooltip/Tooltip.metrics';

/** Between the trigger and the bubble: the margin MUI gives a tooltip on a touch screen or a pointer alike. */
const GAP = 14;
/** The least the bubble keeps from every edge of the window. */
const EDGE_GAP = 16;

interface BubbleProps extends LayerPanel {
  tip: InteractiveTooltipProps;
  content: React.ReactNode;
  bubbleRef: React.ForwardedRef<View>;
}

/** Grows and fades, and back, for as long as the bubble is open. */
function usePulse(enabled: boolean): React.ComponentProps<typeof Animated.View>['style'] {
  const progress = useLoopedProgress(enabled, { durationMs: PULSE.durationMs });
  if (!enabled) return undefined;
  const between = (peak: number) =>
    progress.interpolate({ inputRange: [0, PULSE.peakAt, 1], outputRange: [1, peak, 1] });
  return { opacity: between(PULSE.opacity), transform: [{ scale: between(PULSE.scale) }] };
}

function Bubble({ tip, content, bubbleRef, room }: BubbleProps): React.JSX.Element {
  const theme = useUiTheme();
  const window = useWindowDimensions();
  const reduced = useReducedMotion();
  const { variant = 'default', size, glow = false, pulse = false, maxWidth = TOOLTIP_MAX_WIDTH } = tip;
  const { bubble, padding, text, radius, border, ground } = bubbleLook(theme, variant, size, glow);
  // A host's Button or Text in it is calculated on the bubble, which is not the page's paper.
  const inside = React.useMemo(() => themeOnGrounds(theme, [ground]), [theme, ground]);
  const pulsing = usePulse(pulse && !reduced);
  return (
    <Animated.View testID={`${resolveTestId(tip, 'interactive-tooltip')}-pulse`} style={pulsing}>
      <View
        ref={bubbleRef}
        role="tooltip"
        testID={`${resolveTestId(tip, 'interactive-tooltip')}-content`}
        style={[bubble, { maxWidth: Math.min(widthCap(maxWidth, window.width, theme.density.factor), room.width) }]}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: room.height - 2 * border, borderRadius: radius - border }}
          contentContainerStyle={padding}
        >
          <UiThemeContext.Provider value={inside}>{renderTextChildren(content, text)}</UiThemeContext.Provider>
        </ScrollView>
      </View>
    </Animated.View>
  );
}

/** Nothing to say draws no bubble, as on the web. */
const isEmpty = (content: React.ReactNode): boolean =>
  content === null || content === undefined || content === '' || typeof content === 'boolean';

/**
 * The native `InteractiveTooltip`: there is no pointer to hover with, so a press
 * pins it open with `pinnedContent`, and the next one, a press outside, Back or
 * Escape unpins it. With `clickable={false}` the press shows `hoverContent`,
 * which is not a pin and tells nobody.
 */
export const InteractiveTooltip = React.forwardRef<View, InteractiveTooltipProps>((props, ref) => {
  const { hoverContent, pinnedContent, clickable = true, onPin, onUnpin, children } = props;
  const theme = useUiTheme();
  const { open, toggle, close } = usePressOpen(clickable ? onPin : undefined, clickable ? onUnpin : undefined);
  const content = clickable ? pinnedContent : hoverContent;
  const visible = open && !isEmpty(content);
  const named = resolveTestId(props);
  const id = named ?? 'interactive-tooltip';
  const trigger = usePressTrigger({
    child: children,
    open: visible,
    active: true,
    onToggle: toggle,
    // With no id to name it after, the child keeps its own.
    testID: named === undefined ? undefined : `${named}-trigger`,
    namesChild: true,
    hugs: false,
    // The web's wrapper is a block that a click anywhere on pins.
    wholeBox: true,
  });
  return (
    <>
      {trigger.element}
      <AnchoredLayer
        open={visible}
        onDismiss={close}
        trigger={trigger}
        side="bottom"
        gap={GAP * theme.density.factor}
        edgeGap={EDGE_GAP}
        label={props['aria-label'] ?? (plainText(content) || undefined)}
        testID={`${id}-layer`}
      >
        {(panel) => <Bubble {...panel} tip={props} content={content} bubbleRef={ref} />}
      </AnchoredLayer>
    </>
  );
});

InteractiveTooltip.displayName = 'InteractiveTooltip';
// The web wraps its trigger in a `<div>`, whatever the trigger is.
(InteractiveTooltip as InlineLevel).inlineLevel = false;
