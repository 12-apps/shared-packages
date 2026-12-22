import * as React from 'react';
import { Animated, Easing, Platform, Pressable, ScrollView, StyleSheet, Text as RNText, View } from 'react-native';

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
import { useWindowKeyboardOverlap } from '../../../platform/keyboard-overlap.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';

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

const TableFilterLayout = ({ children, style }: TableFilterLayoutProps): React.JSX.Element => {
  const { open } = useTableFilterContext();
  const theme = useUiTheme();
  const covering = useCovering();
  const beside = open && !covering;
  return <View style={[styles.layout, { gap: beside ? theme.spacing(2) : 0 }, style]}>{renderTextChildren(children, slotText(theme))}</View>;
};
TableFilterLayout.displayName = 'TableFilter.Layout';

const TableFilterMain = ({ children, style }: TableFilterMainProps): React.JSX.Element => {
  const { open } = useTableFilterContext();
  const theme = useUiTheme();
  const covered = useCovering() && open;
  return (
    <View aria-hidden={covered} style={[styles.main, style]}>
      <ScrollView keyboardShouldPersistTaps="handled">{renderTextChildren(children, slotText(theme))}</ScrollView>
    </View>
  );
};
TableFilterMain.displayName = 'TableFilter.Main';

/** The panel's way from closed (0) to open (1), and whether any of it is still drawn. */
function usePanelMotion(open: boolean): { progress: Animated.Value; drawn: boolean } {
  const reduced = useReducedMotion();
  const [progress] = React.useState(() => new Animated.Value(open ? 1 : 0));
  const [leaving, setLeaving] = React.useState(false);
  const [wasOpen, setWasOpen] = React.useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setLeaving(!open);
  }

  React.useEffect(() => {
    const toValue = open ? 1 : 0;
    // Never set while open. React keeps even a set to the same value, and would apply it over the `true` that a press
    // on close sets above, so the content would go before the slide starts.
    const arrive = (): void => {
      if (!open) setLeaving(false);
    };
    if (reduced) {
      progress.setValue(toValue);
      arrive();
      return undefined;
    }
    const motion = Animated.timing(progress, {
      toValue,
      duration: TABLE_FILTER.slideMs,
      easing: Easing.inOut(Easing.ease),
      // `width` is a layout property, which the native driver cannot run.
      useNativeDriver: false,
    });
    motion.start(({ finished }) => {
      if (finished) arrive();
    });
    return () => motion.stop();
  }, [open, progress, reduced]);

  return { progress, drawn: open || leaving };
}

const TableFilterPanel = ({
  children, onClearAll, ariaLabel = EN_US_UI_LABELS.tableFilter.filters, clearTestId,
}: TableFilterPanelProps): React.JSX.Element => {
  const { open, onOpenChange, copy } = useTableFilterContext();
  const theme = useUiTheme();
  const covering = useCovering();
  const { progress, drawn } = usePanelMotion(open);
  const panel = React.useRef<View>(null);
  const [clears, setClears] = React.useState(0);
  const clearAll = (): void => {
    setClears((count) => count + 1);
    onClearAll();
  };
  const { overlap, onLayout } = useWindowKeyboardOverlap(panel);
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
      ref={panel}
      onLayout={onLayout}
      role="complementary"
      aria-label={ariaLabel}
      aria-hidden={!open}
      style={[
        styles.panel,
        { backgroundColor: theme.palette.background.paper, pointerEvents: open ? 'auto' : 'none' },
        covering
          ? [styles.covering, { opacity }, drawn ? null : styles.gone]
          : { width: between(0, TABLE_FILTER.panelWidth), borderLeftWidth: drawn ? 1 : 0, borderLeftColor: theme.palette.divider },
        // iOS moves the scroller itself, below. On Android a shorter scroller brings its focused field into view.
        { paddingBottom: Platform.OS === 'ios' ? 0 : overlap },
      ]}
    >
      {/* `none` rather than unmounted: a closed panel keeps its drafts and its scroll, and nothing in it can be reached. */}
      <Animated.View style={[styles.content, covering ? null : [styles.beside, { opacity }], drawn ? null : styles.gone]}>
        <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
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
            <ClearCountContext.Provider value={clears}>{renderTextChildren(children, slotText(theme))}</ClearCountContext.Provider>
          </View>
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
};
TableFilterPanel.displayName = 'TableFilter.Panel';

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
