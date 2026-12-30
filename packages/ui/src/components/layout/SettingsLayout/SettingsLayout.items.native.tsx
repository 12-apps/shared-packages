import * as React from 'react';
import { Platform, Pressable, Text, View, type PressableProps } from 'react-native';

import { statusMeaning, visibleStatusWord, type SettingsNavGroup, type SettingsNavItem } from './SettingsLayout.base';
import { GROUP } from './SettingsLayout.metrics';
import type { SettingsShape } from './SettingsLayout.shape.native';
import {
  BESIDE_WORD,
  captionStyle,
  groupCellStyle,
  groupLabelStyle,
  groupListStyle,
  labelledStyle,
  rowInk,
  rowStyle,
  rowTextStyle,
} from './SettingsLayout.shell.native';
import { SettingsStatusMarker, SettingsStatusWord } from './SettingsStatusMarker.native';
import { leavesApp, useLinkPress } from './useLinkPress.native';
import type { SettingsFocusParts } from './useSettingsFocus.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { OneLink } from '../../navigation/Link/OneLink';

/** What every row of the rail needs to know, whatever its item. */
export interface RailRows {
  shape: SettingsShape;
  /** The rail is drawn as a card: denser rows, darker text. */
  card: boolean;
  activeItemId?: string;
  onSelectItem?: (id: string) => void;
  /** Called after a choice, so the `switcher`'s rail can fold again. */
  onNavigate: (id: string) => void;
  parts: SettingsFocusParts;
  testIdPrefix: string;
}

interface RowProps extends RailRows {
  item: SettingsNavItem;
}

/** One name for the whole row: a device joins its children's, and would say the visible word a second time. */
const rowName = (item: SettingsNavItem): string => [item.label, statusMeaning(item)].filter(Boolean).join(' ');

/** Icon, label, word and marker. `named` leaves the marker's meaning to the marker, for a row with no name of its own. */
function RowContent({ item, card, activeItemId, testIdPrefix, named }: RowProps & { named: boolean }): React.JSX.Element {
  const theme = useUiTheme();
  const active = item.id === activeItemId;
  const word = visibleStatusWord(item);
  const label = (
    <Text numberOfLines={2} style={[rowTextStyle(theme, active, card), word ? BESIDE_WORD : null]}>
      {item.label}
    </Text>
  );
  return (
    <>
      {item.icon ? <View aria-hidden>{inkedIcon(item.icon, rowInk(theme, active, card))}</View> : null}
      {word ? (
        <View style={labelledStyle(theme)}>
          {label}
          <SettingsStatusWord text={word} testId={`${testIdPrefix}-status-text-${item.id}`} />
        </View>
      ) : (
        label
      )}
      {item.status ? (
        <SettingsStatusMarker
          status={item.status}
          label={named ? undefined : statusMeaning(item)}
          testId={`${testIdPrefix}-status-${item.id}`}
        />
      ) : null}
    </>
  );
}

/**
 * Listed, but not reachable from here: text, never a disabled button. A device
 * reads it as one element, by the same name a control would have; a browser
 * reads the text and the marker's label, since a plain box takes no name there.
 */
function InertRow(props: RowProps): React.JSX.Element {
  const theme = useUiTheme();
  const { item, shape, card, activeItemId, testIdPrefix } = props;
  const state = { active: false, card, shape, pressed: false, focused: false };
  return (
    <View
      {...(Platform.OS === 'web' ? {} : { accessible: true, 'aria-label': rowName(item) })}
      {...webData({ inert: 'true' })}
      testID={`${testIdPrefix}-item-${item.id}`}
      style={rowStyle(theme, state)}
    >
      <RowContent {...props} activeItemId={activeItemId} named={false} />
    </View>
  );
}

/** A row that answers; `press` is what makes it a link or a button. */
function PressRow({ press, drawn, ...props }: RowProps & { press: PressableProps; drawn?: React.RefObject<View | null> }): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const { item, shape, card, activeItemId, testIdPrefix, onNavigate, parts } = props;
  const { rows } = parts;
  const active = item.id === activeItemId;
  return (
    <Pressable
      ref={(row) => {
        if (drawn) drawn.current = row;
        if (row) rows.current.set(item.id, row);
        else rows.current.delete(item.id);
      }}
      {...press}
      {...handlers}
      onPress={(event) => {
        press.onPress?.(event);
        onNavigate(item.id);
      }}
      aria-label={rowName(item)}
      // A browser announces the open section from `aria-current`, a device from `aria-selected`.
      aria-current={active ? 'page' : undefined}
      aria-selected={active}
      testID={`${testIdPrefix}-item-${item.id}`}
      style={({ pressed }) => rowStyle(theme, { active, card, shape, pressed, focused })}
    >
      <RowContent {...props} named />
    </Pressable>
  );
}

function LinkRow({ to, ...row }: RowProps & { to: string; drawn: React.RefObject<View | null> }): React.JSX.Element {
  return <PressRow {...row} press={useLinkPress(to)} />;
}

/** One entry: inert text when it says so, a link when it has an `href`, else a button. */
function SettingsRailItem(props: RowProps): React.JSX.Element {
  const { item, onSelectItem } = props;
  if (item.inert) return <InertRow {...props} />;
  const to = item.href;
  if (to) return <OneLink<View> external={leavesApp(to)}>{(drawn) => <LinkRow {...props} to={to} drawn={drawn} />}</OneLink>;
  return <PressRow {...props} press={{ role: 'button', onPress: () => onSelectItem?.(item.id) }} />;
}

/** A category: its header, its optional description and its items. */
export function SettingsRailGroup({ group, ...rows }: RailRows & { group: SettingsNavGroup }): React.JSX.Element {
  const theme = useUiTheme();
  const { twoColumns } = rows.shape;
  const paddingHorizontal = theme.spacing(GROUP.paddingX);
  return (
    <View testID={`${rows.testIdPrefix}-group-${group.id}`} style={{ marginBottom: theme.spacing(GROUP.marginBottom) }}>
      <Text style={[groupLabelStyle(theme), { paddingHorizontal }]}>{group.label}</Text>
      {group.description ? (
        <Text style={[captionStyle(theme), { paddingHorizontal, marginTop: theme.spacing(0.25) }]}>
          {group.description}
        </Text>
      ) : null}
      <View role="list" style={groupListStyle(theme, twoColumns)}>
        {group.items.map((item) => (
          <View key={item.id} role="listitem" style={groupCellStyle(theme, twoColumns)}>
            <SettingsRailItem {...rows} item={item} />
          </View>
        ))}
      </View>
    </View>
  );
}
