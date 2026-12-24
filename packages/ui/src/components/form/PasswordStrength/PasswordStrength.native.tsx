import * as React from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import {
  buildSuggestions,
  calculatePasswordStrength,
  DEFAULT_MIN_LENGTH,
  defaultRequirements,
  evaluateRequirements,
  getStrengthLabel,
  requirementRows,
} from './PasswordStrength.scoring';
import { GradientFill, StrengthMeter, tonePalette } from './PasswordStrength.meter.native';
import { CONTAINER, MOTION, PILL, REQUIREMENT, strengthGlyph, strengthTone } from './PasswordStrength.metrics';
import type { PasswordStrengthProps } from './PasswordStrength.types.native';
import type { PasswordStrengthCopy } from '../../../copy';
import { EN_US_PASSWORD_STRENGTH_COPY } from '../../../en-US.form';
import CheckCircle from '../../../icons/glyphs/CheckCircle';
import Security from '../../../icons/glyphs/Security';
import Warning from '../../../icons/glyphs/Warning';
import { Icon } from '../../../icons/Icon.native';
import { useLoopedProgress } from '../../../platform/animation';
import { useAnnouncement } from '../../../platform/announce.native';
import { useChangedText } from '../../../platform/changed-text.native';
import { easeEachHalf, useEntrance } from '../../../platform/entrance.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId } from '../../../platform/test-id';
import { OnPageTheme } from '../../../provider/PageTheme.native';
import { pageAround } from '../../../tokens/page-around';
import type { Ground } from '../../../tokens/surface-theme';
import type { UiTheme } from '../../../tokens/theme';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import { CHIP_FONT_SIZE, CHIP_RADIUS, CHIP_SIZES } from '../../data-display/Chip/Chip.metrics';
import { VISUALLY_HIDDEN_NATIVE_STYLE } from '../../utility/VisuallyHidden/VisuallyHidden.native';

const PILL_GLYPHS = { CheckCircle, Security, Warning };

/** The band's name in its tone, breathing while `animated`. Its box grows with the word, which a chip's does not. */
function StrengthPill({ word, strength, animated }: { word: string; strength: number; animated: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const pulsing = !useReducedMotion() && animated;
  const lap = useLoopedProgress(pulsing, { durationMs: MOTION.pulseMs, easing: easeEachHalf });
  const breath = pulsing
    ? { opacity: lap.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, MOTION.pulseOpacity, 1] }) }
    : null;
  const tone = tonePalette(theme, strengthTone(strength));
  const ink = tone.main;
  const chip = CHIP_SIZES.small;
  return (
    <Animated.View
      testID="strength-pill"
      style={[
        styles.pill,
        {
          minHeight: chip.height * fontScale,
          borderRadius: CHIP_RADIUS,
          borderColor: alpha(ink, PILL.borderAlpha),
          backgroundColor: alpha(tintOf(tone), PILL.backgroundAlpha),
        },
        breath,
      ]}
    >
      <View style={{ marginLeft: chip.iconMarginLeft, marginRight: chip.iconMarginRight }}>
        <Icon
          glyph={PILL_GLYPHS[strengthGlyph(strength)]}
          size={chip.iconSize * fontScale}
          // MUI's own ink for the icon of a chip with no `color`.
          color={theme.palette.grey[theme.mode === 'light' ? 700 : 300]}
        />
      </View>
      <Text
        style={[
          muiTypeStyle(theme, 'body2'),
          styles.shrink,
          {
            fontSize: CHIP_FONT_SIZE,
            letterSpacing: 0,
            paddingHorizontal: chip.labelPadding,
            fontWeight: `${PILL.fontWeight}`,
            color: ink,
          },
        ]}
      >
        {word}
      </Text>
    </Animated.View>
  );
}

/**
 * The heading, and the live region with the band's name. The region is there
 * from the first render, empty while there is no password, so the first band is
 * heard; its words change with the band and not with each key. With the label
 * hidden the region stays, out of sight.
 */
