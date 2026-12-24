import * as React from 'react';
import { Pressable, Text, useWindowDimensions, View, type TextStyle, type ViewStyle } from 'react-native';

import { REGION_MAP_METRICS } from './RegionMap.metrics';
import { listedRegions, rowState } from './RegionMap.rows';
import type { RegionMapCopy, RegionMapListMode, RegionMapListSort, RegionMapProps, RegionMapRegion } from './RegionMap.types';
import Check from '../../../icons/glyphs/Check';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { MUI_FONT_WEIGHT_MEDIUM, muiTypeStyle } from '../../../tokens/mui-type';
import { heldLine } from '../../../tokens/held-line';
import type { UiTheme } from '../../../tokens/theme';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';
import { CHIP_FONT_SIZE, CHIP_RADIUS, CHIP_SIZES } from '../Chip/Chip.metrics';

const M = REGION_MAP_METRICS.row;
const CHIP = CHIP_SIZES.medium;

/** The least a finger can press. */
const TOUCH = 44;
/** MUI's small text button, as the web draws the toggle. */
const TOGGLE = { fontSize: 13, lineHeight: 22.75, tracking: 0.02857, minWidth: 64, paddingVertical: 4 } as const;
/** MUI's `fontSize="small"`. */
const CHECK_SIZE = 20;

/** How far past each edge of what is drawn a target reaches, to be tall enough. */
const reachOf = (drawn: number): number => Math.max(0, (TOUCH - drawn) / 2);
const toggleReach = (fontScale: number): number => reachOf(TOGGLE.lineHeight * fontScale + 2 * TOGGLE.paddingVertical);

/** The ring is drawn on the inner box. `solid`: a browser paints its own `auto` outline whatever the width. */
const NO_OUTLINE = { outlineStyle: 'solid', outlineWidth: 0 } as const;

const ringStyle = (theme: UiTheme, offset: number): ViewStyle => ({
  outlineStyle: 'solid',
  outlineWidth: M.ring,
  outlineOffset: offset,
  outlineColor: theme.palette.primary.main,
});

/**
 * Every listed area as a toggle button: a screen reader's map, and the way to
 * an area too small to tap. `collapsed` puts it behind one button that names
 * the count; `shown` lays it out with a heading.
 */
