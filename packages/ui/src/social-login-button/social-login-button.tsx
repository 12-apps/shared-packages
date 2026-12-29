"use client";

import * as React from 'react';
import Box from '@mui/material/Box/index.js';
import Stack from '@mui/material/Stack/index.js';
import { useTheme, type Theme } from '@mui/material/styles/index.js';
import { Button } from '../components/form/Button';
import { Card, CardContent } from '../components/layout/Card';
import { Heading } from '../components/typography/Heading';
import { Text } from '../components/typography/Text';
import { Separator } from '../components/layout/Separator';
import { EN_US_SOCIAL_LOGIN_COPY } from '../en-US.form';
import { EN_US_SOCIAL_LOGIN_LABELS } from '../copy/en-US.social-login';
import { BOUNDARY_MIN_CONTRAST, holdContrast } from '../components/form/Button/Button.hover';
import { blend } from '../tokens/color';
import { SOCIAL_BRAND } from '../tokens/social-brand.core';
import type { UiInk } from '../tokens/ui-ink';
import { absoluteInk } from '../tokens/ink';
import { rem, sxRem } from '../tokens/relative';
import {
  SOCIAL_PROVIDER_LOOK,
  type SocialLoginButtonBaseProps,
  type SocialLoginContainerBaseProps,
  type SocialProvider,
} from './social-login-button.base';
import {
  SOCIAL_BUTTON_GAP_UNITS,
  SOCIAL_BUTTON_MIN_HEIGHT,
  SOCIAL_CARD_MAX_WIDTH,
  SOCIAL_LOGO_SIZE,
} from './social-login-button.metrics';
import { APPLE_LOGO_PATH, FACEBOOK_LOGO_PATH, GOOGLE_LOGO_PATHS, SOCIAL_LOGO_VIEW_BOX } from './social-login-logo-paths';

export type { SocialProvider } from './social-login-button.base';

/** The providers' colours: the host's `uiInk.socialBrand` whole, or the default. Not `uiInk(theme)`, which loads every named set. */
const socialBrand = (theme: Theme): UiInk['socialBrand'] => theme.uiInk?.socialBrand ?? SOCIAL_BRAND;

/** A provider logo's box: 20 design px square, through the type scale. */
const logoStyle = (theme: Theme): React.CSSProperties => ({ width: rem(theme, SOCIAL_LOGO_SIZE), height: rem(theme, SOCIAL_LOGO_SIZE) });

/**
 * SVG Icons for social providers
 */
const GoogleIcon = (): React.ReactElement => {
  const theme = useTheme();
  const logo = socialBrand(theme).googleLogo;
  return (
    <svg style={logoStyle(theme)} viewBox={SOCIAL_LOGO_VIEW_BOX} fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d={GOOGLE_LOGO_PATHS.blue}
        fill={logo.blue}
      />
      <path
        d={GOOGLE_LOGO_PATHS.green}
        fill={logo.green}
      />
      <path
        d={GOOGLE_LOGO_PATHS.yellow}
        fill={logo.yellow}
      />
      <path
        d={GOOGLE_LOGO_PATHS.red}
        fill={logo.red}
      />
    </svg>
  );
};

const FacebookIcon = (): React.ReactElement => {
  const theme = useTheme();
  const { logo } = socialBrand(theme).facebook;
  return (
    <svg style={logoStyle(theme)} viewBox={SOCIAL_LOGO_VIEW_BOX} fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d={FACEBOOK_LOGO_PATH}
        fill={logo}
      />
    </svg>
  );
};

const AppleIcon = (): React.ReactElement => (
  <svg style={logoStyle(useTheme())} viewBox={SOCIAL_LOGO_VIEW_BOX} fill="currentColor" xmlns="http://www.w3.org/2000/svg">
    <path d={APPLE_LOGO_PATH} />
  </svg>
);

