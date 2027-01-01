import * as React from 'react';
import { ScrollView, Text as RNText, useWindowDimensions, View, type TextStyle, type ViewStyle } from 'react-native';

import {
  CONFIGURED_CONTENT_MARGIN_TOP_UNITS,
  CONFIGURED_PADDING_UNITS,
  HERO_GAP_UNITS,
  IN_PROGRESS_GAP_UNITS,
  SECTION_ONBOARDING_TEST_ID,
  STEPS_PADDING_BOTTOM_UNITS,
  SUMMARY_GAP_UNITS,
  SUMMARY_ICON_SIZE,
  summaryDirection,
} from './SectionOnboarding.metrics';
import type { SectionOnboardingProps } from './SectionOnboarding.types.native';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import type { InlineLevel } from '../../../platform/inline-level';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import { markHere } from '../../../tokens/words-on-fill';
import type { UiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';
import { EmptyState } from '../EmptyState/EmptyState.native';
import { Stepper } from '../Stepper/Stepper.native';
import { CONNECTOR_MARGIN, CONNECTOR_MIN, STEP_MIN_WIDTH } from '../Stepper/Stepper.metrics';

/** react-native-web drops a bare `data-status`; `dataSet` is how it reaches the DOM. */
const statusData = (status: string): object => ({ dataSet: { status } });

/** The web's `subtitle1` `h3` in medium weight: the configured summary's heading. */
export function summaryTitleStyle(theme: UiTheme): TextStyle {
  return {
    ...muiTypeStyle(theme, 'subtitle1'),
    fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`,
    color: theme.palette.text.primary,
  };
}

/** The web's `body2` in the muted ink: the configured summary's line. */
export function summaryLineStyle(theme: UiTheme): TextStyle {
  return { ...muiTypeStyle(theme, 'body2'), color: theme.palette.text.secondary };
}

/** The configured card: a 1px divider edge, the theme's small radius, 16px padding. */
export function configuredCardStyle(theme: UiTheme): ViewStyle {
  return {
    padding: theme.spacing(CONFIGURED_PADDING_UNITS),
    borderRadius: theme.radius.md,
    borderWidth: 1,
    borderStyle: 'solid',
    borderColor: theme.palette.divider,
  };
}

/**
 * The steps' width in a scroller `width` wide: the scroller's own when the steps fit
 * at their floor (each `sm` step's stop, each connector's shortest dash and margins),
 * none (`null`) when they do not, so a long run keeps its natural width and scrolls
 * rather than squeezing a caption word to the floor. A sideways scroller lays its
 * content out at its widest otherwise, and labels that would wrap to fit, as the
 * web's do, would push it past the edge instead (5px at 320, FUT-7862).
 */
export function stepsTrackWidth(count: number, width: number): number | null {
  const floor = count * STEP_MIN_WIDTH.sm + Math.max(count - 1, 0) * (CONNECTOR_MIN + 2 * CONNECTOR_MARGIN);
  return floor <= width ? width : null;
}

type StepsProps = Pick<SectionOnboardingProps, 'steps' | 'activeStepId' | 'completedStepIds'> & { testId: string };

/** The setup steps over the hero or the form, in a sideways scroller. Nothing when there are none. */
function OnboardingSteps({ steps, activeStepId, completedStepIds, testId }: StepsProps): React.JSX.Element | null {
  const theme = useUiTheme();
  const [width, setWidth] = React.useState<number | null>(null);
  const trackWidth = width === null || !steps ? null : stepsTrackWidth(steps.length, width);
  if (!steps || steps.length === 0) return null;
  // Preview mode (no active step): the first one is lit, so the flow reads left to right.
  const activeId = activeStepId ?? steps[0]?.id ?? '';
  return (
    <ScrollView
      horizontal
      style={{ width: '100%' }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      // At least the section's width, as the web's stepper is: its connectors share what is left, and a run too long for it still scrolls sideways.
      contentContainerStyle={{ flexGrow: 1, paddingBottom: theme.spacing(STEPS_PADDING_BOTTOM_UNITS) }}
    >
      <View testID={`${testId}-steps-track`} style={trackWidth === null ? { flexGrow: 1 } : { width: trackWidth }}>
        <Stepper
          steps={steps}
          activeId={activeId}
          completed={new Set(completedStepIds ?? [])}
          size="sm"
          testID={`${testId}-steps`}
        />
      </View>
    </ScrollView>
  );
}

interface SummaryProps {
  heading: string;
  summary: React.ReactNode;
  testId: string;
  expanded: boolean;
  onToggle: () => void;
  toggleLabel: string;
  hasChildren: boolean;
}

/** The compact "already connected" header: a row from `sm` up, a column below. */
function ConfiguredSummary({ heading, summary, testId, expanded, onToggle, toggleLabel, hasChildren }: SummaryProps): React.JSX.Element {
  const theme = useUiTheme();
  const { width } = useWindowDimensions();
  const direction = summaryDirection(width, theme.breakpoints.sm);
  return (
    <View
      testID={`${testId}-summary`}
      style={{
        flexDirection: direction,
        alignItems: direction === 'row' ? 'center' : 'flex-start',
        gap: theme.spacing(SUMMARY_GAP_UNITS),
      }}
    >
      <Icon name="CheckCircle" size={SUMMARY_ICON_SIZE} color={markHere(theme, theme.palette.success)} />
      <View style={{ minWidth: 0, flexShrink: 1 }}>
        <RNText role="heading" {...webAria({ 'aria-level': 3 })} style={summaryTitleStyle(theme)}>
          {heading}
        </RNText>
        {summary ? <SummaryLine summary={summary} theme={theme} /> : null}
      </View>
      {hasChildren ? (
        <Button variant="outline" color="primary" size="sm" onClick={onToggle} aria-expanded={expanded} testID={`${testId}-edit-toggle`}>
          {toggleLabel}
        </Button>
      ) : null}
    </View>
  );
}

/** A string summary is set in `body2`; anything else (a chip, a row) is drawn as it is. */
function SummaryLine({ summary, theme }: { summary: React.ReactNode; theme: UiTheme }): React.JSX.Element {
  if (typeof summary === 'string' || typeof summary === 'number') {
    return <RNText style={summaryLineStyle(theme)}>{summary}</RNText>;
  }
  return <View style={{ alignItems: 'flex-start' }}>{summary}</View>;
}

/** Configured: the summary, and the form behind the edit toggle (unmounted while closed). */
function ConfiguredView(props: SectionOnboardingProps & { testId: string }): React.JSX.Element {
  const { title, configuredTitle, configuredSummary, editLabel, collapseLabel, defaultExpanded = false, children, style, testId } = props;
  const theme = useUiTheme();
  const [expanded, setExpanded] = React.useState(defaultExpanded);
  return (
    <View testID={testId} {...statusData('configured')} style={[configuredCardStyle(theme), style]}>
      <ConfiguredSummary
        heading={configuredTitle ?? title}
        summary={configuredSummary}
        testId={testId}
        expanded={expanded}
        onToggle={() => setExpanded((was) => !was)}
        toggleLabel={expanded ? collapseLabel : editLabel}
        hasChildren={Boolean(children)}
      />
      {children && expanded ? (
        <View testID={`${testId}-content`} style={{ marginTop: theme.spacing(CONFIGURED_CONTENT_MARGIN_TOP_UNITS) }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

/** In progress, or a hero the visitor started: the live steps and the form. */
function InProgressView(props: SectionOnboardingProps & { testId: string; statusAttr: string }): React.JSX.Element {
  const { steps, activeStepId, completedStepIds, children, style, testId, statusAttr } = props;
  const theme = useUiTheme();
  return (
    <View testID={testId} {...statusData(statusAttr)} style={[{ gap: theme.spacing(IN_PROGRESS_GAP_UNITS) }, style]}>
      <OnboardingSteps steps={steps} activeStepId={activeStepId} completedStepIds={completedStepIds} testId={testId} />
      {children ? <View testID={`${testId}-content`}>{children}</View> : null}
    </View>
  );
}

/** Unconfigured: the step preview and the `EmptyState` hero with its call to action. */
function HeroView(props: SectionOnboardingProps & { testId: string; onStart: () => void }): React.JSX.Element {
  const { title, description, illustration, primaryAction, startLabel, secondaryAction, helpLink, children, style, testId, onStart } = props;
  const theme = useUiTheme();
  // With no primaryAction of the caller's, the built-in one reveals the form in place.
  const heroPrimary = primaryAction ?? (children ? { label: startLabel, onClick: onStart } : undefined);
  return (
    <View testID={testId} {...statusData('unconfigured')} style={[{ gap: theme.spacing(HERO_GAP_UNITS) }, style]}>
      <OnboardingSteps
        steps={props.steps}
        activeStepId={props.activeStepId}
        completedStepIds={props.completedStepIds}
        testId={testId}
      />
      <EmptyState
        variant={illustration ? 'illustrated' : 'action'}
        title={title}
        description={description}
        illustration={illustration}
        primaryAction={heroPrimary}
        secondaryAction={secondaryAction}
        helpLink={helpLink}
        dataTestId={`${testId}-hero`}
      />
    </View>
  );
}

/**
 * The native `SectionOnboarding`: one configurable section drawn three ways by
 * `status` (a hero, the steps with the form, or a compact summary with the form
 * behind a toggle), composed of the native `EmptyState`, `Stepper` and `Button`.
 */
export const SectionOnboarding: React.FC<SectionOnboardingProps> = (props) => {
  // Lets the hero reveal the form in place, with no state of the caller's.
  const [started, setStarted] = React.useState(false);
  const testId = resolveTestId(props) || SECTION_ONBOARDING_TEST_ID;
  if (props.status === 'configured') return <ConfiguredView {...props} testId={testId} />;
  if (props.status === 'in-progress' || started) {
    return <InProgressView {...props} testId={testId} statusAttr={props.status === 'in-progress' ? 'in-progress' : 'started'} />;
  }
  return <HeroView {...props} testId={testId} onStart={() => setStarted(true)} />;
};

SectionOnboarding.displayName = 'SectionOnboarding';
(SectionOnboarding as InlineLevel).inlineLevel = false;
