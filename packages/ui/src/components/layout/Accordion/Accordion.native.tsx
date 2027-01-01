import * as React from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';

import {
  accordionLook,
  accordionTextLook,
  actionsLook,
  detailsLook,
  headerInk,
  iconInk,
  summaryContentLook,
  summaryLook,
  type AccordionState,
} from './Accordion.look.native';
import { ACCORDION_DETAILS, ACCORDION_SUMMARY, ACCORDION_TRANSITION, accordionPaint, ACTIONS_PAPER } from './Accordion.metrics';
import { actionsPaint, panelInk } from './Accordion.paint';
import type {
  AccordionActionsProps,
  AccordionDetailsProps,
  AccordionProps,
  AccordionSummaryProps,
} from './Accordion.types.native';
import { Icon } from '../../../icons/Icon.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { showsFocusRing } from '../../../platform/focus-ring.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { OnPage } from '../../../platform/on-page.native';
import { type TooltipHoldRuled } from '../../../platform/tooltip-press';

type AnimatedStyle = Animated.WithAnimatedValue<ViewStyle>;

const nativeDriver = Platform.OS !== 'web';

/** What an accordion tells its parts, and what its summary tells it back. */
interface AccordionContextValue extends AccordionState {
  disableGutters: boolean;
  /** The ink of the panel's words. Nothing outside a panel. */
  ink?: string;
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
    <AccordionContext.Provider value={{ ...state, disableGutters, ink: panelInk(theme, variant, disabled, expanded), toggle, setPressed }}>
      <OnPage {...accordionPaint(variant, disabled, expanded, theme.palette.action.disabledBackground)}>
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
      </OnPage>
    </AccordionContext.Provider>
  );
});

Accordion.displayName = 'Accordion';
(Accordion as InlineLevel).inlineLevel = false;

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

export const AccordionSummary = React.forwardRef<View, AccordionSummaryProps>((props, ref) => {
  const { children, expandIcon, disabled: ownDisabled = false, style, onPress, onPressIn, onPressOut, onFocus, onBlur, ...others } = props;
  const theme = useUiTheme();
  const { expanded, pressed, disabled: panelDisabled, disableGutters, ink: words = theme.palette.text.primary, toggle, setPressed } = React.useContext(AccordionContext);
  const [focusVisible, setFocusVisible] = React.useState(false);
  const turn = useTurn(expanded);
  const disabled = panelDisabled || ownDisabled;
  const state = { expanded, pressed: pressed && !disabled, disabled, focusVisible };
  const roomy = expanded && !disableGutters;
  const ink = iconInk(theme, state);
  const given = inkedIcon(expandIcon === undefined ? <Icon name="ExpandMore" /> : expandIcon, ink);
  // A text icon reads inside a Text in the icon's ink; no icon stays nothing, so no turning box is drawn for it.
  const icon = given ? renderTextChildren(given, { color: ink }) : null;

  return (
    <Pressable
      ref={ref}
      role="button"
      testID={resolveTestId(others, 'accordion-summary')}
      disabled={disabled}
      aria-disabled={disabled}
      aria-expanded={expanded}
      style={[summaryLook(theme, { ...state, roomy }), style]}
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
        setFocusVisible(showsFocusRing(event));
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocusVisible(false);
        onBlur?.(event);
      }}
      {...withoutTestIdProps(others)}
    >
      <View style={summaryContentLook(roomy, React.Children.toArray(children).length)}>
        {renderTextChildren(children, accordionTextLook(theme, headerInk(theme, words, state)))}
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
(AccordionSummary as TooltipHoldRuled).takesTooltipHold = true;
(AccordionSummary as InlineLevel).inlineLevel = false;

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
  const { expanded, ink = theme.palette.text.primary } = React.useContext(AccordionContext);
  const reveal = useReveal(expanded);
  return (
    <View ref={ref} testID={resolveTestId(others, 'accordion-details')} style={[detailsLook(theme), style]} {...withoutTestIdProps(others)}>
      <Animated.View style={reveal}>{renderTextChildren(children, accordionTextLook(theme, ink))}</Animated.View>
    </View>
  );
});

AccordionDetails.displayName = 'AccordionDetails';
(AccordionDetails as InlineLevel).inlineLevel = false;

export const AccordionActions = React.forwardRef<View, AccordionActionsProps>(
  ({ children, disableSpacing = false, style, ...others }, ref) => {
    const theme = useUiTheme();
    const { ink: around = theme.palette.text.primary } = React.useContext(AccordionContext);
    const { ink = around } = actionsPaint(theme);
    return (
      <OnPage letsThrough veil paper={ACTIONS_PAPER}>
        <View
          ref={ref}
          testID={resolveTestId(others, 'accordion-actions')}
          style={[actionsLook(theme, disableSpacing), style]}
          {...withoutTestIdProps(others)}
        >
          {renderTextChildren(children, accordionTextLook(theme, ink))}
        </View>
      </OnPage>
    );
  },
);

AccordionActions.displayName = 'AccordionActions';
(AccordionActions as InlineLevel).inlineLevel = false;
