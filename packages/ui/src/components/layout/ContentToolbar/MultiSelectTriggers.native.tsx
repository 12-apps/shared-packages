import * as React from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { pillLook, triggerInks } from './MultiSelectDropdown.look.native';
import { MULTI_SELECT } from './MultiSelectDropdown.metrics';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';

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

/** Compact `Label:` text button for a horizontal toolbar (the default layout). */
export function InlineTrigger({ label, triggerLabel, open, onOpen, anchorRef, testId }: TriggerProps): React.JSX.Element {
  const theme = useUiTheme();
  const inks = triggerInks(theme);
  const { fontSize, fontWeight, chevron } = MULTI_SELECT.inline;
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
        style={[styles.shrink, { minWidth: 0, paddingHorizontal: theme.spacing(1), gap: theme.spacing(0.5) }]}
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
        style={{
          paddingHorizontal: theme.spacing(1.5),
          borderColor: inks.edge,
          backgroundColor: theme.palette.background.paper,
        }}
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
  onClear: () => void;
  clearLabel: string;
};

/**
 * Rounded outlined chip (`Label ▾`, `Label (N) ▾` when selected) for a filter
 * row. The clear cross is drawn on the pill but is a button BESIDE the trigger,
 * not inside it: a screen reader reaches both, and pressing it opens nothing.
 */
export function PillTrigger(props: PillTriggerProps): React.JSX.Element {
  const { label, open, onOpen, anchorRef, testId, selectedCount, onClear, clearLabel } = props;
  const theme = useUiTheme();
  const active = selectedCount > 0;
  const look = pillLook(theme, active);
  const { fontSize, fontWeight, chevron, clear } = MULTI_SELECT.pill;
  const inset = theme.spacing(1.5);
  // The cross, its inset and half a unit before the label.
  const leading = inset + clear + theme.spacing(0.5);
  return (
    <View style={styles.pill}>
      <Button
        ref={anchorRef}
        variant="outline"
        color="neutral"
        data-testid={testId}
        {...menuState(open)}
        onPress={onOpen}
        icon={<Icon name="KeyboardArrowDown" size={chevron} color={look.text} />}
        iconPosition="right"
        style={[
          styles.shrink,
          {
            minWidth: 0,
            paddingHorizontal: inset,
            borderColor: look.edge,
            backgroundColor: look.ground,
          },
          active ? { paddingLeft: leading } : null,
        ]}
      >
        <Text
          numberOfLines={1}
          style={[styles.shrink, fontOf(theme.typography.fontFamily, fontSize, fontWeight), { color: look.text }]}
        >
          {active ? `${label} (${selectedCount})` : label}
        </Text>
      </Button>
      {active ? (
        <Pressable
          role="button"
          aria-label={clearLabel}
          testID={testId === undefined ? undefined : `${testId}-clear`}
          onPress={onClear}
          style={[styles.cross, { width: leading }]}
        >
          <Icon name="Close" size={clear} color={look.cross} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', maxWidth: '100%' },
  stacked: { alignSelf: 'stretch' },
  value: { flex: 1, textAlign: 'left' },
  pill: { alignSelf: 'flex-start', maxWidth: '100%' },
  shrink: { flexShrink: 1, minWidth: 0 },
  cross: { position: 'absolute', left: 0, top: 0, bottom: 0, alignItems: 'flex-end', justifyContent: 'center' },
});
