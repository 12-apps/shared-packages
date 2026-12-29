import * as React from 'react';
import { Pressable, Text, View } from 'react-native';

import type {
  SettingsEmptySearchAction,
  SettingsNavGroup,
  SettingsRailVariant,
} from './SettingsLayout.base';
import { SettingsRailGroup, type RailRows } from './SettingsLayout.items.native';
import { TOUCH_TARGET } from './SettingsLayout.metrics';
import {
  captionStyle,
  emptyTextStyle,
  focusRing,
  railStyle,
  railTitleStyle,
  SHRINKS,
  toggleLabelStyle,
  toggleStyle,
} from './SettingsLayout.shell.native';
import { SettingsPane } from './SettingsPane.native';
import { clearFromButton, type SettingsFocusParts } from './useSettingsFocus.native';
import { Icon } from '../../../icons/Icon.native';
import { iconSize } from '../../../icons/Icon.types';
import { webAria } from '../../../platform/aria';
import { asPage } from '../../../platform/as-page.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { plainText, renderTextChildren } from '../../../platform/text-children';
import { webData } from '../../../platform/web-data';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';
import { Input } from '../../form/Input/Input.native';
import { rowPressWash } from '../RowButton/RowButton.native';

interface RailSearchProps {
  /** Off, the rail has no field and shows every group. */
  searchable: boolean;
  query: string;
  onQueryChange: (value: string) => void;
  searchPlaceholder: string;
  emptySearchLabel: React.ReactNode;
  emptySearchAction?: SettingsEmptySearchAction;
}

export interface SettingsRailProps extends Omit<RailRows, 'card'>, RailSearchProps {
  title?: React.ReactNode;
  /** The navigation's accessible name. */
  ariaLabel: string;
  activeLabel?: string;
  navOpen: boolean;
  onToggleNav: () => void;
  filteredGroups: SettingsNavGroup[];
  railVariant: SettingsRailVariant;
  fill: boolean;
}

/** The rail's heading. A title that is a node is drawn as given, and names itself. */
function RailTitle({ title, testID }: { title: React.ReactNode; testID: string }): React.JSX.Element {
  const theme = useUiTheme();
  const style = railTitleStyle(theme);
  const box = { marginBottom: theme.spacing(1.5) };
  const text = plainText(title);
  if (text === null) {
    return (
      <View testID={testID} style={box}>
        {renderTextChildren(title, style)}
      </View>
    );
  }
  return (
    <Text role="heading" {...webAria({ 'aria-level': 6 })} testID={testID} style={[style, box]}>
      {text}
    </Text>
  );
}

/** The `switcher`'s disclosure: it names the open section, so the panel stays at the top of a phone. */
function RailToggle({
  title,
  ariaLabel,
  activeLabel,
  navOpen,
  onToggleNav,
  testIdPrefix,
  parts,
}: Pick<SettingsRailProps, 'title' | 'ariaLabel' | 'activeLabel' | 'navOpen' | 'onToggleNav' | 'testIdPrefix' | 'parts'>): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  return (
    <Pressable
      ref={parts.toggle}
      role="button"
      aria-label={ariaLabel}
      aria-expanded={navOpen}
      testID={`${testIdPrefix}-toggle`}
      onPress={onToggleNav}
      {...handlers}
      style={({ pressed }) => [
        toggleStyle(theme),
        rowPressWash(theme, pressed, false, false),
        focused ? focusRing(theme) : null,
      ]}
    >
      <View style={SHRINKS}>
        {title ? renderTextChildren(title, captionStyle(theme)) : null}
        <Text numberOfLines={2} style={toggleLabelStyle(theme)}>
          {activeLabel ?? ''}
        </Text>
      </View>
      <View aria-hidden style={{ transform: [{ rotate: navOpen ? '180deg' : '0deg' }] }}>
        <Icon name="ExpandMore" size={iconSize('sm')} color={theme.palette.text.secondary} />
      </View>
    </Pressable>
  );
}

