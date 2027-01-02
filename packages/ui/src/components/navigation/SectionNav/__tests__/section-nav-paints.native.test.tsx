/** The native `SectionNav`: each ground, line and ring is the theme's, on the part that wears it (FUT-8241). */
import { primaryWith } from './section-nav-ink.cases';
import { EN_US_SECTION_NAV_COPY } from '../../../../en-US.navigation';
import { Icon } from '../../../../icons/Icon.native';
import AddGlyph from '../../../../icons/glyphs/Add';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { nativeShell } from '../../../../test-utils/__tests__/contrast-shell.native';
import { coloursOf } from '../../../../test-utils/__tests__/painted-words';
import { BORDER, GROUND, OUTLINE, SHADOW, wearsItsPaints, type Worn } from '../../../../test-utils/__tests__/worn-paint';
import { ELEVATION_SHADOWS } from '../../../../tokens/ink.core';
import { RAISED_ELEVATION } from '../SectionNav.metrics';
import { SectionNav } from '../SectionNav.native';
import { litPill, navRing, quietPill, raisedPaint } from '../SectionNav.paint';

const act = (): void => undefined;
const ICON = <Icon glyph={AddGlyph} />;
const inBar = (name: string, worn: Omit<Worn, 'on' | 'inside' | 'part'>, within = ''): Worn => ({
  on: 'bar',
  inside: 'in bar',
  part: `[data-testid="section-nav-${name}"]${within}`,
  ...worn,
});
const paperOf: Worn['is'] = (theme) => theme.palette.background.paper;
const ringed = { by: OUTLINE, state: 'focus-visible' } as const;

wearsItsPaints(nativeShell, useUiTheme, {
  draws: (At) => ({
    bar: (
      <SectionNav
        layout="bar"
        label="bar"
        destinations={[
          { id: 'lit', label: 'Lit', icon: ICON, active: true, onSelect: act, quietBadge: 4 },
          { id: 'idle', label: 'Idle', icon: ICON, onSelect: act },
          // The theme is heard INSIDE the bar: on a coloured Box the bar is the page again.
          { id: 'heard', label: 'Heard', icon: <At as="in bar" />, onSelect: act },
        ]}
        primary={primaryWith(ICON)}
        copy={EN_US_SECTION_NAV_COPY}
      />
    ),
  }),
  wears: {
    "the bar's paper": inBar('surface', { by: GROUND, is: paperOf }),
    "the lit slot's pill": inBar('dest-lit-pill', { by: GROUND, is: (theme) => litPill(theme).ground }),
    'a slot under a finger': inBar('dest-idle', { by: GROUND, state: 'active', is: (theme) => theme.palette.action.hover }),
    // The bar's paper lies beside the slots in the tree, so the ring is measured on it by name.
    "a slot's ring": inBar('dest-idle', { ...ringed, is: (theme) => navRing(theme, theme.palette.action.hover), mark: (theme) => theme.palette.background.paper }),
    'the raised button': inBar('primary-disc', { by: GROUND, is: (theme) => theme.palette.primary.main }),
    'the raised button under a finger': inBar('primary-disc', { by: GROUND, state: 'active', is: (theme) => raisedPaint(theme).hover }),
    "the raised button's line": inBar('primary-disc', { by: BORDER, is: (theme) => raisedPaint(theme).edge ?? [] }),
    "the raised button's shadow": inBar('primary-disc', { by: SHADOW, is: () => coloursOf(ELEVATION_SHADOWS[RAISED_ELEVATION]) }),
    "the raised button's ring": inBar('primary-disc', { ...ringed, is: (theme) => navRing(theme), mark: (theme) => theme.palette.background.paper }),
    "the quiet count's pill": inBar('dest-lit-badge-quiet', { by: GROUND, is: (theme) => quietPill(theme).ground }, ' > *'),
    "the gap round the quiet count's pill": inBar('dest-lit-badge-quiet', { by: BORDER, is: paperOf }),
  },
});
