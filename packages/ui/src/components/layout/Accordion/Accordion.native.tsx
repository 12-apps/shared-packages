import * as React from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  View,
  type FocusEvent,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';

import {
  accordionLook,
  accordionTextLook,
  actionsLook,
  detailsLook,
  iconInk,
  summaryContentLook,
  summaryLook,
  type AccordionState,
} from './Accordion.look.native';
import { ACCORDION_DETAILS, ACCORDION_SUMMARY, ACCORDION_TRANSITION } from './Accordion.metrics';
import type {
  AccordionActionsProps,
  AccordionDetailsProps,
  AccordionProps,
  AccordionSummaryProps,
} from './Accordion.types.native';
import { Icon } from '../../../icons/Icon.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

type AnimatedStyle = Animated.WithAnimatedValue<ViewStyle>;

const nativeDriver = Platform.OS !== 'web';

/** What an accordion tells its parts, and what its summary tells it back. */
interface AccordionContextValue extends AccordionState {
  disableGutters: boolean;
  toggle: (event: GestureResponderEvent) => void;
  setPressed: (pressed: boolean) => void;
}

const AccordionContext = React.createContext<AccordionContextValue>({
  expanded: false,
  pressed: false,
  disabled: false,
  disableGutters: false,
  toggle: () => undefined,
  setPressed: () => undefined,
});

/** The accordion's own state, or the caller's when `expanded` is given. */
function useExpanded(
  controlled: boolean | undefined,
  initial: boolean,
  onChange: AccordionProps['onChange'],
): [boolean, (event: GestureResponderEvent) => void] {
  const [own, setOwn] = React.useState(initial);
  const expanded = controlled ?? own;
  const toggle = (event: GestureResponderEvent): void => {
    if (controlled === undefined) setOwn(!expanded);
    onChange?.(event, !expanded);
  };
  return [expanded, toggle];
}

/**
 * The native `Accordion`: the first child is the summary, the rest live in one
 * region that stays mounted and is taken out of layout, and so out of the
 * screen reader's reach, while collapsed. What the web's MUI wires by cloning
 * travels through a context.
 */
export const Accordion = React.forwardRef<View, AccordionProps>((props, ref) => {
  const {
    children,
    variant = 'default',
    disabled = false,
    defaultExpanded = false,
    disableGutters = false,
    expanded: controlled,
    onChange,
    style,
    ...others
  } = props;
  const theme = useUiTheme();
  const [expanded, toggle] = useExpanded(controlled, defaultExpanded, onChange);
  const [pressed, setPressed] = React.useState(false);
  const [summary, ...content] = React.Children.toArray(children);
  const header = React.isValidElement<AccordionSummaryProps>(summary) ? summary.props : undefined;
  const state = { expanded, pressed: pressed && !disabled, disabled };

  return (
    <AccordionContext.Provider value={{ ...state, disableGutters, toggle, setPressed }}>
      <View
        ref={ref}
        testID={resolveTestId(others, 'accordion')}
        style={[accordionLook(theme, variant, state), style]}
        {...withoutTestIdProps(others)}
      >
        {summary}
        <View
          role="region"
          id={header?.['aria-controls']}
          aria-labelledby={header?.id}
          style={expanded ? undefined : HIDDEN}
        >
          {content}
        </View>
      </View>
    </AccordionContext.Provider>
  );
});

Accordion.displayName = 'Accordion';

const HIDDEN: ViewStyle = { display: 'none' };

