import * as React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';

import { TabLabel } from './TabLabel.native';
import type { TabItem } from './Tabs.base';
import { DISABLED_STRIP_OPACITY, drawsPanels, PANELS_GAP } from './Tabs.metrics';
import { tabsPaint, type TabsPaint, type TabsPaintArgs } from './Tabs.paint.native';
import type { TabsProps } from './Tabs.types.native';
import { TabsPanel } from './TabsPanel.native';
import { useRevealSelected, type RevealSelected } from './use-reveal-selected.native';
import { resolveTestId } from '../../../platform/test-id';
import { webKeyDown, type WebKeyEvent } from '../../../platform/web-keys';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { InlineLevel } from '../../../platform/inline-level';

const styles = StyleSheet.create({
  // A horizontal `ScrollView` grows to fill a column; this one is as tall as its tabs.
  scroller: { flexGrow: 0, flexShrink: 1 },
  clipped: { overflow: 'hidden' },
  disabled: { opacity: DISABLED_STRIP_OPACITY, pointerEvents: 'none' },
  inert: { pointerEvents: 'none' },
  fullWidth: { width: '100%' },
});

/** Which tab a key moves the focus to: the next one that is on, round the ends. */
function focusTarget(items: TabItem[], from: number, key: string, vertical: boolean): number | undefined {
  const [back, forward] = vertical ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
  const on = items.flatMap((item, index) => (item.disabled ? [] : [index]));
  if (key === 'Home') return on[0];
  if (key === 'End') return on[on.length - 1];
  if (key === forward) return on.find((index) => index > from) ?? on[0];
  if (key === back) return on.filter((index) => index < from).pop() ?? on[on.length - 1];
  return undefined;
}

/** The tab a keyboard lands on: the selected one, else the first that is on. */
function tabStop(items: TabItem[], value: string | false): string | undefined {
  const selected = items.find((item) => item.id === value && !item.disabled);
  return (selected ?? items.find((item) => !item.disabled))?.id;
}

/**
 * The tab list's keyboard, where there is one: arrows, Home and End move the
 * focus and Space selects, as MUI's do (Enter is `Pressable`'s own). A device
 * sends none of these, and a single tab stop would hide the other tabs from a
 * hardware keyboard there, so the roving `tabIndex` is the browser's alone.
 */
function useTabKeys(nodes: React.RefObject<Map<string, View>>, items: TabItem[], value: string | false, vertical: boolean, select: (event: GestureResponderEvent, item: TabItem) => void) {
  const focused = React.useRef<string | null>(null);
  const focusedNode = React.useRef<View | undefined>(undefined);
  const axis = React.useRef(vertical);
  const stop = tabStop(items, value);

  // A strip that turns has new tabs, and the one that had the focus took it along.
  React.useLayoutEffect(() => {
    const turned = axis.current !== vertical;
    axis.current = vertical;
    if (focused.current === null) return;
    const node = nodes.current.get(focused.current);
    if (node === focusedNode.current) return;
    focused.current = null;
    // A browser scrolls the page to what it focuses. A device takes no options.
    if (turned) (node as { focus: (options: { preventScroll: boolean }) => void } | undefined)?.focus({ preventScroll: true });
  });

  const onKeyDown = (event: WebKeyEvent): void => {
    const from = items.findIndex((item) => item.id === focused.current);
    const current = items[from];
    if (current === undefined) return;
    if (event.key === ' ') {
      event.preventDefault();
      // The browser's key event stands in for the press, as on the web's `onChange`.
      select(event as unknown as GestureResponderEvent, current);
      return;
    }
    const target = focusTarget(items, from, event.key, vertical);
    if (target === undefined) return;
    event.preventDefault();
    nodes.current.get(items[target]!.id)?.focus();
  };

  const tabProps = (item: TabItem) => ({
    ref: (node: View | null) => {
      if (node) nodes.current.set(item.id, node);
      else nodes.current.delete(item.id);
    },
    onFocus: () => {
      focused.current = item.id;
      focusedNode.current = nodes.current.get(item.id);
    },
    onBlur: () => {
      focused.current = null;
    },
    ...(Platform.OS === 'web' ? { tabIndex: item.id === stop ? (0 as const) : (-1 as const) } : {}),
  });

  return { onKeyDown, tabProps };
}

interface TabProps {
  item: TabItem;
  selected: boolean;
  disabled: boolean;
  /** Not the last one, so a ruled strip draws its rule after it. */
  ruled: boolean;
  paint: TabsPaint;
  testID: string;
  controls: string | undefined;
  closeTabLabel: string;
  onSelect: (event: GestureResponderEvent) => void;
  onClose: () => void;
  onLayout: React.ComponentProps<typeof Pressable>['onLayout'];
  focusProps: ReturnType<ReturnType<typeof useTabKeys>['tabProps']>;
}

function Tab({ item, selected, disabled, ruled, paint, testID, controls, closeTabLabel, onSelect, onClose, onLayout, focusProps }: TabProps): React.JSX.Element {
  // A screen reader stops at the tab and cannot reach the button inside it, so
  // closing is also one of the tab's own actions there.
  const closing = item.closable === true && !disabled;
  return (
    <Pressable
      {...focusProps}
      testID={testID}
      id={`tab-${item.id}`}
      role="tab"
      aria-selected={selected}
      aria-disabled={disabled}
      // Not in React Native's props: react-native-web forwards it, a device ignores it.
      {...({ 'aria-controls': controls } as object)}
      accessibilityState={{ selected, disabled }}
      accessibilityActions={closing ? [{ name: 'close', label: closeTabLabel }] : undefined}
      onAccessibilityAction={closing ? ({ nativeEvent }) => nativeEvent.actionName === 'close' && onClose() : undefined}
      disabled={disabled}
      onPress={onSelect}
      onLayout={onLayout}
      style={({ pressed }) => [paint.tab({ selected, disabled, pressed }), ruled ? paint.divider : null]}
    >
      {({ pressed }) => (
        <>
          <TabLabel
            item={item}
            disabled={disabled}
            closeTabLabel={closeTabLabel}
            onSolid={selected && paint.solid}
            onClose={onClose}
            textStyle={paint.label({ selected, disabled, pressed })}
          />
          {selected && paint.indicator ? <View style={[styles.inert, paint.indicator]} /> : null}
        </>
      )}
    </Pressable>
  );
}