function StrengthHeading({
  heading,
  shown,
  word,
  ...pill
}: {
  heading: string;
  shown: boolean;
  word: string;
  strength: number;
  animated: boolean;
}): React.JSX.Element {
  const theme = useUiTheme();
  if (!shown) {
    return (
      <Text role="status" aria-live="polite" testID="strength-status" style={VISUALLY_HIDDEN_NATIVE_STYLE}>
        {word}
      </Text>
    );
  }
  return (
    <View style={[styles.heading, { gap: theme.spacing(1) }]}>
      <Text style={[muiTypeStyle(theme, 'body2'), styles.shrink, { color: theme.palette.text.secondary }]}>{heading}</Text>
      <View role="status" aria-live="polite" testID="strength-status" style={styles.status}>
        {word ? <StrengthPill word={word} {...pill} /> : null}
      </View>
    </View>
  );
}

function ListHeading({ children }: { children: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Text
      style={[
        muiTypeStyle(theme, 'caption'),
        { fontWeight: `${MUI_FONT_WEIGHT_MEDIUM}`, color: theme.palette.text.secondary },
      ]}
    >
      {children}
    </Text>
  );
}

/** One requirement: "Uma letra maiúscula, atendido" in one stop, with the icon and the colour for the eye only. */
function RequirementItem({
  label,
  met,
  state,
  animated,
}: {
  label: string;
  met: boolean;
  state: string;
  animated: boolean;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const entrance = useEntrance(animated, { durationMs: MOTION.changeMs });
  const { success, action, text } = theme.palette;
  return (
    <Animated.View
      accessible
      role="listitem"
      style={[
        styles.requirement,
        {
          gap: theme.spacing(1),
          paddingVertical: theme.spacing(0.75),
          paddingHorizontal: theme.spacing(1),
          borderRadius: theme.radius.md,
          backgroundColor: met
            ? alpha(tintOf(success), REQUIREMENT.metAlpha)
            : alpha(action.disabled, REQUIREMENT.unmetAlpha),
          opacity: entrance,
          transform: [{ translateX: entrance.interpolate({ inputRange: [0, 1], outputRange: [MOTION.slideFrom, 0] }) }],
        },
      ]}
    >
      <Icon
        name={met ? 'Check' : 'Close'}
        size={REQUIREMENT.iconSize * fontScale}
        color={met ? success.main : text.disabled}
        style={styles.whole}
        testID={met ? 'check-icon' : 'close-icon'}
      />
      <Text style={[muiTypeStyle(theme, 'caption'), styles.shrink, { color: text.primary }]}>{label}</Text>
      <Text style={VISUALLY_HIDDEN_NATIVE_STYLE}>{state}</Text>
    </Animated.View>
  );
}

type RequirementsProps = Required<Pick<PasswordStrengthProps, 'value' | 'requirements' | 'animated'>> & {
  copy: PasswordStrengthCopy;
};

function Requirements({ copy, value, requirements, animated }: RequirementsProps): React.JSX.Element {
  const theme = useUiTheme();
  const checks = evaluateRequirements(value, requirements);
  const metWord = copy.requirementMet ?? EN_US_PASSWORD_STRENGTH_COPY.requirementMet;
  const unmetWord = copy.requirementUnmet ?? EN_US_PASSWORD_STRENGTH_COPY.requirementUnmet;
  return (
    <View style={{ gap: theme.spacing(1) }}>
      <ListHeading>{copy.requirementsHeading}</ListHeading>
      <View role="list" aria-label={copy.requirementsHeading} style={{ gap: theme.spacing(1) }}>
        {requirementRows(requirements, copy.requirements).map(({ check, label }) => (
          <RequirementItem
            key={check}
            label={label}
            met={checks[check]}
            state={checks[check] ? metWord : unmetWord}
            animated={animated}
          />
        ))}
      </View>
    </View>
  );
}

/** The tips for what the password still lacks; none while there is no password, or nothing left to say. */
function Suggestions({ copy, value, requirements }: Omit<RequirementsProps, 'animated'>): React.JSX.Element | null {
  const theme = useUiTheme();
  const tips = buildSuggestions(
    evaluateRequirements(value, requirements),
    copy.suggestions,
    // The minimum the check enforces, also when the caller set none.
    requirements.minLength || DEFAULT_MIN_LENGTH,
  );
  if (!value || tips.length === 0) return null;
  return (
    <View style={{ gap: theme.spacing(1) }}>
      <ListHeading>{copy.suggestionsHeading}</ListHeading>
      <View>
        {tips.map((tip) => (
          <Text
            key={tip}
            style={[muiTypeStyle(theme, 'caption'), { marginLeft: theme.spacing(2), color: theme.palette.warning.main }]}
          >
            • {tip}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** The band's name, or nothing while there is no password. */
const bandWord = (value: string, strength: number, bands: PasswordStrengthCopy['bands']): string =>
  value ? getStrengthLabel(strength, bands) : '';

/** The container's own gradient, inside a filled surface; on the page the theme is the page's already. */
const containerFill = (theme: UiTheme, paper: string): Ground | undefined =>
  pageAround(theme) ? { fills: [alpha(paper, CONTAINER.gradientFromAlpha), alpha(paper, CONTAINER.gradientToAlpha)] } : undefined;

/**
 * The native `PasswordStrength`: the web's meter, checklist and tips, scored by
 * the same rules (`PasswordStrength.scoring`).
 *
 * It shows and says what the password is like, never the password: `value` is
 * only scored, and no label, announcement or log is built from it.
 */
export function PasswordStrength({
  copy,
  value = '',
  showRequirements = true,
  requirements = defaultRequirements,
  showStrengthLabel = true,
  showSuggestions = false,
  variant = 'linear',
  animated = true,
  style,
  ...testIdProps
}: PasswordStrengthProps): React.JSX.Element {
  const theme = useUiTheme();
  const strength = calculatePasswordStrength(value, requirements);
  const word = bandWord(value, strength, copy.bands);
  // iOS has no live region, so there a new band is spoken outright; the one it opened with is not news.
  useAnnouncement(useChangedText(word), 'polite');
  const paper = theme.palette.background.paper;
  return (
    <View
      testID={resolveTestId(testIdProps)}
      style={[
        styles.container,
        {
          padding: theme.spacing(2),
          gap: theme.spacing(2),
          borderRadius: theme.radius.lg,
          borderColor: alpha(theme.palette.divider, CONTAINER.borderAlpha),
        },
        style,
      ]}
    >
      <GradientFill
        diagonal
        from={{ color: paper, opacity: CONTAINER.gradientFromAlpha }}
        to={{ color: paper, opacity: CONTAINER.gradientToAlpha }}
      />
      <OnPageTheme paper={false} fill={containerFill(theme, paper)}>
        <StrengthHeading
          heading={copy.strengthHeading}
          shown={showStrengthLabel}
          word={word}
          strength={strength}
          animated={animated}
        />
        <StrengthMeter variant={variant} label={copy.strengthHeading} band={word} strength={strength} animated={animated} />
        {showRequirements ? (
          <Requirements copy={copy} value={value} requirements={requirements} animated={animated} />
        ) : null}
        {showSuggestions ? <Suggestions copy={copy} value={value} requirements={requirements} /> : null}
      </OnPageTheme>
    </View>
  );
}

PasswordStrength.displayName = 'PasswordStrength';
(PasswordStrength as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  container: { width: '100%', borderWidth: 1, overflow: 'hidden' },
  heading: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center' },
  status: { maxWidth: '100%' },
  pill: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, maxWidth: '100%' },
  shrink: { flexShrink: 1 },
  /** Beside words that wrap, react-native-web would shrink the icon. */
  whole: { flexShrink: 0 },
  requirement: { flexDirection: 'row', alignItems: 'center' },
});