/**
 * Google's logo on a disabled button: one flat grey, faded (FUT-2393).
 *
 * The G is drawn in Google's four colours, hard-coded in its SVG, so MUI
 * greying a disabled button's label left a full-colour G beside it. The grey
 * label still said the button could not be pressed; an icon-only button has no
 * label, and read as ready to tap.
 *
 * `brightness(0)` draws the G in one flat colour, as Google's own disabled
 * button does, and the theme's `disabledOpacity` fades it, the step MUI dims a
 * disabled control by. `grayscale` would not do: it turns the four colours four
 * different greys, and the yellow arc all but vanished (1.26:1 against white).
 *
 * Google's alone: Facebook's and Apple's logos are drawn in the button's
 * `currentColor`, so they grey with the label by themselves, and fading them
 * again would all but erase them. Keyed on `.Mui-disabled`, the class MUI greys
 * the label by, so the logo and the label always agree. A loading button
 * carries it too, but its spinner replaces the logo slot.
 */
const GOOGLE_LOGO_WHEN_DISABLED_SX = {
  '&.Mui-disabled .MuiButton-startIcon': {
    filter: 'brightness(0)',
    opacity: (theme: Theme) => theme.palette.action.disabledOpacity,
  },
} as const;

/**
 * The ink of a Google button that cannot be pressed: its label and its spinner
 * (`color="inherit"`), on the white fill it keeps.
 *
 * MUI's disabled ink is the theme's: in dark it is white at 30%, which on
 * Google's white fill read 1.03:1, a blank box with neither label nor spinner
 * (FUT-7869). Google's own text faded by the theme's `disabledOpacity`, held
 * at 3:1 on the fill (stepped darker until it does), reads the same in light
 * and dark: still visibly inactive, never invisible.
 */
const googleInactiveInk = (theme: Theme): string => {
  const { background, text } = socialBrand(theme).google;
  const faded = blend(background, text, theme.palette.action.disabledOpacity);
  return holdContrast(faded, [background], BOUNDARY_MIN_CONTRAST, absoluteInk(theme));
};

const GOOGLE_INK_WHEN_DISABLED_SX = {
  '&.Mui-disabled': { color: googleInactiveInk },
} as const;

/**
 * Facebook's logo in its button's own colour (FUT-2393).
 *
 * `FacebookIcon` is the blue roundel, drawn in #1877F2 with the "f" cut out of
 * it. On the button's own blue the roundel vanished: a label beside nothing,
 * and an icon-only button an empty blue slab. In `currentColor` it is the white
 * roundel Facebook's own button carries, and a disabled button greys it with
 * the label. Set on the button rather than in `FacebookIcon`, which a host may
 * draw on a white page.
 */
const FACEBOOK_LOGO_IN_BUTTON_COLOUR_SX = {
  '& .MuiButton-startIcon path': { fill: 'currentColor' },
} as const;

/** A provider's own colour, read from the theme's `uiInk.socialBrand` as an `sx` value. */
const brand =
  (pick: (colours: UiInk['socialBrand']) => string) =>
  (theme: Theme): string =>
    pick(socialBrand(theme));

interface ProviderConfig {
  Icon: () => React.ReactElement;
  variant: 'solid' | 'outline' | 'ghost';
  color: 'primary' | 'secondary' | 'neutral';
  sx?: object;
}

const providerConfig: Record<SocialProvider, ProviderConfig> = {
  google: {
    Icon: GoogleIcon,
    ...SOCIAL_PROVIDER_LOOK.google,
    sx: {
      backgroundColor: brand((c) => c.google.background),
      color: brand((c) => c.google.text),
      borderColor: brand((c) => c.google.border),
      '&:hover': {
        backgroundColor: brand((c) => c.google.hover),
        borderColor: brand((c) => c.google.hoverBorder),
      },
      ...GOOGLE_LOGO_WHEN_DISABLED_SX,
      ...GOOGLE_INK_WHEN_DISABLED_SX,
    },
  },
  facebook: {
    Icon: FacebookIcon,
    ...SOCIAL_PROVIDER_LOOK.facebook,
    sx: {
      backgroundColor: brand((c) => c.facebook.background),
      color: brand((c) => c.facebook.text),
      '&:hover': {
        backgroundColor: brand((c) => c.facebook.hover),
      },
      ...FACEBOOK_LOGO_IN_BUTTON_COLOUR_SX,
    },
  },
  apple: {
    Icon: AppleIcon,
    ...SOCIAL_PROVIDER_LOOK.apple,
    sx: {
      backgroundColor: brand((c) => c.apple.background),
      color: brand((c) => c.apple.text),
      '&:hover': {
        backgroundColor: brand((c) => c.apple.hover),
      },
    },
  },
};