function RailSearch({
  query,
  onQueryChange,
  searchPlaceholder,
  testIdPrefix,
  parts,
}: Pick<SettingsRailProps, 'query' | 'onQueryChange' | 'searchPlaceholder' | 'testIdPrefix' | 'parts'>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={`${testIdPrefix}-search`} style={{ marginBottom: theme.spacing(2) }}>
      <Input
        ref={parts.search}
        value={query}
        onChangeText={onQueryChange}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
        size="sm"
        startAdornment={<Icon name="Search" size={iconSize('sm')} color={theme.palette.text.secondary} />}
      />
    </View>
  );
}

/** The search that matches nothing, with the way out of it inside. */
function SearchEmpty({
  label,
  action,
  onClear,
  testIdPrefix,
  parts,
}: {
  label: React.ReactNode;
  action?: SettingsEmptySearchAction;
  onClear: () => void;
  testIdPrefix: string;
  parts: SettingsFocusParts;
}): React.JSX.Element {
  const theme = useUiTheme();
  const clear = (): void =>
    clearFromButton(parts, () => {
      onClear();
      action?.onClear?.();
    });
  return (
    <View
      testID={`${testIdPrefix}-empty`}
      style={{ alignItems: 'flex-start', paddingHorizontal: theme.spacing(1), paddingVertical: theme.spacing(2) }}
    >
      {renderTextChildren(label, emptyTextStyle(theme))}
      {action ? (
        <View style={{ marginTop: theme.spacing(1.5) }}>
          <Button
            size="sm"
            variant="outline"
            minTapHeight={TOUCH_TARGET}
            onClick={clear}
            testID={`${testIdPrefix}-empty-action`}
          >
            {action.label}
          </Button>
        </View>
      ) : null}
    </View>
  );
}

/** The search field when the area has one, then the groups it leaves. */
function RailBody({
  searchable,
  emptySearchLabel,
  emptySearchAction,
  filteredGroups,
  query,
  onQueryChange,
  searchPlaceholder,
  ...rows
}: RailSearchProps & RailRows & Pick<SettingsRailProps, 'filteredGroups'>): React.JSX.Element {
  const { testIdPrefix, parts } = rows;
  return (
    <View testID={`${testIdPrefix}-rail-body`}>
      {searchable ? <RailSearch {...{ query, onQueryChange, searchPlaceholder, testIdPrefix, parts }} /> : null}
      {filteredGroups.length === 0 ? (
        <SearchEmpty
          label={emptySearchLabel}
          action={emptySearchAction}
          onClear={() => onQueryChange('')}
          testIdPrefix={testIdPrefix}
          parts={parts}
        />
      ) : (
        filteredGroups.map((group) => <SettingsRailGroup key={group.id} {...rows} group={group} />)
      )}
    </View>
  );
}

/** The navigation column: its title or the `switcher`'s disclosure, then the body. */
export const SettingsRail = asPage(function SettingsRail({
  title,
  ariaLabel,
  activeLabel,
  navOpen,
  onToggleNav,
  railVariant,
  fill,
  ...body
}: SettingsRailProps): React.JSX.Element {
  const theme = useUiTheme();
  const { shape, testIdPrefix, parts } = body;
  const { wide, folded } = shape;
  return (
    <SettingsPane
      fill={fill}
      wide={wide}
      {...parts.holder}
      role="navigation"
      aria-label={ariaLabel}
      testID={`${testIdPrefix}-rail`}
      data={webData({ railVariant })}
      style={railStyle(theme, wide, fill, railVariant)}
    >
      {title && !folded ? <RailTitle title={title} testID={`${testIdPrefix}-title`} /> : null}
      {folded ? <RailToggle {...{ title, ariaLabel, activeLabel, navOpen, onToggleNav, testIdPrefix, parts }} /> : null}
      {folded && !navOpen ? null : <RailBody {...body} card={railVariant === 'card'} />}
    </SettingsPane>
  );
}, ({ shape, railVariant }) => ({ off: !shape.wide || railVariant !== 'card' }));
