import * as React from 'react';
import { Pressable, Text as RNText, View, type TextStyle, type ViewStyle } from 'react-native';

import type { StepConnectorProps, StepContentProps, StepIndicatorProps, WorkflowStepColor, WorkflowStepOrientation, WorkflowStepVariant } from './WorkflowStep.base';
import { indicatorContent, workflowLabels } from './WorkflowStep.logic';
import {
  DESCRIPTION_FONT_SIZE,
  DISABLED_OPACITY,
  INDICATOR_FONT_SIZE,
  indicatorSizeFor,
  LINE_WIDTH,
  MINIMAL_CONNECTOR_OPACITY,
  TITLE_FONT_SIZE,
} from './WorkflowStep.metrics';
import { neutralStepPalette, pendingFill, stepColorsFor, type StepColors, type StepPalette } from './WorkflowStep.paint';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

/** The step's colour pair: `danger` is the theme's own, `neutral` comes off the grey ramp as on the web. */
export function stepPaletteOf(theme: UiTheme, color: WorkflowStepColor): StepPalette {
  return color === 'neutral' ? neutralStepPalette(theme) : theme.palette[color];
}

/** The rim and fill per variant: `outlined` shows the surface through a coloured rim, the others fill it. */
export function indicatorVariantStyle(theme: UiTheme, variant: WorkflowStepVariant, colors: StepColors): ViewStyle {
  if (variant === 'outlined') {
    return { borderWidth: LINE_WIDTH, borderColor: colors.borderColor, backgroundColor: theme.palette.background.paper };
  }
  const border: ViewStyle = variant === 'default' ? { borderWidth: 1, borderColor: colors.borderColor } : {};
  return { backgroundColor: colors.backgroundColor, ...border };
}

/** The keyboard's ring: the web's 2px outline in the step's colour, 2px off the circle. */
export function indicatorRing(main: string, focused: boolean): ViewStyle {
  if (!focused) return { outlineWidth: 0 };
  return { outlineStyle: 'solid', outlineWidth: LINE_WIDTH, outlineOffset: LINE_WIDTH, outlineColor: main };
}

/** The smallest press area under 600px: a phone's 40px floor, whatever the circle draws. */
const INDICATOR_TAP_FLOOR = 40;

/** How far the press area reaches past a circle drawn under the floor; none at or above it. */
export function indicatorTapSlop(size: StepIndicatorProps['size']): number | undefined {
  const reach = (INDICATOR_TAP_FLOOR - indicatorSizeFor(size)) / 2;
  return reach > 0 ? reach : undefined;
}

function indicatorShape(size: StepIndicatorProps['size']): ViewStyle {
  const d = indicatorSizeFor(size);
  return { width: d, height: d, borderRadius: d / 2, alignItems: 'center', justifyContent: 'center', flexShrink: 0 };
}

/**
 * What a reader says of an indicator: its name, and which one is current.
 * `aria-current` is the browser's; a device drops it and says "selected" from
 * `aria-selected` (React Native maps it to accessibilityState.selected).
 */
function indicatorNames(labels: StepIndicatorProps['labels'], step: StepIndicatorProps['step'], index: number, isActive: boolean) {
  return {
    'aria-label': workflowLabels(labels).step(index + 1, step.title),
    'aria-current': isActive ? ('step' as const) : undefined,
    'aria-selected': isActive ? true : undefined,
  };
}

/**
 * Individual step indicator. A `role="button"` pressable when the workflow is
 * interactive, which react-native-web makes a tab stop answering Enter and
 * Space (out of the tab order, and inert, while disabled); a plain view that
 * names the step otherwise.
 */
