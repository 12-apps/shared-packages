/**
 * The providers' logos on native, on `react-native-svg`, from the path data
 * the web draws (`social-login-logo-paths.ts`). Without a `color` each wears its
 * brand: Google's four colours, Facebook's blue roundel, Apple's apple in the
 * theme's text colour (the web's `currentColor`). With one, the whole logo is
 * that colour: how a button draws it in its label's ink.
 */
import * as React from 'react';
import Svg, { Path } from 'react-native-svg';

import { SOCIAL_LOGO_SIZE } from './social-login-button.metrics';
import { APPLE_LOGO_PATH, FACEBOOK_LOGO_PATH, GOOGLE_LOGO_PATHS, SOCIAL_LOGO_VIEW_BOX } from './social-login-logo-paths';
import type { SocialLogoProps } from './social-login-button.types.native';
import type { InlineLevel } from '../platform/inline-level';
import { useUiTheme } from '../provider/use-ui-theme.native';
import { SOCIAL_BRAND } from '../tokens/social-brand.core';

const GOOGLE_COLOURS = ['blue', 'green', 'yellow', 'red'] as const;

export function GoogleIcon({ color, testID }: SocialLogoProps): React.ReactElement {
  return (
    <Svg width={SOCIAL_LOGO_SIZE} height={SOCIAL_LOGO_SIZE} viewBox={SOCIAL_LOGO_VIEW_BOX} fill="none" testID={testID}>
      {GOOGLE_COLOURS.map((part) => (
        <Path key={part} d={GOOGLE_LOGO_PATHS[part]} fill={color ?? SOCIAL_BRAND.googleLogo[part]} />
      ))}
    </Svg>
  );
}

export function FacebookIcon({ color, testID }: SocialLogoProps): React.ReactElement {
  return (
    <Svg width={SOCIAL_LOGO_SIZE} height={SOCIAL_LOGO_SIZE} viewBox={SOCIAL_LOGO_VIEW_BOX} fill="none" testID={testID}>
      <Path d={FACEBOOK_LOGO_PATH} fill={color ?? SOCIAL_BRAND.facebook.logo} />
    </Svg>
  );
}

export function AppleIcon({ color, testID }: SocialLogoProps): React.ReactElement {
  const theme = useUiTheme();
  return (
    <Svg width={SOCIAL_LOGO_SIZE} height={SOCIAL_LOGO_SIZE} viewBox={SOCIAL_LOGO_VIEW_BOX} testID={testID}>
      <Path d={APPLE_LOGO_PATH} fill={color ?? theme.palette.text.primary} />
    </Svg>
  );
}

for (const logo of [GoogleIcon, FacebookIcon, AppleIcon]) (logo as InlineLevel).inlineLevel = true;
