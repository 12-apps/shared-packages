import * as React from 'react';
import { Image, StyleSheet, Text as RNText, View } from 'react-native';

import type { AppHeaderBrandBaseProps } from './AppHeader.base';
import { commaHsl, initialsOf, seenOver, toRgb } from './AppHeader.colors.core';
import { INITIALS_RATIO, INITIALS_TRACKING_EM, MARK_PX } from './AppHeader.metrics';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { decomposeColor } from '../../../tokens/color';
import { DARK_TEXT_PRIMARY, LIGHT_TEXT_PRIMARY, contrastText } from '../../../tokens/ink-over';
import type { UiTheme } from '../../../tokens/theme';
import { readableInk } from '../../data-display/HeatMap/heat-map-colors';

/** The caller's colour, or the theme's primary for none and for one that is not a colour, spelled as a device reads it. */
function seedOf(theme: UiTheme, seedColor: string | null | undefined): string {
  return commaHsl(seedColor && toRgb(seedColor, decomposeColor) ? seedColor : theme.palette.primary.main);
}

/**
 * The native mark: the logo when there is one, the name's initials on the brand
 * colour when there is not. Both take the same box, so the header does not move
 * when a logo arrives or fails to load.
 */
export function AppHeaderBrand({
  name,
  logoUrl,
  seedColor,
  size = 'md',
  shape = 'rounded',
  dataTestId = 'app-header-brand',
}: AppHeaderBrandBaseProps): React.JSX.Element {
  const theme = useUiTheme();
  const [broken, setBroken] = React.useState(false);
  // A logo that is swapped gets an attempt of its own, not the last one's failure.
  React.useEffect(() => setBroken(false), [logoUrl]);

  const edge = MARK_PX[size];
  const painted = seedOf(theme, seedColor);
  // The ink is picked on what the eye sees: a colour with an alpha, over the header's paper.
  const seed = seenOver(theme.palette.background.paper, painted, decomposeColor);
  const logo = broken ? null : logoUrl;
  const fontSize = Math.round(edge * INITIALS_RATIO);
  return (
    <View
      role="img"
      accessible
      aria-label={name}
      testID={dataTestId}
      style={[
        styles.mark,
        {
          width: edge,
          height: edge,
          borderRadius: shape === 'circle' ? '50%' : '30%',
          backgroundColor: logo ? theme.palette.action.hover : painted,
        },
      ]}
    >
      {logo ? (
        <Image
          source={{ uri: logo }}
          resizeMode="cover"
          accessible={false}
          onError={() => setBroken(true)}
          testID={`${dataTestId}-logo`}
          style={styles.logo}
        />
      ) : (
        <RNText
          aria-hidden
          // A picture in a fixed box, named by the mark: the reader's text size would cut it.
          allowFontScaling={false}
          testID={`${dataTestId}-initials`}
          style={{
            fontFamily: theme.typography.fontFamily,
            fontSize,
            lineHeight: edge,
            fontWeight: '700',
            letterSpacing: fontSize * INITIALS_TRACKING_EM,
            color: readableInk(theme, seed, [contrastText(seed), LIGHT_TEXT_PRIMARY, DARK_TEXT_PRIMARY, '#000']),
            userSelect: 'none',
          }}
        >
          {initialsOf(name)}
        </RNText>
      )}
    </View>
  );
}

AppHeaderBrand.displayName = 'AppHeaderBrand';
(AppHeaderBrand as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  mark: { flexShrink: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  logo: { width: '100%', height: '100%' },
});
