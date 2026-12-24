import * as React from 'react';
import { Animated, Platform, Pressable, Text, useWindowDimensions, View, type TextStyle } from 'react-native';

import { areDetailsOpen, entranceDelayMs, hasToggle, isMirrored, metadataLines, type TimelineOrientation, type TimelineVariant } from './timeline-model';
import type { TimelineItem } from './Timeline.base';
import { TIMELINE_METRICS as M } from './Timeline.metrics';
import {
  BUTTON_REACH,
  buttonStyle,
  buttonTextStyle,
  cardStyle,
  chipStyle,
  chipTextStyle,
  CLOSED,
  CLOSED_AT_WIDTH,
  connectorStyle,
  descriptionStyle,
  dotStyle,
  focusRing,
  liftedStyle,
  plainDiscStyle,
  timestampStyle,
  titleStyle,
  toggleStyle,
  type Scale,
} from './Timeline.styles.native';
import type { TimelineLabels } from '../../../copy/labels';
import { Icon, type IconProps } from '../../../icons/Icon.native';
import { useLoopedProgress } from '../../../platform/animation';
import { webAria } from '../../../platform/aria';
import { CSS_EASE, easeEachHalf, useEntrance } from '../../../platform/entrance.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { renderTextChildren } from '../../../platform/text-children';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { pageAround } from '../../../tokens/page-around';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const thereAndBack = (from: number, to: number) => ({ inputRange: [0, 0.5, 1], outputRange: [from, to, from] });

export interface TimelineRowProps {
  item: TimelineItem;
  index: number;
  isLast: boolean;
  variant: TimelineVariant;
  orientation: TimelineOrientation;
  showConnector: boolean;
  animated: boolean;
  alternating: boolean;
  isExpanded: boolean;
  reduced: boolean;
  onItemClick?: (item: TimelineItem) => void;
  onToggle: (id: string) => void;
  labels: TimelineLabels;
}

/** The web's rule for any glyph in a dot: its own size and the paper's ink. */
function dotGlyph(icon: React.ReactNode, size: number, color: string): React.ReactNode {
  if (!React.isValidElement<IconProps>(icon) || icon.type !== Icon) return icon;
  return React.cloneElement(icon, { size, color });
}

function Dot({ item, pulsing, scale }: { item: TimelineItem; pulsing: boolean; scale: Scale }): React.JSX.Element {
  const theme = useUiTheme();
  const paper = theme.palette.background.paper;
  const lap = useLoopedProgress(pulsing, { durationMs: M.pulse.durationMs, easing: easeEachHalf });
  const beat = pulsing
    ? { opacity: lap.interpolate(thereAndBack(1, M.pulse.opacity)), transform: [{ scale: lap.interpolate(thereAndBack(1, M.pulse.scale)) }] }
    : null;
  return (
    <Animated.View testID="timeline-dot" style={[dotStyle(theme, scale, item.color || undefined), beat]}>
      {item.icon ? (
        <View testID="item-icon">
          {renderTextChildren(dotGlyph(item.icon, scale(M.dot.iconSize), paper), {
            ...muiTypeStyle(theme, 'body1'),
            color: theme.palette.text.primary,
          })}
        </View>
      ) : (
        <View testID="item-icon-default" style={plainDiscStyle(theme, scale)} />
      )}
    </Animated.View>
  );
}

/** The toggle's half turn. */
function useTurn(expanded: boolean, reduced: boolean) {
  const turn = React.useRef(new Animated.Value(expanded ? 1 : 0)).current;
  React.useEffect(() => {
    const timing = Animated.timing(turn, {
      toValue: expanded ? 1 : 0,
      duration: reduced ? 0 : M.turnMs,
      easing: CSS_EASE,
      useNativeDriver: Platform.OS !== 'web',
    });
    timing.start();
    return () => timing.stop();
  }, [expanded, reduced, turn]);
  return { transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] };
}

function Toggle({ item, variant, isExpanded, reduced, onToggle, labels }: TimelineRowProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const turn = useTurn(isExpanded, reduced);
  return (
    <AnimatedPressable
      role="button"
      aria-label={isExpanded ? labels.collapseDetails : labels.expandDetails}
      // `detailed` keeps the details open whatever the toggle says, so it has no state to tell.
      aria-expanded={variant === 'detailed' ? undefined : isExpanded}
      onPress={() => onToggle(item.id)}
      {...handlers}
      style={[toggleStyle(theme, focused), turn]}
    >
      <Icon name="ExpandMore" size={M.mui.toggleIcon} color={theme.palette.action.active} testID="ExpandMoreIcon" />
    </AnimatedPressable>
  );
}

