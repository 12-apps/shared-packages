import * as React from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { pillLook, triggerInks } from './MultiSelectDropdown.look.native';
import type { PillNames } from './MultiSelectDropdown.base';
import { MULTI_SELECT } from './MultiSelectDropdown.metrics';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';

export interface TriggerProps {
  label: string;
  triggerLabel: string;
  open: boolean;
  onOpen: () => void;
  anchorRef: React.RefObject<View | null>;
  testId?: string | undefined;
}

/** What every trigger tells a screen reader about its menu. */
const menuState = (open: boolean): object => ({ 'aria-expanded': open, ...webAria({ 'aria-haspopup': 'menu' }) });

const fontOf = (family: string | undefined, size: number, weight: number): TextStyle => ({
  fontFamily: family,
  fontSize: size,
  fontWeight: String(weight) as TextStyle['fontWeight'],
});

/**
 * The trigger's end that meets the clear cross. A plain object: on the web a
 * `StyleSheet` entry loses to the Button's own inline radius.
 */
const JOINED = { borderLeftWidth: 0, borderTopLeftRadius: 0, borderBottomLeftRadius: 0 };

/** Compact `Label:` text button for a horizontal toolbar (the default layout). */
export function InlineTrigger({ label, triggerLabel, open, onOpen, anchorRef, testId }: TriggerProps): React.JSX.Element {
  const theme = useUiTheme();
  const inks = triggerInks(theme);
  const { fontSize, fontWeight, chevron, valueMinWidth } = MULTI_SELECT.inline;
  const family = theme.typography.fontFamily;
  return (
    <View style={[styles.inline, { gap: theme.spacing(1) }]}>
      <Text numberOfLines={1} style={[styles.shrink, { color: inks.muted, fontFamily: family, fontSize }]}>
        {label}:
      </Text>
      <Button
        ref={anchorRef}
        variant="ghost"
        color="neutral"
        data-testid={testId}
        {...menuState(open)}
        onPress={onOpen}
        icon={<Icon name="KeyboardArrowDown" size={chevron} color={inks.text} />}
        iconPosition="right"
        style={[
          styles.givesWayFirst,
          { minWidth: valueMinWidth, paddingHorizontal: theme.spacing(1), gap: theme.spacing(0.5) },
        ]}
      >
        <Text numberOfLines={1} style={[styles.shrink, fontOf(family, fontSize, fontWeight), { color: inks.text }]}>
          {triggerLabel}
        </Text>
      </Button>
    </View>
  );
}

/** Full-width, outlined select-style control with the label above (stacked layout). */
export function StackedTrigger({ label, triggerLabel, open, onOpen, anchorRef, testId }: TriggerProps): React.JSX.Element {
  const theme = useUiTheme();
  const inks = triggerInks(theme);
  const { labelFontSize, labelFontWeight, fontSize, fontWeight, chevron } = MULTI_SELECT.stacked;
  const family = theme.typography.fontFamily;
  return (
    <View style={[styles.stacked, { gap: theme.spacing(1) }]}>
      <Text style={[fontOf(family, labelFontSize, labelFontWeight), { color: inks.muted }]}>{label}</Text>
      <Button
        ref={anchorRef}
        variant="outline"
        color="neutral"
        fullWidth
        data-testid={testId}
        {...menuState(open)}
        aria-label={`${label} ${triggerLabel}`}
        onPress={onOpen}
        icon={<Icon name="KeyboardArrowDown" size={chevron} color={inks.fieldMuted} />}
        iconPosition="right"
        style={{ paddingHorizontal: theme.spacing(1.5), backgroundColor: theme.palette.background.paper }}
      >
        <Text numberOfLines={1} style={[styles.value, fontOf(family, fontSize, fontWeight), { color: inks.text }]}>
          {triggerLabel}
        </Text>
      </Button>
    </View>
  );
}

export type PillTriggerProps = TriggerProps & {
  selectedCount: number;
  /** The selection by name, in place of its count (see `pillNames`). */
  names?: PillNames | undefined;
  onClear: () => void;
  clearLabel: string;
};

/**
 * Rounded outlined chip (`Label ▾`, `Label (N) ▾` when selected) for a filter
 * row. The clear cross is the left end of the chip and a button BESIDE the
 * trigger, not inside it: a screen reader reaches both, and pressing it opens
 * nothing.
 */
export function PillTrigger(props: PillTriggerProps): React.JSX.Element {
  const { label, open, onOpen, anchorRef, testId, selectedCount, names, onClear, clearLabel } = props;
  const theme = useUiTheme();
  const active = selectedCount > 0;
  const counted = active ? `${label} (${selectedCount})` : label;
  const look = pillLook(theme, active);
  const { fontSize, fontWeight, chevron, clear, clearTarget } = MULTI_SELECT.pill;
  const inset = theme.spacing(1.5);
  const paint = { borderColor: look.edge, backgroundColor: look.ground };
  const radius = theme.radius.field;
  return (
    <View style={styles.pill}>
      {active ? (
        <Pressable
          role="button"
          aria-label={clearLabel}
          testID={testId === undefined ? undefined : `${testId}-clear`}
          onPress={onClear}
          style={[styles.cross, paint, { width: clearTarget, borderTopLeftRadius: radius, borderBottomLeftRadius: radius }]}
        >
          <Icon name="Close" size={clear} color={look.cross} />
        </Pressable>
      ) : null}
      <Button
        ref={anchorRef}
        variant="outline"
        color="neutral"
        data-testid={testId}
        {...menuState(open)}
        {...(names?.fullName === undefined ? null : { 'aria-label': names.fullName })}
        onPress={onOpen}
        icon={<Icon name="KeyboardArrowDown" size={chevron} color={look.text} />}
        iconPosition="right"
        style={[
          styles.shrink,
          { minWidth: 0, paddingHorizontal: inset },
          paint,
          active ? [JOINED, { paddingLeft: theme.spacing(0.5) }] : null,
        ]}
      >
        <Text
          numberOfLines={1}
          style={[styles.shrink, fontOf(theme.typography.fontFamily, fontSize, fontWeight), { color: look.text }]}
        >
          {names ? names.text : counted}
        </Text>
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%' },
  stacked: { alignSelf: 'stretch' },
  value: { flex: 1, textAlign: 'left' },
  pill: { flexDirection: 'row', alignSelf: 'flex-start', maxWidth: '100%' },
  shrink: { flexShrink: 1, minWidth: 0 },
  // The inline value shortens before the label that names it does.
  givesWayFirst: { flexShrink: 1000000 },
  cross: {
    borderWidth: FIELD_BORDER_WIDTH,
    borderRightWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
