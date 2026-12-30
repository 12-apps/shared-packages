import * as React from 'react';
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent, type PressableProps } from 'react-native';

import { chipIdsKey, statusMeaning, visibleStatusWord, type SettingsNavItem } from './SettingsLayout.base';
import { CHIP_TARGET, chipPillStyle, chipTextStyle, stripRowStyle, stripSpacing } from './SettingsLayout.look.native';
import type { SettingsSectionChipsProps } from './SettingsLayout.types.native';
import { SettingsStatusMarker, SettingsStatusWord } from './SettingsStatusMarker.native';
import { useCentredChip } from './useCentredChip.native';
import { leavesApp, useLinkPress } from './useLinkPress.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { OneLink } from '../../navigation/Link/OneLink';
import { rowPressWash } from '../RowButton/RowButton.native';

interface ChipProps {
  item: SettingsNavItem;
  active: boolean;
  testIdPrefix: string;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** The pressable and the pill in it; `press` is what makes it a link or a button. */
function ChipBody({ item, active, testIdPrefix, onLayout, press, drawn }: ChipProps & { press: PressableProps; drawn?: React.RefObject<View | null> }): React.JSX.Element {
  const theme = useUiTheme();
  const word = visibleStatusWord(item);
  const state = { active, attention: item.status === 'attention' };
  return (
    <Pressable
      ref={drawn}
      {...press}
      // One name for the whole chip: a device joins its children's, and would say the visible word a second time.
      aria-label={[statusMeaning(item), item.label].filter(Boolean).join(' ')}
      // A browser announces the open section from `aria-current`, a device from `aria-selected`.
      aria-current={active ? 'page' : undefined}
      aria-selected={active}
      testID={`${testIdPrefix}-chip-${item.id}`}
      onLayout={onLayout}
      style={CHIP_TARGET}
    >
      {({ pressed }) => (
        <View style={[chipPillStyle(theme, state), rowPressWash(theme, pressed, press.disabled === true, false)]}>
          {item.status ? (
            <SettingsStatusMarker status={item.status} testId={`${testIdPrefix}-chip-status-${item.id}`} />
          ) : null}
          <Text numberOfLines={1} style={chipTextStyle(theme, active)}>
            {item.label}
          </Text>
          {word ? (
            <SettingsStatusWord text={word} separated testId={`${testIdPrefix}-chip-status-text-${item.id}`} />
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

function LinkChip({ to, ...chip }: ChipProps & { to: string; drawn: React.RefObject<View | null> }): React.JSX.Element {
  return <ChipBody {...chip} press={useLinkPress(to)} />;
}

/**
 * The native section strip: horizontally scrollable chips for the sections
 * beside the open one, which it keeps in view. A chip is a link when its item
 * has an `href`, which needs a `NavigationProvider`, else a button that calls
 * `onSelectItem`.
 */
export function SettingsSectionChips({
  items,
  activeItemId,
  ariaLabel,
  onSelectItem,
  testIdPrefix,
}: SettingsSectionChipsProps): React.JSX.Element {
  const spacing = stripSpacing(useUiTheme());
  const { stripProps, onChipLayout } = useCentredChip({ idsKey: chipIdsKey(items), activeItemId, spacing });
  return (
    <ScrollView
      {...stripProps}
      horizontal
      showsHorizontalScrollIndicator={false}
      role="navigation"
      aria-label={ariaLabel}
      testID={`${testIdPrefix}-chips`}
      style={{ flexGrow: 0 }}
      contentContainerStyle={stripRowStyle(spacing)}
    >
      {items.map((item) => {
        const chip: ChipProps = {
          item,
          active: item.id === activeItemId,
          testIdPrefix,
          onLayout: (event) => onChipLayout(item.id, event),
        };
        const to = item.href;
        return to === undefined ? (
          <ChipBody key={item.id} {...chip} press={{ role: 'button', onPress: () => onSelectItem?.(item.id) }} />
        ) : (
          <OneLink<View> key={item.id} external={leavesApp(to)}>
            {(drawn) => <LinkChip {...chip} to={to} drawn={drawn} />}
          </OneLink>
        );
      })}
    </ScrollView>
  );
}

SettingsSectionChips.displayName = 'SettingsSectionChips';
(SettingsSectionChips as InlineLevel).inlineLevel = false;
