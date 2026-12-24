import * as React from 'react';
import { View } from 'react-native';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';

interface TintedPageProps {
  /** The page's colour in each mode. */
  tint: { light: string; dark: string };
  children: React.ReactNode;
}

/** The theme around it with its page tinted, its paper left alone. */
export function TintedPage({ tint, children }: TintedPageProps): React.JSX.Element {
  const outer = useUiTheme();
  const { palette } = outer;
  const background = { ...palette.background, default: tint[palette.mode] };
  return <UiProvider theme={{ ...outer, palette: { ...palette, background } }}>{children}</UiProvider>;
}

/** A page that holds a sheet of paper, then what stands straight on it, in the colours of the theme that draws it. */
export function TwoGrounds({ paper, children }: { paper: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  const { background } = useUiTheme().palette;
  return (
    <View testID="grounds" style={{ backgroundColor: background.default, padding: 16, gap: 16 }}>
      <View testID="ground-paper" style={{ backgroundColor: background.paper, padding: 16 }}>
        {paper}
      </View>
      <View testID="ground-page">{children}</View>
    </View>
  );
}
