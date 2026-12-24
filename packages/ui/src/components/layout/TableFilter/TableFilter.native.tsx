import * as React from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text as RNText, View } from 'react-native';

import { filterText, slotText, useCovering } from './TableFilter.look.native';
import { TABLE_FILTER } from './TableFilter.metrics';
import type {
  TableFilterLayoutProps,
  TableFilterMainProps,
  TableFilterPanelProps,
  TableFilterProps,
} from './TableFilter.types.native';
import { TableFilterContext, useTableFilterContext } from './TableFilterContext';
import { ClearCountContext } from './TableFilterDraft.native';
import {
  TableFilterCheckboxField,
  TableFilterKeyword,
  TableFilterRangeField,
  TableFilterSection,
} from './TableFilterFields.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { seenThrough, type InlineLevel } from '../../../platform/inline-level';
import { useKeyboardOverlapInWindow } from '../../../platform/keyboard-overlap.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { OverlayScope } from '../../../platform/overlay-scope.native';
import { renderTextChildren } from '../../../platform/text-children';
import { FieldScrollView } from '../../../platform/scroll-scope.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';
import { OnPageTheme, usePageTheme } from '../../../provider/PageTheme.native';

/** The clear link is one 18px line; this makes it 44 to a finger. */
const CLEAR_HIT_SLOP = { top: 13, bottom: 13, left: 13, right: 13 };

/**
 * The native `TableFilter`: the web's compound, with the same parts and props.
 *
 * From the theme's `sm` up, `Panel` opens beside `Main`, as on the web. Below
 * it the 280px panel would leave no room for the list, so it covers the whole
 * `Layout`, and Android's Back closes it.
 */
export function TableFilter({
  children, open, onOpenChange, hasActiveFilters = false, copy,
}: TableFilterProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <TableFilterContext.Provider value={{ open, onOpenChange, hasActiveFilters, copy }}>
      {renderTextChildren(children, slotText(theme))}
    </TableFilterContext.Provider>
  );
}
TableFilter.displayName = 'TableFilter';
(TableFilter as InlineLevel).inlineLevel = seenThrough;

const TableFilterLayout = ({ children, style }: TableFilterLayoutProps): React.JSX.Element => {
  const { open } = useTableFilterContext();
  const theme = useUiTheme();
  const covering = useCovering();
  const beside = open && !covering;
  return <View style={[styles.layout, { gap: beside ? theme.spacing(2) : 0 }, style]}>{renderTextChildren(children, slotText(theme))}</View>;
};
TableFilterLayout.displayName = 'TableFilter.Layout';
(TableFilterLayout as InlineLevel).inlineLevel = false;

const TableFilterMain = ({ children, style }: TableFilterMainProps): React.JSX.Element => {
  const { open } = useTableFilterContext();
  const theme = useUiTheme();
  const covered = useCovering() && open;
  return (
    <View aria-hidden={covered} style={[styles.main, style]}>
      <FieldScrollView>{renderTextChildren(children, slotText(theme))}</FieldScrollView>
    </View>
  );
};
TableFilterMain.displayName = 'TableFilter.Main';
(TableFilterMain as InlineLevel).inlineLevel = false;

/** The panel's way from closed (0) to open (1). */
function usePanelMotion(open: boolean): Animated.Value {
  const reduced = useReducedMotion();
  const [progress] = React.useState(() => new Animated.Value(open ? 1 : 0));

  React.useEffect(() => {
    const toValue = open ? 1 : 0;
    if (reduced) {
      progress.setValue(toValue);
      return undefined;
    }
    const motion = Animated.timing(progress, {
      toValue,
      duration: TABLE_FILTER.slideMs,
      easing: Easing.inOut(Easing.ease),
      // `width` is a layout property, which the native driver cannot run.
      useNativeDriver: false,
    });
    motion.start();
    return () => motion.stop();
  }, [open, progress, reduced]);

  return progress;
}