/** The icon's half turn, over the web's 300ms. */
function useTurn(expanded: boolean): AnimatedStyle {
  const turn = React.useRef(new Animated.Value(expanded ? 1 : 0)).current;
  React.useEffect(() => {
    const timing = Animated.timing(turn, {
      toValue: expanded ? 1 : 0,
      duration: ACCORDION_TRANSITION.ms,
      easing: Easing.bezier(...ACCORDION_TRANSITION.bezier),
      useNativeDriver: nativeDriver,
    });
    timing.start();
    return () => timing.stop();
  }, [expanded, turn]);
  return {
    transform: [
      { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${ACCORDION_SUMMARY.iconTurnDeg}deg`] }) },
    ],
  };
}

/** The caller's icon as given, except the house `Icon` with no colour of its own, which takes the ink. */
function inkedIcon(icon: React.ReactNode, color: string): React.ReactNode {
  if (icon === undefined) return <Icon name="ExpandMore" color={color} />;
  if (!React.isValidElement<{ color?: string }>(icon) || icon.type !== Icon || icon.props.color) return icon;
  return React.cloneElement(icon, { color });
}

/** A touch never focuses a view on a device, so any focus there is a keyboard's; a browser says which it was. */
function isFocusVisible(event: FocusEvent): boolean {
  return Platform.OS !== 'web' || (event.target as unknown as { matches(selector: string): boolean }).matches(':focus-visible');
}

export const AccordionSummary = React.forwardRef<View, AccordionSummaryProps>((props, ref) => {
  const { children, expandIcon, disabled: ownDisabled = false, style, onPress, onPressIn, onPressOut, onFocus, onBlur, ...others } = props;
  const theme = useUiTheme();
  const { expanded, pressed, disabled: panelDisabled, disableGutters, toggle, setPressed } = React.useContext(AccordionContext);
  const [focusVisible, setFocusVisible] = React.useState(false);
  const turn = useTurn(expanded);
  const disabled = panelDisabled || ownDisabled;
  const state = { expanded, pressed: pressed && !disabled, disabled };
  const roomy = expanded && !disableGutters;
  const icon = inkedIcon(expandIcon, iconInk(theme, state));

  return (
    <Pressable
      ref={ref}
      role="button"
      testID={resolveTestId(others, 'accordion-summary')}
      disabled={disabled}
      aria-disabled={disabled}
      aria-expanded={expanded}
      style={[summaryLook(theme, { ...state, roomy, focusVisible }), style]}
      onPress={(event) => {
        onPress?.(event);
        toggle(event);
      }}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      onFocus={(event) => {
        setFocusVisible(isFocusVisible(event));
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocusVisible(false);
        onBlur?.(event);
      }}
      {...withoutTestIdProps(others)}
    >
      <View style={summaryContentLook(roomy, React.Children.toArray(children).length)}>
        {renderTextChildren(children, accordionTextLook(theme))}
      </View>
      {icon ? (
        <Animated.View testID="accordion-icon" style={turn}>
          {icon}
        </Animated.View>
      ) : null}
    </Pressable>
  );
});

AccordionSummary.displayName = 'AccordionSummary';

/** The web's `fadeInUp`, run each time the panel opens. */
function useReveal(expanded: boolean): AnimatedStyle {
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!expanded) {
      progress.setValue(0);
      return undefined;
    }
    const timing = Animated.timing(progress, {
      toValue: 1,
      duration: ACCORDION_DETAILS.reveal.ms,
      easing: Easing.out(Easing.ease),
      useNativeDriver: nativeDriver,
    });
    timing.start();
    return () => timing.stop();
  }, [expanded, progress]);
  return {
    opacity: progress,
    transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [ACCORDION_DETAILS.reveal.risePx, 0] }) }],
  };
}

export const AccordionDetails = React.forwardRef<View, AccordionDetailsProps>(({ children, style, ...others }, ref) => {
  const theme = useUiTheme();
  const { expanded } = React.useContext(AccordionContext);
  const reveal = useReveal(expanded);
  return (
    <View ref={ref} testID={resolveTestId(others, 'accordion-details')} style={[detailsLook(theme), style]} {...withoutTestIdProps(others)}>
      <Animated.View style={reveal}>{renderTextChildren(children, accordionTextLook(theme))}</Animated.View>
    </View>
  );
});

AccordionDetails.displayName = 'AccordionDetails';

export const AccordionActions = React.forwardRef<View, AccordionActionsProps>(
  ({ children, disableSpacing = false, style, ...others }, ref) => {
    const theme = useUiTheme();
    return (
      <View
        ref={ref}
        testID={resolveTestId(others, 'accordion-actions')}
        style={[actionsLook(theme, disableSpacing), style]}
        {...withoutTestIdProps(others)}
      >
        {renderTextChildren(children, accordionTextLook(theme))}
      </View>
    );
  },
);

AccordionActions.displayName = 'AccordionActions';
