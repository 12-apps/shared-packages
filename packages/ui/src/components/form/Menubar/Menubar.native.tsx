import * as React from 'react';
import { ActivityIndicator, Animated, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { BarButton, BarMenu, pickItem, type BarButtonProps } from './Menubar.item.native';
import { barLook, barPadding, groupLook } from './Menubar.look.native';
import { GROUP_SIZE, MENUBAR_SIZES, PULSE, SPINNER_SIZE } from './Menubar.metrics';
import { barPart } from './Menubar.paint';
import { MenubarSeparator } from './Menubar.separator.native';
import type { MenubarGroupProps, MenubarItem, MenubarProps } from './Menubar.types.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { useLoopedProgress } from '../../../platform/animation';
import { asPage } from '../../../platform/as-page.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { OnPage } from '../../../platform/on-page.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

export { MenubarSeparator };

const styles = StyleSheet.create({
  across: { flexDirection: 'row', alignItems: 'center' },
  down: { flexDirection: 'column', alignItems: 'flex-start' },
  /** As tall as its content: a `ScrollView` takes all the room there is by itself. */
  scroller: { flexGrow: 0, flexShrink: 0 },
  /** At least as wide as the bar, so what the caller hangs off the end reaches it. */
  content: { flexGrow: 1 },
  logo: { flexDirection: 'row', alignItems: 'center' },
  end: { marginLeft: 'auto' },
  hugging: { alignSelf: 'flex-start', maxWidth: '100%' },
});

interface BarItemsProps extends Pick<BarButtonProps, 'ink' | 'wash' | 'metrics' | 'onFocus' | 'onBlur'> {
  items: MenubarItem[];
  orientation: NonNullable<MenubarProps['orientation']>;
  disabled: boolean;
  onClick: MenubarProps['onClick'];
}

function BarItems({ items, orientation, disabled, onClick, ...shared }: BarItemsProps): React.JSX.Element {
  const theme = useUiTheme();
  const vertical = orientation === 'vertical';
  return (
    <View
      style={[vertical ? styles.down : styles.across, styles.content, { gap: theme.spacing(vertical ? 0.5 : 1) }]}
    >
      {items.map((item) => {
        if (item.divider) return <MenubarSeparator key={item.id} orientation={orientation} />;
        const button = {
          ...shared,
          label: item.label,
          icon: item.icon,
          disabled: disabled || Boolean(item.disabled),
          testID: `menubar-button-${item.id}`,
        };
        return item.children?.length ? (
          <BarMenu key={item.id} {...button} items={item.children} onPick={onClick} />
        ) : (
          <BarButton key={item.id} {...button} onActivate={() => pickItem(item, onClick)} />
        );
      })}
    </View>
  );
}

/** The slow fade of a bar that pulses, which a person who asked for less motion does not get. */
function usePulse(pulse: boolean) {
  const reduced = useReducedMotion();
  const moving = pulse && !reduced;
  const progress = useLoopedProgress(moving, { durationMs: PULSE.durationMs });
  return moving
    ? { opacity: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, PULSE.low, 1] }) }
    : undefined;
}

/** What the bar holds: the logo, the items or the spinner in their place, and the end content. */
function BarContent({ ink, wash, ...props }: MenubarProps & { ink: string; wash: string }): React.JSX.Element {
  const { items, size = 'md', orientation = 'horizontal', loading = false, disabled = false } = props;
  const { logo, endContent, onClick, onFocus, onBlur } = props;
  const theme = useUiTheme();
  const metrics = MENUBAR_SIZES[size];
  const text = { color: ink, fontSize: metrics.fontSize };
  return (
    <>
      {logo ? (
        <View style={[styles.logo, { marginRight: theme.spacing(2) }]}>{renderTextChildren(inkedIcon(logo, ink), text)}</View>
      ) : null}
      {loading ? (
        <ActivityIndicator size={SPINNER_SIZE} color={ink} />
      ) : (
        <BarItems
          items={items}
          orientation={orientation}
          disabled={disabled}
          onClick={onClick}
          ink={ink}
          wash={wash}
          metrics={metrics}
          onFocus={onFocus}
          onBlur={onBlur}
        />
      )}
      {endContent ? <View style={styles.end}>{renderTextChildren(inkedIcon(endContent, ink), text)}</View> : null}
    </>
  );
}

/**
 * The native `Menubar`: the web's bar, with a `DropdownMenu` under each item that
 * has children. A bar wider than its room scrolls sideways; the scroller is the
 * named toolbar itself.
 */
export const Menubar = asPage(function Menubar(props: MenubarProps): React.JSX.Element {
  const { ariaLabel, size = 'md', orientation, loading = false, fullWidth = true, pulse = false, style } = props;
  const theme = useUiTheme();
  const fade = usePulse(pulse);
  const { bar, ink, wash, own } = barLook(theme, props);
  const vertical = orientation === 'vertical';
  const toolbar = { role: 'toolbar', 'aria-label': ariaLabel, 'aria-busy': loading } as const;
  const inside: ViewStyle[] = [
    vertical ? styles.down : styles.across,
    styles.content,
    barPadding(theme, size),
    { gap: theme.spacing(1) },
  ];
  const held = <BarContent {...props} ink={ink} wash={wash} />;
  // What stands on a bar painted in a colour (a Button at its end) is calculated on that colour.
  const content = own ? <OnPage own={own} letsThrough>{held}</OnPage> : held;

  return (
    <Animated.View
      // As on the web, only the strip along the top of a page is its banner.
      role={vertical ? undefined : 'banner'}
      testID={resolveTestId(props)}
      style={[bar, !fullWidth && styles.hugging, fade, style]}
    >
      {vertical ? (
        <View {...toolbar} style={inside}>
          {content}
        </View>
      ) : (
        <ScrollView
          horizontal
          {...toolbar}
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          style={styles.scroller}
          contentContainerStyle={inside}
        >
          {content}
        </ScrollView>
      )}
    </Animated.View>
  );
}, (props) => barPart(props));
(Menubar as InlineLevel).inlineLevel = false;

/** A button of its own with a menu under it, in the caller's bar. */
export function MenubarGroup(props: MenubarGroupProps): React.JSX.Element {
  const { label, items, icon, disabled = false, open, onOpenChange, onClick, style } = props;
  const theme = useUiTheme();
  return (
    <BarMenu
      label={label}
      icon={icon}
      disabled={disabled}
      {...groupLook(theme)}
      metrics={GROUP_SIZE}
      style={style}
      testID={resolveTestId(props)}
      items={items}
      onPick={onClick}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}
MenubarGroup.displayName = 'MenubarGroup';
(MenubarGroup as InlineLevel).inlineLevel = true;