export function RegionMapList({
  regions,
  copy,
  mode,
  sort,
  onToggle,
  testId,
}: {
  regions: readonly RegionMapRegion[];
  copy: RegionMapCopy;
  mode: Exclude<RegionMapListMode, 'none'>;
  sort: RegionMapListSort;
  onToggle: RegionMapProps['onToggle'];
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const [open, setOpen] = React.useState(false);
  const listId = React.useId();
  const rows = listedRegions(regions, sort);
  // A row's target is taller than its chip: the rows close up by as much, and never overlap.
  const slack = onToggle ? reachOf(CHIP.height * fontScale) : 0;
  const gap = theme.spacing(1);
  // The open list stands clear of what the button above it reaches down to.
  const below = mode === 'collapsed' ? Math.max(gap, toggleReach(fontScale) + slack) : 0;
  return (
    <View style={{ marginTop: gap }}>
      {mode === 'collapsed' ? (
        <ListToggle open={open} listId={listId} onPress={() => setOpen(!open)} testId={testId}>
          {open ? copy.hideList : copy.showList(rows.length)}
        </ListToggle>
      ) : null}
      {mode === 'shown' || open ? (
        <View nativeID={listId} role="group" aria-label={copy.listLabel} testID={`${testId}-list`} style={{ marginTop: below }}>
          {mode === 'shown' ? (
            <Text
              style={{ ...muiTypeStyle(theme, 'caption'), fontWeight: '700', color: theme.palette.text.secondary, marginBottom: theme.spacing(0.5) }}
            >
              {copy.listLabel}
            </Text>
          ) : null}
          <View
            style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: gap, rowGap: Math.max(0, gap - 2 * slack), marginVertical: -slack }}
          >
            {rows.map((region) => (
              <RegionRow key={region.id} region={region} states={copy.rowState} onToggle={onToggle} slack={slack} testId={testId} />
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ListToggle({
  open,
  listId,
  onPress,
  testId,
  children,
}: {
  open: boolean;
  listId: string;
  onPress: () => void;
  testId: string;
  children: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const ring = useFocusRing();
  const missing = toggleReach(fontScale);
  return (
    <Pressable
      role="button"
      aria-expanded={open}
      {...webAria({ 'aria-controls': listId })}
      onPress={onPress}
      testID={`${testId}-list-toggle`}
      {...ring.handlers}
      style={{ alignSelf: 'flex-start', paddingVertical: missing, marginVertical: -missing, ...NO_OUTLINE }}
    >
      {({ pressed }) => (
        <View
          style={[
            { minWidth: TOGGLE.minWidth, alignItems: 'center', paddingVertical: TOGGLE.paddingVertical, borderRadius: theme.radius.md },
            pressed && { backgroundColor: theme.palette.action.hover },
            ring.focused && ringStyle(theme, 0),
          ]}
        >
          <Text
            style={{
              fontFamily: theme.typography.fontFamily,
              fontSize: TOGGLE.fontSize,
              lineHeight: TOGGLE.lineHeight,
              letterSpacing: TOGGLE.fontSize * TOGGLE.tracking,
              fontWeight: MUI_FONT_WEIGHT_MEDIUM,
              textTransform: 'uppercase',
              textAlign: 'center',
              color: theme.palette.primary.main,
            }}
          >
            {children}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

/** One area: a toggle, or plain text on a map that is read-only. */
function RegionRow({
  region,
  states,
  onToggle,
  slack,
  testId,
}: {
  region: RegionMapRegion;
  states: RegionMapCopy['rowState'];
  onToggle: RegionMapProps['onToggle'];
  slack: number;
  testId: string;
}): React.JSX.Element {
  const theme = useUiTheme();
  const ring = useFocusRing();
  const excluded = region.excluded === true;
  const testID = `${testId}-row-${region.id}`;
  const state = rowState(excluded, region.outside === true, states);
  const inside = (
    <>
      <RowPill region={region} />
      {state ? <VisuallyHidden>{state}</VisuallyHidden> : null}
    </>
  );
  if (!onToggle) {
    return (
      <View testID={testID} style={{ maxWidth: '100%' }}>
        {inside}
      </View>
    );
  }
  return (
    <Pressable
      role="button"
      aria-pressed={excluded}
      aria-selected={excluded}
      onPress={() => onToggle(region.id)}
      testID={testID}
      {...ring.handlers}
      style={({ pressed }) => [
        { maxWidth: '100%', paddingVertical: slack, ...NO_OUTLINE },
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={[{ maxWidth: '100%', borderRadius: CHIP_RADIUS }, ring.focused && ringStyle(theme, M.ring)]}>{inside}</View>
    </Pressable>
  );
}

/** A row as drawn: filled and checked when excluded, never colour alone. */
function RowPill({ region }: { region: RegionMapRegion }): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const page = usePageTheme();
  const excluded = region.excluded === true;
  // Inverted, the pill is a ground of its own: the page's ink with the page's paper on it.
  const { palette } = excluded ? page : theme;
  const ink = excluded ? palette.background.paper : region.outside ? palette.text.secondary : palette.text.primary;
  const text: TextStyle = { fontFamily: theme.typography.fontFamily, color: ink };
  const height = CHIP.height * fontScale;
  return (
    <View
      style={[
        { flexDirection: 'row', alignItems: 'center', height, maxWidth: '100%', borderRadius: height / 2 },
        excluded ? { backgroundColor: palette.text.primary } : { borderWidth: 1, borderColor: heldLine(theme, palette.grey[theme.mode === 'light' ? 400 : 700]) },
      ]}
    >
      {excluded ? (
        <Icon glyph={Check} size={CHECK_SIZE} color={ink} style={{ flexShrink: 0, marginLeft: CHIP.iconMarginLeft, marginRight: CHIP.iconMarginRight }} />
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'baseline',
          flexShrink: 1,
          gap: theme.spacing(0.75),
          paddingHorizontal: excluded ? CHIP.labelPadding : CHIP.labelPaddingOutlined,
        }}
      >
        <Text numberOfLines={1} style={[text, { fontSize: CHIP_FONT_SIZE, flexShrink: 1 }]}>
          {region.name}
        </Text>
        {region.detail ? (
          <Text numberOfLines={1} style={[text, { fontSize: M.detailFontSize, opacity: M.detailOpacity, flexShrink: 1 }]}>
            {region.detail}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
