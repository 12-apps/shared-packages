/** The native `SectionNav` reads at the number its theme declares on every surface that paints itself (FUT-8241). */
import type * as React from 'react';
import { View } from 'react-native';

import { type Bar, barDraws } from './section-nav-ink.cases';
import { Icon } from '../../../../icons/Icon.native';
import AddGlyph from '../../../../icons/glyphs/Add';
import { OnPage } from '../../../../platform/on-page.native';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { readsEverywhere } from '../../../../test-utils/__tests__/contrast-grid';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { SectionNav } from '../SectionNav.native';

/** The bar's own paper lies BEHIND its slots, beside them in the tree, and a reading walks up the parents: here it is one. */
function Surface({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <View style={{ backgroundColor: useUiTheme().palette.background.paper }}>{children}</View>;
}

const BarOnSurface: Bar = (props) => (
  <OnPage>
    <Surface>
      <SectionNav {...props} />
    </Surface>
  </OnPage>
);

readsEverywhere(nativeShell, barDraws(BarOnSurface, <Icon glyph={AddGlyph} />));