/** The tabs' own container: a row that swipes, or one that does not. */
function Track({ scrollable, vertical, reveal, paint, children }: { scrollable: boolean; vertical: boolean; reveal: RevealSelected; paint: TabsPaint; children: React.ReactNode }): React.JSX.Element {
  if (!scrollable) return <View style={[paint.list, styles.clipped]}>{children}</View>;
  return (
    <ScrollView
      // A scroller per axis: a kept one says nothing of a tab that moved and kept its size.
      key={vertical ? 'vertical' : 'horizontal'}
      ref={reveal.scrollRef}
      horizontal={!vertical}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      scrollEventThrottle={16}
      onScroll={reveal.onScroll}
      onLayout={reveal.onViewportLayout}
      style={styles.scroller}
      contentContainerStyle={paint.list}
    >
      {children}
    </ScrollView>
  );
}

/** What a strip is painted from, the props it left out filled in. */
function paintArgs(props: TabsProps, viewportWidth: number | undefined): TabsPaintArgs {
  const { variant = 'default', size = 'md', density = 'normal', color = 'primary', orientation = 'horizontal' } = props;
  const { scrollable = false, centered = false, showDividers, indicatorColor } = props;
  return { variant, size, density, color, orientation, scrollable, centered, showDividers, indicatorColor, viewportWidth };
}

function TabsBar({ testID, ...props }: TabsProps & { testID: string }): React.JSX.Element {
  const { items, value, onChange, onTabClose, closeTabLabel, disabled = false, scrollable = false } = props;
  const theme = useUiTheme();
  const vertical = props.orientation === 'vertical';
  const tabs = React.useRef(new Map<string, View>());
  const reveal = useRevealSelected({ enabled: scrollable, value, vertical, tabs });
  const paint = tabsPaint(theme, paintArgs(props, reveal.viewportWidth));
  const panels = drawsPanels(props);

  // MUI's rule: `onChange` says the selection moved, so the selected tab is silent.
  const select = (event: GestureResponderEvent, item: TabItem): void => {
    if (disabled || item.disabled || item.id === value) return;
    onChange(event, item.id);
  };
  const keys = useTabKeys(tabs, items, value, vertical, select);

  return (
    <View
      testID={`${testID}-list`}
      role="tablist"
      aria-orientation={vertical ? 'vertical' : undefined}
      onFocus={props.onFocus}
      onBlur={props.onBlur}
      style={[props.fullWidth ? styles.fullWidth : null, disabled ? styles.disabled : null]}
      {...webKeyDown(keys.onKeyDown)}
    >
      <Track scrollable={scrollable} vertical={vertical} reveal={reveal} paint={paint}>
        {items.map((item, index) => (
          <Tab
            key={item.id}
            item={item}
            selected={item.id === value}
            disabled={disabled || item.disabled === true}
            ruled={index < items.length - 1}
            paint={paint}
            testID={`${testID}-tab-${index}`}
            controls={panels ? `tabpanel-${item.id}` : undefined}
            closeTabLabel={closeTabLabel}
            onSelect={(event) => select(event, item)}
            onClose={() => onTabClose?.(item.id)}
            onLayout={(event) => reveal.onTabLayout(item.id, event)}
            focusProps={keys.tabProps(item)}
          />
        ))}
      </Track>
    </View>
  );
}

/**
 * The native `Tabs`: the same tabs, variants, sizes, counts, panels and test
 * ids on `Pressable`s, with the web's semantics (`tablist`, `tab`, `tabpanel`).
 * A `scrollable` strip swipes and brings the selected tab into view.
 */
export const Tabs = React.forwardRef<View, TabsProps>(function Tabs(props, ref) {
  const { items, value, variant = 'default', density, showDividers = false, tabPanelProps, style } = props;
  const theme = useUiTheme();
  const testId = resolveTestId(props, 'tabs') ?? 'tabs';

  return (
    <View ref={ref} testID={testId} style={style}>
      <TabsBar {...props} testID={testId} />
      {showDividers && variant !== 'enclosed' ? <View style={{ height: 1, backgroundColor: theme.palette.divider }} /> : null}
      {drawsPanels({ items, density }) ? (
        <View style={{ marginTop: variant === 'enclosed' ? 0 : theme.spacing(PANELS_GAP) }}>
          {items.map((item, index) => (
            <TabsPanel
              key={item.id}
              id={item.id}
              value={value}
              animate={props.animateContent}
              animationDuration={props.animationDuration}
              persist={props.persistContent}
              loading={props.loading}
              loadingComponent={props.loadingComponent}
              style={tabPanelProps?.style}
              testID={`${testId}-panel-${index}`}
            >
              {item.content}
            </TabsPanel>
          ))}
        </View>
      ) : null}
    </View>
  );
});

Tabs.displayName = 'Tabs';
(Tabs as InlineLevel).inlineLevel = false;
