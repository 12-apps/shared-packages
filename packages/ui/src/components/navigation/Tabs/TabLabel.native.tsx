import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type TextStyle } from 'react-native';

import type { TabCount, TabItem } from './Tabs.base';
import { COUNT_PILL, TAB_BADGE, TAB_CLOSE, TAB_LABEL_GAP } from './Tabs.metrics';
import { alarmLook, closeLook, countLook, type TabUnder } from './Tabs.inks';
import { Icon } from '../../../icons/Icon.native';
import { tapReach } from '../../../platform/tap-reach';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  count: {
    alignItems: 'center',
    justifyContent: 'center',
    height: COUNT_PILL.height,
    minWidth: COUNT_PILL.height,
    borderRadius: COUNT_PILL.radius,
  },
  badge: {
    pointerEvents: 'none',
    position: 'absolute',
    top: TAB_BADGE.top,
    right: TAB_BADGE.right,
    height: TAB_BADGE.size,
    minWidth: TAB_BADGE.size,
    borderRadius: TAB_BADGE.size / 2,
    alignItems: 'center',
    justifyContent: 'center',
    // MUI centres a badge on its anchor point.
    transform: [{ translateX: '50%' }, { translateY: '-50%' }],
  },
  close: {
    alignItems: 'center',
    justifyContent: 'center',
    width: TAB_CLOSE.size,
    height: TAB_CLOSE.size,
    borderRadius: TAB_CLOSE.size / 2,
  },
});

function Count({ count, place }: { count: TabCount; place: TabUnder }): React.JSX.Element {
  const theme = useUiTheme();
  const { ground, ink } = countLook(theme, count.tone ?? 'neutral', theme.palette.danger, place, true);
  return (
    <View style={[styles.count, { paddingHorizontal: theme.spacing(COUNT_PILL.px), backgroundColor: ground }]}>
      <RNText
        style={{
          fontFamily: theme.typography.fontFamily,
          fontSize: COUNT_PILL.fontSize,
          fontWeight: COUNT_PILL.fontWeight,
          color: ink,
        }}
      >
        {count.value}
      </RNText>
    </View>
  );
}

/** MUI's `Badge` cap, and its rule that a numeric zero draws nothing. */
const BADGE_MAX = 99;
const badgeText = (badge: string | number): string | null => {
  if (badge === 0 || badge === '') return null;
  return typeof badge === 'number' && badge > BADGE_MAX ? `${BADGE_MAX}+` : String(badge);
};

function FloatingBadge({ badge }: { badge: string | number }): React.JSX.Element | null {
  const theme = useUiTheme();
  const text = badgeText(badge);
  if (text === null) return null;
  const { ground, ink } = alarmLook(theme, theme.palette.danger);
  return (
    <View style={[styles.badge, { backgroundColor: ground }]}>
      <RNText
        style={{
          fontFamily: theme.typography.fontFamily,
          fontSize: TAB_BADGE.fontSize,
          fontWeight: '500',
          color: ink,
        }}
      >
        {text}
      </RNText>
    </View>
  );
}

function CloseButton({ label, disabled, place, onClose }: { label: string; disabled: boolean; place: TabUnder; onClose: () => void }): React.JSX.Element {
  const theme = useUiTheme();
  const { rest, hot } = closeLook(theme, theme.palette.danger, place);
  return (
    <Pressable
      role="button"
      aria-label={label}
      disabled={disabled}
      onPress={onClose}
      hitSlop={tapReach(TAB_CLOSE.size)}
      style={({ pressed }) => [
        styles.close,
        {
          marginLeft: theme.spacing(TAB_CLOSE.ml),
          backgroundColor: (pressed ? hot : rest).ground,
        },
      ]}
    >
      {({ pressed }) => <Icon name="Close" size={TAB_CLOSE.size - 2 * theme.spacing(TAB_CLOSE.p)} color={(pressed ? hot : rest).ink} />}
    </Pressable>
  );
}

export interface TabLabelProps {
  item: TabItem;
  /** The strip's own state too: a tab in a disabled strip closes nothing. */
  disabled: boolean;
  closeTabLabel: string;
  /** The tab's own ground is what its count and its close glyph read on. */
  place: TabUnder;
  onClose: () => void;
  textStyle: TextStyle;
}

/** A tab's label: icon, text, count, close affordance, and the badge over its corner. */
export function TabLabel({ item, disabled, closeTabLabel, place, onClose, textStyle }: TabLabelProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={[styles.row, { gap: theme.spacing(TAB_LABEL_GAP) }]}>
      {renderTextChildren(item.icon, textStyle)}
      <RNText style={textStyle}>{item.label}</RNText>
      {item.count !== undefined && <Count count={item.count} place={place} />}
      {item.closable === true && <CloseButton label={closeTabLabel} disabled={disabled} place={place} onClose={onClose} />}
      {item.badge !== undefined && <FloatingBadge badge={item.badge} />}
    </View>
  );
}