const StepIndicatorComponent = React.forwardRef<View, StepIndicatorProps>(function StepIndicator(props, ref) {
  const { step, index, isActive, isCompleted, isError, variant, color, size, interactive, disabled, onClick, labels } = props;
  const theme = useUiTheme();
  const ring = useFocusRing();
  const isDisabled = Boolean(disabled || step.disabled);
  const palette = stepPaletteOf(theme, color);
  const colors = stepColorsFor(theme, palette, theme.palette.danger, { isActive, isCompleted, isError, variant });
  // The web's outlined circle sets no ink of its own: its digit is the page's body colour.
  const ink = variant === 'outlined' ? theme.palette.text.primary : colors.textColor;
  const content = indicatorContent(props, step, index);
  const look: ViewStyle[] = [
    indicatorShape(size),
    indicatorVariantStyle(theme, variant, colors),
    isDisabled ? { opacity: DISABLED_OPACITY } : {},
  ];
  const named = { ...indicatorNames(labels, step, index, isActive), testID: props['data-testid'] };
  const inner =
    content === null ? null : 'icon' in content ? (
      content.icon
    ) : (
      <RNText style={{ ...muiTypeStyle(theme, 'body1', INDICATOR_FONT_SIZE), fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`, color: ink }}>
        {content.number}
      </RNText>
    );

  if (!interactive) {
    return <View ref={ref} {...named} style={look}>{inner}</View>;
  }
  return (
    <Pressable
      ref={ref}
      role="button"
      {...named}
      disabled={isDisabled}
      hitSlop={indicatorTapSlop(size)}
      onPress={() => onClick?.(index, step)}
      {...ring.handlers}
      style={[...look, { cursor: isDisabled ? 'auto' : 'pointer' }, indicatorRing(palette.main, ring.focused && !isDisabled)]}
    >
      {inner}
    </Pressable>
  );
});

StepIndicatorComponent.displayName = 'StepIndicator';

/** The rule leading to the next step: the step's colour once it is done, the pending fill before. */
export function connectorStyle(
  theme: UiTheme,
  { isCompleted, orientation, variant, color }: Pick<StepConnectorProps, 'isCompleted' | 'orientation' | 'variant' | 'color'>,
): ViewStyle {
  const backgroundColor = isCompleted ? stepPaletteOf(theme, color).main : pendingFill(theme);
  const quiet: ViewStyle = variant === 'minimal' ? { opacity: MINIMAL_CONNECTOR_OPACITY } : {};
  if (orientation === 'horizontal') {
    return { flex: 1, height: LINE_WIDTH, marginHorizontal: theme.spacing(1), minWidth: theme.spacing(2), backgroundColor, ...quiet };
  }
  return {
    position: 'absolute',
    top: '100%',
    left: '50%',
    width: LINE_WIDTH,
    minHeight: theme.spacing(3),
    marginLeft: theme.spacing(2),
    transform: [{ translateX: -LINE_WIDTH / 2 }],
    backgroundColor,
    ...quiet,
  };
}

/** Step connector. Its colour changes at once: native draws no transition (NATIVE-NOTES.md). */
const StepConnectorComponent = React.forwardRef<View, StepConnectorProps>(function StepConnector(props, ref) {
  const theme = useUiTheme();
  return <View ref={ref} testID={props['data-testid']} style={connectorStyle(theme, props)} />;
});

StepConnectorComponent.displayName = 'StepConnector';

function contentText(theme: UiTheme): { title: TextStyle; description: TextStyle } {
  return {
    title: {
      ...muiTypeStyle(theme, 'body1', TITLE_FONT_SIZE),
      fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`,
      color: theme.palette.text.primary,
      marginBottom: theme.spacing(0.5),
    },
    description: { ...muiTypeStyle(theme, 'body1', DESCRIPTION_FONT_SIZE), color: theme.palette.text.secondary },
  };
}

/** The content's box per orientation: beside the indicator in a row, under it in a column. */
export function contentStyle(theme: UiTheme, orientation: WorkflowStepOrientation, disabled: boolean): ViewStyle {
  const vertical = orientation === 'vertical';
  return {
    flexDirection: 'column',
    alignItems: vertical ? 'flex-start' : 'center',
    marginTop: vertical ? theme.spacing(1) : theme.spacing(0.5),
    marginLeft: vertical ? 0 : theme.spacing(1),
    minWidth: 0,
    flexShrink: 1,
    flexGrow: 1,
    // Beside the indicator, the text and the rule split the row's room evenly, as on the web.
    ...(vertical ? {} : { flexBasis: 0 }),
    ...(disabled ? { opacity: DISABLED_OPACITY } : {}),
  };
}

/**
 * Step content: the title and the description. Inert on purpose (FUT-2773):
 * the indicator is the step's one interactive element. Each line stays one
 * line and ends in an ellipsis inside its own step's box, as on the web.
 */
const StepContentComponent = React.forwardRef<View, StepContentProps>(function StepContent(
  { step, orientation, disabled, 'data-testid': testID },
  ref,
) {
  const theme = useUiTheme();
  const text = contentText(theme);
  const align: TextStyle = { textAlign: orientation === 'vertical' ? 'left' : 'center' };
  return (
    <View ref={ref} testID={testID} style={contentStyle(theme, orientation, Boolean(disabled || step.disabled))}>
      <RNText numberOfLines={1} style={[text.title, align]}>
        {step.title}
      </RNText>
      {step.description ? (
        <RNText numberOfLines={1} style={[text.description, align]}>
          {step.description}
        </RNText>
      ) : null}
    </View>
  );
});

StepContentComponent.displayName = 'StepContent';

/** One row's box: the indicator, its text and its connector side by side, or stacked. */
export function rowStyle(orientation: WorkflowStepOrientation, isLast: boolean): ViewStyle {
  const vertical = orientation === 'vertical';
  return {
    flexDirection: vertical ? 'column' : 'row',
    alignItems: vertical ? 'flex-start' : 'center',
    position: 'relative',
    minWidth: 0,
    ...(!vertical && !isLast ? { flex: 1 } : { flexShrink: 1 }),
  };
}

export { StepConnectorComponent, StepContentComponent, StepIndicatorComponent };