export type SocialLoginButtonProps = SocialLoginButtonBaseProps;

/**
 * What an icon-only social button changes: the logo centred, with no gap
 * reserved for a label and no margin MUI keeps beside a start icon.
 */
const ICON_ONLY_SX = {
  justifyContent: 'center',
  gap: 0,
  '& .MuiButton-startIcon': { margin: 0 },
} as const;

/**
 * Social login button using UI package Button component
 */
export const SocialLoginButton = React.forwardRef<HTMLButtonElement, SocialLoginButtonProps>(
  (
    {
      provider,
      onClick,
      loading = false,
      disabled = false,
      fullWidth = true,
      copy = EN_US_SOCIAL_LOGIN_COPY,
      dataTestId,
      iconOnly = false,
    },
    ref,
  ) => {
    const config = providerConfig[provider];
    const label = copy[provider];

    return (
      <Button
        ref={ref}
        variant={config.variant}
        color={config.color}
        size="lg"
        loading={loading}
        disabled={disabled}
        onClick={onClick}
        icon={<config.Icon />}
        dataTestId={dataTestId}
        fullWidth={fullWidth}
        {...(iconOnly ? { 'aria-label': label, title: label } : {})}
        sx={{
          minHeight: sxRem(SOCIAL_BUTTON_MIN_HEIGHT),
          justifyContent: 'flex-start',
          gap: SOCIAL_BUTTON_GAP_UNITS,
          ...(iconOnly ? ICON_ONLY_SX : {}),
          ...config.sx,
        }}
      >
        {iconOnly ? undefined : label}
      </Button>
    );
  }
);

SocialLoginButton.displayName = 'SocialLoginButton';

/**
 * Container for social login buttons with optional divider
 */
export type SocialLoginContainerProps = SocialLoginContainerBaseProps;

/**
 * The card's cap as CSS. `sx` reads a number of 1 or less as a fraction of the
 * parent, and that stays so; any other number is design px, through the type
 * scale; a string is as given.
 */
function cardMaxWidth(theme: Theme, value: number | string): string {
  if (typeof value !== 'number') return value;
  return value <= 1 && value !== 0 ? `${value * 100}%` : rem(theme, value);
}

export function SocialLoginContainer({
  children,
  title = EN_US_SOCIAL_LOGIN_LABELS.title,
  subtitle,
  showDivider = false,
  dividerText = EN_US_SOCIAL_LOGIN_LABELS.divider,
  maxWidth,
}: SocialLoginContainerProps): React.ReactElement {
  const theme = useTheme();
  return (
    // `width: 100%` is what makes the cap below mean anything. Every caller
    // centres this card in a flex column (`Container variant="centered"` does),
    // and a flex item under `align-items: center` sizes to its CONTENT — so the
    // card sat at whatever the longest label happened to need, ~267px, at every
    // viewport from 390 to 1280. The 400 was never reached, which is why raising
    // it would have changed nothing; the card had no width to cap.
    <Card variant="elevated" borderRadius="lg" sx={{ width: '100%', maxWidth: cardMaxWidth(theme, maxWidth ?? SOCIAL_CARD_MAX_WIDTH) }}>
      <CardContent>
        <Stack spacing={3} sx={{ width: '100%' }}>
          {title && (
            <Box sx={{ textAlign: 'center' }}>
              <Heading level="h2">
                {title}
              </Heading>
              {subtitle && (
                <Text color="secondary" size="sm">
                  {subtitle}
                </Text>
              )}
            </Box>
          )}

          <Stack spacing={2}>
            {children}
          </Stack>

          {showDivider && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <Separator />
              <Text color="secondary" size="sm">
                {dividerText}
              </Text>
              <Separator />
            </Box>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

export { GoogleIcon, FacebookIcon, AppleIcon };