function ActionButton({ action }: { action: NonNullable<TimelineItem['action']> }): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  return (
    <Pressable role="button" onPress={action.onClick} {...handlers} style={BUTTON_REACH}>
      {({ pressed }) => (
        <View style={[buttonStyle(theme, pressed), focused ? focusRing(theme) : null]}>
          <Text style={buttonTextStyle(theme)}>{action.label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/** Description, metadata and the action. They stay mounted while closed, out of sight and of a reader's reach. */
function Details({ item, variant, orientation, isExpanded, textAlign, scale }: TimelineRowProps & CardLook): React.JSX.Element {
  const theme = useUiTheme();
  const open = areDetailsOpen(isExpanded, variant);
  const closed = orientation === 'horizontal' ? CLOSED_AT_WIDTH : CLOSED;
  return (
    <View aria-hidden={!open} style={[{ marginTop: theme.spacing(1), gap: theme.spacing(1.5) }, open ? null : closed]}>
      {item.description ? <Text style={descriptionStyle(theme, variant, textAlign)}>{item.description}</Text> : null}
      {item.metadata ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing(1) }}>
          {metadataLines(item).map(({ key, text }) => (
            <View key={key} testID="timeline-metadata" style={chipStyle(theme, scale)}>
              <Text style={chipTextStyle(theme)}>{text}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {item.action ? (
        <View style={{ flexDirection: 'row', justifyContent: textAlign === 'right' ? 'flex-end' : 'flex-start' }}>
          <ActionButton action={item.action} />
        </View>
      ) : null}
    </View>
  );
}

interface CardLook {
  textAlign: TextStyle['textAlign'];
  scale: Scale;
}

/**
 * A card that is one press for a finger holds other controls, so a device's
 * screen reader walks into it; there its heading carries the press.
 */
const readerPress = (press: (() => void) | undefined): object =>
  press && Platform.OS !== 'web'
    ? { accessible: true, role: 'button', accessibilityActions: [{ name: 'activate' }], onAccessibilityAction: press }
    : {};

function CardBody(props: TimelineRowProps & CardLook & { press: (() => void) | undefined }): React.JSX.Element {
  const { item, variant, textAlign, press } = props;
  const theme = useUiTheme();
  return (
    <>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }} {...readerPress(press)}>
          <Text testID="timeline-timestamp" style={timestampStyle(theme, textAlign)}>
            {item.timestamp}
          </Text>
          <Text
            {...(variant === 'compact' ? {} : { role: 'heading', ...webAria({ 'aria-level': 6 }) })}
            style={titleStyle(theme, variant, textAlign)}
          >
            {item.title}
          </Text>
        </View>
        {hasToggle(item, variant) ? <Toggle {...props} /> : null}
      </View>
      {variant === 'compact' ? null : (
        <View style={{ marginTop: theme.spacing(1) }}>
          <Details {...props} />
        </View>
      )}
      {variant === 'compact' && item.description ? (
        <Text style={[descriptionStyle(theme, variant, textAlign), { marginTop: theme.spacing(1) }]}>{item.description}</Text>
      ) : null}
    </>
  );
}

function RowCard(props: TimelineRowProps & CardLook): React.JSX.Element {
  const { item, variant, orientation, labels, onItemClick } = props;
  const theme = useUiTheme();
  const press = onItemClick ? () => onItemClick(item) : undefined;
  const card = { role: 'article', 'aria-label': labels.item(item.title), testID: 'timeline-card' } as const;
  const look = cardStyle(theme, variant, orientation === 'horizontal');
  const body = (
    <OnPageTheme paper={false} fill={pageAround(theme) ? String(look.backgroundColor) : undefined}>
      <CardBody {...props} press={press} />
    </OnPageTheme>
  );
  if (!press) {
    return (
      <View {...card} style={look}>
        {body}
      </View>
    );
  }
  return (
    <Pressable {...card} accessible={false} tabIndex={-1} onPress={press} style={({ pressed }) => [look, pressed ? liftedStyle : null]}>
      {body}
    </Pressable>
  );
}

/** One entry: the dot and its line on the rail, and the card beside it. */
export function TimelineRow(props: TimelineRowProps): React.JSX.Element {
  const { item, index, isLast, orientation, showConnector, animated, alternating, reduced } = props;
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const scale: Scale = (px) => px * fontScale;
  const horizontal = orientation === 'horizontal';
  const mirrored = isMirrored(index, alternating && !horizontal);
  const arrived = useEntrance(animated, { durationMs: M.slide.durationMs, delayMs: entranceDelayMs(index) });
  const slide = {
    opacity: arrived,
    transform: [{ translateX: arrived.interpolate({ inputRange: [0, 1], outputRange: [scale(M.slide.fromX), 0] }) }],
  };
  return (
    <Animated.View
      testID="timeline-item-container"
      style={[
        { gap: theme.spacing(M.gapUnits), flexDirection: mirrored ? 'row-reverse' : 'row' },
        horizontal ? { flexDirection: 'column', alignItems: 'center', flexShrink: 1, minWidth: scale(M.itemMinWidth) } : null,
        animated ? slide : null,
      ]}
    >
      <View>
        {showConnector && !isLast ? <View testID="timeline-connector" style={connectorStyle(theme, scale, horizontal)} /> : null}
        <Dot item={item} pulsing={animated && !reduced} scale={scale} />
      </View>
      <RowCard {...props} textAlign={mirrored ? 'right' : undefined} scale={scale} />
    </Animated.View>
  );
}
