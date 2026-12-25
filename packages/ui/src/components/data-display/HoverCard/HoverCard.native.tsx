import * as React from 'react';
import { Animated, ScrollView, View, useWindowDimensions } from 'react-native';

import type { HoverCardVariant } from './HoverCard.base';
import { HoverCardContent } from './HoverCard.content.native';
import { arrowStyle, cardStyle, entranceOf, movingStyle, wordsOf } from './HoverCard.look.native';
import { HOVER_CARD, PULSE, alignOf, paddingUnits, sideOf } from './HoverCard.metrics';
import type { HoverCardProps } from './HoverCard.types.native';
import { AnchoredLayer, type LayerPanel } from '../../../platform/anchored-layer.native';
import { useEntrance } from '../../../platform/entrance.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { usePressOpen, usePressTrigger } from '../../../platform/press-trigger.native';
import { PulseRing } from '../../../platform/pulse-ring.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import type { SidePlace } from '../../../platform/side-placement';
import { resolveTestId } from '../../../platform/test-id';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { widthCap } from '../../../platform/width-cap';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

/** The least the card keeps from every edge of the window. */
const EDGE_GAP = 16;

interface CardProps extends LayerPanel {
  card: HoverCardProps;
  variant: HoverCardVariant;
  testId: (part: string) => string;
  cardRef: React.ForwardedRef<View>;
}

/** The arrow follows the trigger along the card, whose length on that side it is told by its own layout. */
function Arrow({ place }: { place: SidePlace }): React.JSX.Element {
  const theme = useUiTheme();
  const [size, setSize] = React.useState<{ width: number; height: number } | null>(null);
  const upright = place.side === 'left' || place.side === 'right';
  return (
    <View
      aria-hidden
      onLayout={(event) => setSize(event.nativeEvent.layout)}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none' }}
    >
      {size === null ? null : (
        <View
          testID="hover-card-arrow"
          style={arrowStyle(theme, place.side, place.pointsAt, upright ? size.height : size.width)}
        />
      )}
    </View>
  );
}

/** The ring that leaves the card's edge, for who has not asked for less motion. */
function Pulse({ radius, testID }: { radius: number; testID: string }): React.JSX.Element | null {
  const theme = useUiTheme();
  if (useReducedMotion()) return null;
  return (
    <PulseRing
      color={theme.palette.text.primary}
      radius={radius}
      spread={PULSE.spread}
      durationMs={PULSE.durationMs}
      fadeAt={PULSE.fadeAt}
      opacity={1}
      testID={testID}
    />
  );
}

/** Mounted with the layer: its entrance starts then, and stops when the layer goes. */
function Card({ card, variant, testId, cardRef, place, room }: CardProps): React.JSX.Element {
  const theme = useUiTheme();
  const window = useWindowDimensions();
  const { glow = false, pulse = false, showArrow = false, animation = 'fade', maxWidth = HOVER_CARD.maxWidth } = card;
  const progress = useEntrance(true, entranceOf(animation));
  const cap = Math.min(widthCap(maxWidth, window.width, theme.density.factor), room.width);
  const look = cardStyle(theme, variant, glow);
  const radius = theme.spacing(HOVER_CARD.radiusUnits);
  return (
    <Animated.View style={movingStyle(theme, animation, progress)}>
      {showArrow && place?.clear ? <Arrow place={place} /> : null}
      <View
        ref={cardRef}
        testID={resolveTestId(card, 'hover-card-content')}
        style={[look, { minWidth: Math.min(HOVER_CARD.minWidth * theme.density.factor, room.width), maxWidth: cap }]}
      >
        {pulse ? <Pulse radius={radius} testID={testId('pulse')} /> : null}
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={{ maxHeight: room.height - 2, borderRadius: radius - 1 }}
          contentContainerStyle={{ padding: theme.spacing(paddingUnits(variant)) }}
        >
          <HoverCardContent
            loadingText={card.loadingText}
            variant={variant}
            title={card.title}
            description={card.description}
            avatar={card.avatar}
            loading={card.loading}
            loadingComponent={card.loadingComponent}
            testId={testId}
          >
            {card.children}
          </HoverCardContent>
        </ScrollView>
      </View>
    </Animated.View>
  );
}

/** What is read as the open card's name: the host's, else the first words it shows. */
function nameOf(card: HoverCardProps): string | undefined {
  const shown = card.loading ? card.loadingText : card.title || card.description || plainText(card.children);
  return card['aria-label'] ?? (shown || undefined);
}

/** The one element that is pressed: the `trigger`, else the content itself, as on the web. */
function useTriggerChild({ trigger, children }: HoverCardProps): React.ReactElement {
  const theme = useUiTheme();
  if (trigger) return trigger;
  if (React.isValidElement(children) && children.type !== React.Fragment) return children;
  return <View>{renderTextChildren(children, wordsOf(theme, 'body1'))}</View>;
}

/**
 * The native `HoverCard`: there is no pointer to hover with, so a press on the
 * trigger opens the card, beside the trigger's own press, and the next one, a
 * press outside, Back or Escape closes it.
 */
export const HoverCard = React.forwardRef<View, HoverCardProps>((props, ref) => {
  const { variant = 'default', placement = 'bottom', disabled = false, offset, onOpen, onClose } = props;
  const theme = useUiTheme();
  const { open, toggle, close } = usePressOpen(onOpen, onClose);
  const visible = open && !disabled;
  const base = resolveTestId(props, 'hover-card');
  const testId = (part: string): string => `${base}-${part}`;
  const trigger = usePressTrigger({
    child: useTriggerChild(props),
    open: visible,
    active: !disabled,
    onToggle: toggle,
    testID: testId('trigger'),
    namesChild: Boolean(props.trigger),
    hugs: !props.trigger,
    wholeBox: false,
  });
  return (
    <>
      {trigger.element}
      <AnchoredLayer
        open={visible}
        onDismiss={close}
        trigger={trigger}
        side={sideOf(placement)}
        align={alignOf(placement)}
        gap={(offset ?? HOVER_CARD.offset) * theme.density.factor}
        edgeGap={EDGE_GAP}
        label={nameOf(props)}
        testID={testId('layer')}
      >
        {(panel) => <Card {...panel} card={props} variant={variant} testId={testId} cardRef={ref} />}
      </AnchoredLayer>
    </>
  );
});

HoverCard.displayName = 'HoverCard';
// The web draws its trigger in place, or its content in an inline block; the open card takes no place.
(HoverCard as InlineLevel).inlineLevel = ({ trigger }) => (trigger ? { holds: trigger as React.ReactNode } : true);
