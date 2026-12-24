import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type TextStyle } from 'react-native';

import type { TabCount, TabItem } from './Tabs.base';
import { COUNT_PILL, TAB_BADGE, TAB_CLOSE, TAB_LABEL_GAP } from './Tabs.metrics';
import { closeLook, countLook, dangerLook, solidLook } from './Tabs.paint.native';
import { Icon } from '../../../icons/Icon.native';
import { renderTextChildren } from '../../../platform/text-children';
import { OnFill } from '../../../provider/OnFill.native';
import { OnPageTheme, useHeldTheme } from '../../../provider/PageTheme.native';
import { tintOf } from '../../../tokens/declared-role';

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

function Count({ count, onSolid }: { count: TabCount; onSolid: boolean }): React.JSX.Element {
  const theme = useHeldTheme();
  const { ground, ink } = countLook(theme, count.tone ?? 'neutral', onSolid);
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

function FloatingBadge({ badge, onSolid }: { badge: string | number; onSolid: boolean }): React.JSX.Element | null {
  const theme = useHeldTheme();
  const text = badgeText(badge);
  if (text === null) return null;
  const { ground, ink } = dangerLook(theme, onSolid);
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

function CloseButton({ label, disabled, onSolid, onClose }: { label: string; disabled: boolean; onSolid: boolean; onClose: () => void }): React.JSX.Element {
  const theme = useHeldTheme();
  return (
    <Pressable
      role="button"
      aria-label={label}
      disabled={disabled}
      onPress={onClose}
      hitSlop={(TAB_CLOSE.target - TAB_CLOSE.size) / 2}
      style={({ pressed }) => [
        styles.close,
        {
          marginLeft: theme.spacing(TAB_CLOSE.ml),
          backgroundColor: closeLook(theme, onSolid, pressed).ground,
        },
      ]}
    >
      {({ pressed }) => <Icon name="Close" size={TAB_CLOSE.size - 2 * theme.spacing(TAB_CLOSE.p)} color={closeLook(theme, onSolid, pressed).ink} />}
    </Pressable>
  );
}

export interface TabLabelProps {
  item: TabItem;
  /** The strip's own state too: a tab in a disabled strip closes nothing. */
  disabled: boolean;
  closeTabLabel: string;
  /** The tab is a solid fill: a selected pill. */
  onSolid: boolean;
  onClose: () => void;
  textStyle: TextStyle;
}

/** A tab's label: icon, text, count, close affordance, and the badge over its corner. */
export function TabLabel({ item, disabled, closeTabLabel, onSolid, onClose, textStyle }: TabLabelProps): React.JSX.Element {
  const theme = useHeldTheme();
  const icon = renderTextChildren(item.icon, textStyle);
  // The page's ink is lost on a pill's fill, and on the stops of a gradient Card: there the icon takes the label's.
  const labelled = onSolid || theme.heldOn !== undefined;
  const { primary } = theme.palette;
  const fill = onSolid ? { fills: [solidLook(theme, primary).ground], typed: [tintOf(primary)] } : null;
  return (
    <View style={[styles.row, { gap: theme.spacing(TAB_LABEL_GAP) }]}>
      {labelled && icon ? <OnPageTheme paper={false} fill={fill}><OnFill ink={textStyle.color as string}>{icon}</OnFill></OnPageTheme> : icon}
      <RNText style={textStyle}>{item.label}</RNText>
      {item.count !== undefined && <Count count={item.count} onSolid={onSolid} />}
      {item.closable === true && <CloseButton label={closeTabLabel} disabled={disabled} onSolid={onSolid} onClose={onClose} />}
      {item.badge !== undefined && <FloatingBadge badge={item.badge} onSolid={onSolid} />}
    </View>
  );
}
