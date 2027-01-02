/**
 * The native `SocialLoginButton` and `SocialLoginContainer`: the web's
 * provider sign-in, on the native `Button`, `Card`, `Heading`, `Text` and
 * `Stack`. The same contract: each provider in its own brand colours (from
 * `SOCIAL_BRAND`), the label the host's (`copy`), a disabled or loading button
 * in the theme's disabled paint, logo included, and an icon-only button that
 * keeps the label as its name.
 */
import * as React from 'react';
import {
  type PressableStateCallbackType,
  type StyleProp,
  Text as RNText,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';

import { SOCIAL_PROVIDER_LOOK, type SocialProvider } from './social-login-button.base';
import {
  SOCIAL_BUTTON_GAP_UNITS,
  SOCIAL_BUTTON_MIN_HEIGHT,
  SOCIAL_CARD_MAX_WIDTH,
  SOCIAL_DIVIDER_RULE,
  SOCIAL_DIVIDER_RULE_MARGIN,
} from './social-login-button.metrics';
import type {
  SocialLoginButtonProps,
  SocialLoginContainerProps,
  SocialLogoProps,
} from './social-login-button.types.native';
import { AppleIcon, FacebookIcon, GoogleIcon } from './social-login-logos.native';
import { Button } from '../components/form/Button/Button.native';
import { buttonLabelType } from '../components/form/Button/Button.native.label';
import { BUTTON_LABEL_WRAP } from '../components/form/Button/Button.native.loading';
import { Card } from '../components/layout/Card/Card.native';
import { CardContent } from '../components/layout/Card/CardParts.native';
import { Stack } from '../components/layout/Stack/Stack.native';
import { Heading } from '../components/typography/Heading/Heading.native';
import { Text } from '../components/typography/Text/Text.native';
import { EN_US_SOCIAL_LOGIN_COPY } from '../en-US.form';
import { EN_US_SOCIAL_LOGIN_LABELS } from '../copy/en-US.social-login';
import type { InlineLevel } from '../platform/inline-level';
import { useUiTheme } from '../provider/use-ui-theme.native';
import { SOCIAL_BRAND } from '../tokens/social-brand.core';
import type { UiTheme } from '../tokens/theme';
import { tooltipHint, tooltipHold, type TooltipHoldRuled } from '../platform/tooltip-press';

/** A provider's brand paint: at rest, pressed (the web's hover), and its label's ink. */
interface BrandPaint {
  rest: ViewStyle;
  pressed: ViewStyle;
  text: string;
}

const BRAND: Record<SocialProvider, BrandPaint> = {
  google: {
    rest: { backgroundColor: SOCIAL_BRAND.google.background, borderColor: SOCIAL_BRAND.google.border },
    pressed: { backgroundColor: SOCIAL_BRAND.google.hover, borderColor: SOCIAL_BRAND.google.hoverBorder },
    text: SOCIAL_BRAND.google.text,
  },
  facebook: {
    rest: { backgroundColor: SOCIAL_BRAND.facebook.background },
    pressed: { backgroundColor: SOCIAL_BRAND.facebook.hover },
    text: SOCIAL_BRAND.facebook.text,
  },
  apple: {
    rest: { backgroundColor: SOCIAL_BRAND.apple.background },
    pressed: { backgroundColor: SOCIAL_BRAND.apple.hover },
    text: SOCIAL_BRAND.apple.text,
  },
};

const LOGO: Record<SocialProvider, (props: SocialLogoProps) => React.ReactElement> = {
  google: GoogleIcon,
  facebook: FacebookIcon,
  apple: AppleIcon,
};

/**
 * The logo's colour in the button. Google's G keeps its four colours while the
 * button can be pressed and goes one flat disabled grey when it cannot
 * (FUT-2393). Facebook's and Apple's are drawn in the label's ink, as the web's
 * `currentColor`: Facebook's blue roundel would vanish on its blue button.
 */
function logoColour(provider: SocialProvider, ink: string, inactive: boolean): string | undefined {
  return provider === 'google' && !inactive ? undefined : ink;
}

/**
 * The label: the `lg` Button's own type (`buttonLabelType`, centred), in the
 * provider's ink (or the disabled ink), wrapping as the Button's `wrapLabel`
 * does and never cut: at 320 a one-line label lost the provider's name
 * ("Continuar com o G…"). The ink is the one thing the Button cannot set.
 */
function labelStyle(theme: UiTheme, ink: string): TextStyle {
  return { ...buttonLabelType(theme, 'lg'), ...BUTTON_LABEL_WRAP, color: ink };
}

/**
 * The button's box over the Button's own paint: the 48 floor, the logo at the
 * start (centred when alone), and the brand fill only while it can be pressed,
 * so a disabled or loading button wears the theme's disabled paint, as the
 * web's `.Mui-disabled` wins over its `sx`.
 */
function boxStyle(theme: UiTheme, paint: BrandPaint, iconOnly: boolean, inactive: boolean) {
  const layout: ViewStyle = {
    minHeight: SOCIAL_BUTTON_MIN_HEIGHT,
    justifyContent: iconOnly ? 'center' : 'flex-start',
    gap: iconOnly ? 0 : theme.spacing(SOCIAL_BUTTON_GAP_UNITS),
  };
  return ({ pressed }: PressableStateCallbackType): StyleProp<ViewStyle> => [
    layout,
    inactive ? null : paint.rest,
    inactive || !pressed ? null : paint.pressed,
  ];
}

/** A provider's sign-in button. */
export const SocialLoginButton = React.forwardRef<View, SocialLoginButtonProps>(
  (given, ref) => {
    const {
      provider,
      onClick,
      loading = false,
      disabled = false,
      fullWidth = true,
      copy = EN_US_SOCIAL_LOGIN_COPY,
      dataTestId,
      iconOnly = false,
    } = given;
    const theme = useUiTheme();
    const paint = BRAND[provider];
    const Logo = LOGO[provider];
    const label = copy[provider];
    const inactive = loading || disabled;
    const ink = inactive ? theme.palette.action.disabled : paint.text;
    return (
      <Button
        ref={ref}
        {...SOCIAL_PROVIDER_LOOK[provider]}
        size="lg"
        loading={loading}
        disabled={disabled}
        onClick={onClick}
        {...tooltipHold(given)}
        accessibilityHint={tooltipHint(given)}
        icon={<Logo color={logoColour(provider, ink, inactive)} />}
        dataTestId={dataTestId}
        fullWidth={fullWidth}
        aria-label={label}
        style={boxStyle(theme, paint, iconOnly, inactive)}
      >
        {iconOnly ? undefined : (
          <RNText style={labelStyle(theme, ink)}>
            {label}
          </RNText>
        )}
      </Button>
    );
  },
);
SocialLoginButton.displayName = 'SocialLoginButton';
(SocialLoginButton as TooltipHoldRuled).takesTooltipHold = true;
(SocialLoginButton as InlineLevel).inlineLevel = ({ fullWidth }) => fullWidth === false;

/**
 * The card's cap. A number of 1 or less is a fraction of the parent, as on
 * the web; any other number is px; a string is a percentage or px (`'480px'`).
 * Any other string (`'30rem'`) has no meaning to React Native: the default cap.
 */
export function cardMaxWidth(value: number | string | undefined): ViewStyle['maxWidth'] {
  if (value === undefined) return SOCIAL_CARD_MAX_WIDTH;
  if (typeof value === 'number') return value <= 1 && value !== 0 ? `${value * 100}%` : value;
  if (/^\d+(\.\d+)?%$/.test(value)) return value as `${number}%`;
  const px = /^(\d+(?:\.\d+)?)(px)?$/.exec(value);
  return px ? Number(px[1]) : SOCIAL_CARD_MAX_WIDTH;
}

/** A thin rule either side of the divider word: the web's default `Separator`. */
function Rule(): React.ReactElement {
  const theme = useUiTheme();
  return (
    <View
      style={{
        flex: 1,
        height: SOCIAL_DIVIDER_RULE,
        marginVertical: SOCIAL_DIVIDER_RULE_MARGIN,
        backgroundColor: theme.palette.divider,
      }}
    />
  );
}

/** The card a sign-in screen's providers sit on: a title, the buttons, and an optional "or" divider below. */
export function SocialLoginContainer({
  children,
  title = EN_US_SOCIAL_LOGIN_LABELS.title,
  subtitle,
  showDivider = false,
  dividerText = EN_US_SOCIAL_LOGIN_LABELS.divider,
  maxWidth,
  style,
}: SocialLoginContainerProps): React.ReactElement {
  return (
    <Card variant="elevated" borderRadius="lg" style={[{ width: '100%', maxWidth: cardMaxWidth(maxWidth) }, style]}>
      <CardContent>
        <Stack gap={3}>
          {title ? (
            <Stack>
              <Heading level="h2" align="center">
                {title}
              </Heading>
              {subtitle ? (
                <Text color="secondary" size="sm" align="center">
                  {subtitle}
                </Text>
              ) : null}
            </Stack>
          ) : null}
          <Stack gap={2}>{children}</Stack>
          {showDivider ? (
            <Stack direction="row" align="center" gap={2}>
              <Rule />
              <Text color="secondary" size="sm">
                {dividerText}
              </Text>
              <Rule />
            </Stack>
          ) : null}
        </Stack>
      </CardContent>
    </Card>
  );
}
(SocialLoginContainer as InlineLevel).inlineLevel = false;