const TableFilterPanel = ({
  children, onClearAll, ariaLabel = EN_US_UI_LABELS.tableFilter.filters, clearTestId,
}: TableFilterPanelProps): React.JSX.Element => {
  const { open, onOpenChange, copy } = useTableFilterContext();
  const theme = usePageTheme();
  const covering = useCovering();
  const progress = usePanelMotion(open);
  const [clears, setClears] = React.useState(0);
  const clearAll = (): void => {
    setClears((count) => count + 1);
    onClearAll();
  };
  const { overlap, onLayout, ref } = useKeyboardOverlapInWindow();
  useEscapeKey(() => onOpenChange(false), { active: open && covering });

  const between = (closed: number, opened: number): Animated.AnimatedInterpolation<number> =>
    progress.interpolate({ inputRange: [0, 1], outputRange: [closed, opened] });
  const opacity = progress.interpolate({
    inputRange: [0, TABLE_FILTER.fadeMs / TABLE_FILTER.slideMs],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });

  return (
    <Animated.View
      ref={ref}
      onLayout={onLayout}
      role="complementary"
      aria-label={ariaLabel}
      aria-hidden={!open}
      style={[
        styles.panel,
        { backgroundColor: theme.palette.background.paper, pointerEvents: open ? 'auto' : 'none' },
        covering
          ? [styles.covering, { opacity }]
          : { width: between(0, TABLE_FILTER.panelWidth), borderLeftWidth: open ? 1 : 0, borderLeftColor: theme.palette.divider },
        // iOS moves the scroller itself, below. On Android a shorter scroller brings its focused field into view.
        { paddingBottom: Platform.OS === 'ios' ? 0 : overlap },
      ]}
    >
      {/*
        Gone from the first frame of a close, as on the web: only the empty frame slides or fades away, so no key, finger
        or screen reader reaches a control on its way out. `none` rather than unmounted keeps the drafts and the scroll.
      */}
      <Animated.View style={[styles.content, covering ? null : [styles.beside, { opacity }], open ? null : styles.gone]}>
        <OverlayScope when={covering} inPage>
          <FieldScrollView automaticallyAdjustKeyboardInsets>
            <View style={{ gap: theme.spacing(2.5), padding: theme.spacing(2) }}>
              <Pressable
                role="button"
                testID={clearTestId}
                onPress={clearAll}
                hitSlop={CLEAR_HIT_SLOP}
                style={styles.clear}
              >
                <RNText style={[filterText(theme, TABLE_FILTER.labelFont), styles.clearText]}>{copy.clearAllFilters}</RNText>
              </Pressable>
              <OnPageTheme>
                <ClearCountContext.Provider value={clears}>{renderTextChildren(children, slotText(theme))}</ClearCountContext.Provider>
              </OnPageTheme>
            </View>
          </FieldScrollView>
        </OverlayScope>
      </Animated.View>
    </Animated.View>
  );
};
TableFilterPanel.displayName = 'TableFilter.Panel';
(TableFilterPanel as InlineLevel).inlineLevel = false;

TableFilter.Layout = TableFilterLayout;
TableFilter.Main = TableFilterMain;
TableFilter.Panel = TableFilterPanel;
TableFilter.Keyword = TableFilterKeyword;
TableFilter.Section = TableFilterSection;
TableFilter.CheckboxField = TableFilterCheckboxField;
TableFilter.RangeField = TableFilterRangeField;

const styles = StyleSheet.create({
  layout: { flex: 1, flexDirection: 'row', alignItems: 'stretch', minHeight: 0, minWidth: 0, overflow: 'hidden' },
  main: { flex: 1, minWidth: 0 },
  panel: { flexShrink: 0, alignSelf: 'stretch', overflow: 'hidden' },
  covering: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 1 },
  content: { flex: 1, minHeight: 0 },
  // The full width from the first frame, so the fields do not wrap again while the panel opens.
  beside: { width: TABLE_FILTER.panelWidth - 1 },
  gone: { display: 'none' },
  clear: { alignSelf: 'flex-end' },
  clearText: { textAlign: 'right' },
});
