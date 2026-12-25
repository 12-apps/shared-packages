import * as React from 'react';
import { ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import type { RefObject } from 'react';

import type { ContentToolbarProps } from './ContentToolbar.types';
import type { InlineLevel } from '../../../platform/inline-level';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Button } from '../../form/Button/Button.native';
import { Checkbox } from '../../form/Checkbox/Checkbox.native';
import { Text } from '../../typography/Text/Text.native';
import { Box } from '../Box/Box.native';
import { OptionSlotContext, type OptionSlot } from '../ChoiceRow/option-slot.native';
import { useCompact } from '../useCompact/useCompact.native';

/** The web's `edgeAlign` pull: a text button's inner padding, in spacing units. */
const EDGE_PULL = -1.5;
/** The right cluster's gap, in px, as the web's: wider while selecting. */
const RIGHT_GAP_PX = { selecting: 14, browsing: 5 } as const;
/** The divider between Clear All and the count, in px. */
const DIVIDER_PX = 16;

type Compact = { compact: boolean };

/**
 * Native only: a measure (`ref` + `onLayout`) spread on the leading strip, so
 * a host that sheds its leading controls can read the room the strip was
 * actually drawn at (the DataViews overflow ladder, `useFilterOverflow`).
 */
export interface NativeContentToolbarProps extends ContentToolbarProps {
  leadingMeasureProps?: { ref: RefObject<View | null>; onLayout: (event: LayoutChangeEvent) => void };
}

/**
 * What lets Clear All's label take a second line, as the web's does when the
 * cluster is squeezed (beside `leadingControls` on a phone): a native button
 * label is one line except in an option slot that wraps. Nothing is measured
 * and no row is filled; the box around the button is what may shrink.
 */
const WRAPPING_LABEL: OptionSlot = { wrap: true, measure: false, register: () => () => undefined, report: () => undefined };

/** The narrowest each squeezed label may get: its longest word, in px (0 until measured). */
interface WordFloors {
  clear: number;
  count: number;
}

const NO_FLOORS: WordFloors = { clear: 0, count: 0 };

/** A label's words, once each. */
const wordsOf = (text: string): string[] => [...new Set(text.split(/\s+/).filter(Boolean))];

/**
 * Each word of a label drawn alone, hidden, on a canvas wide enough for any
 * word: the column is as wide as the longest one. Yoga has no `min-content`,
 * so this is what keeps a squeezed label from breaking inside a word, as the
 * web's never does. It takes no room, no press and no focus, and a screen
 * reader does not see it (the pattern of `ChoiceRow`'s option copy).
 */
function WordFloor({
  text,
  drawWord,
  onFloor,
  testID,
}: {
  text: string;
  drawWord: (word: string) => React.ReactElement;
  onFloor: (px: number) => void;
  testID: string;
}): React.JSX.Element {
  const onLayout = React.useCallback((event: LayoutChangeEvent) => onFloor(Math.ceil(event.nativeEvent.layout.width)), [onFloor]);
  return (
    <View aria-hidden style={styles.clip}>
      <View style={styles.canvas}>
        <View onLayout={onLayout} style={styles.words} testID={testID}>
          {wordsOf(text).map((word) => (
            <React.Fragment key={word}>{drawWord(word)}</React.Fragment>
          ))}
        </View>
      </View>
    </View>
  );
}

/**
 * Below `md`, a compact box that selects all, or clears once something is
 * ticked. Partial (`indeterminate`) while only some are, when the caller says
 * so through `allSelected`, as the table's own header box does.
 */
function SelectAllBox({
  hasSelection,
  allSelected,
  selectAll,
  clearSelection,
  selectAllTestId,
  selectAllLabel,
}: Pick<
  ContentToolbarProps,
  'hasSelection' | 'allSelected' | 'selectAll' | 'clearSelection' | 'selectAllTestId' | 'selectAllLabel'
>): React.JSX.Element {
  return (
    <Checkbox
      size="sm"
      checked={allSelected ?? hasSelection}
      indeterminate={hasSelection && allSelected === false}
      onChange={() => (hasSelection && allSelected !== false ? clearSelection() : selectAll())}
      aria-label={selectAllLabel}
      data-testid={`${selectAllTestId}-checkbox`}
    />
  );
}

/** Clear All, the count, and the host's `selectionExtra`: what exists only while something is ticked. */
function SelectionState({
  compact,
  selectedCount,
  selectedCountLabel,
  clearSelection,
  clearAllTestId,
  clearAllText,
  selectionExtra,
  floors,
  onFloors,
}: Compact & {
  floors: WordFloors;
  onFloors: React.Dispatch<React.SetStateAction<WordFloors>>;
} & Pick<
    ContentToolbarProps,
    'selectedCount' | 'selectedCountLabel' | 'clearSelection' | 'clearAllTestId' | 'clearAllText' | 'selectionExtra'
  >): React.JSX.Element {
  const countText = selectedCountLabel(selectedCount);
  const onClearFloor = React.useCallback((clear: number) => onFloors((now) => (now.clear === clear ? now : { ...now, clear })), [onFloors]);
  const onCountFloor = React.useCallback((count: number) => onFloors((now) => (now.count === count ? now : { ...now, count })), [onFloors]);
  return (
    <>
      {/* It may shrink and wrap, never below its longest word. */}
      <Box shrink={1} minWidth={floors.clear} testID="content-toolbar-clear-all">
        <WordFloor
          text={clearAllText}
          onFloor={onClearFloor}
          testID="content-toolbar-clear-all-floor"
          drawWord={(word) => (
            <Button variant="text" size="sm" color="neutral" disabled>
              {word}
            </Button>
          )}
        />
        <OptionSlotContext.Provider value={WRAPPING_LABEL}>
          <Button variant="text" size="sm" color="neutral" onPress={clearSelection} data-testid={clearAllTestId}>
            {clearAllText}
          </Button>
        </OptionSlotContext.Provider>
      </Box>
      <Box bordered="left" height={DIVIDER_PX} alignSelf="center" />
      {/* The whole count is read: it wraps by whole words rather than ending in an ellipsis. */}
      <Box shrink={1} minWidth={floors.count} testID="content-toolbar-count">
        <WordFloor
          text={countText}
          onFloor={onCountFloor}
          testID="content-toolbar-count-floor"
          drawWord={(word) => (
            <Text size="sm" noWrap>
              {word}
            </Text>
          )}
        />
        <Text color="secondary" size="sm" testID="selected-count-indicator">
          {countText}
        </Text>
      </Box>
      {selectionExtra === undefined ? null : (
        <>
          {/* On a phone the widening starts its own line, a deliberate break as on the web. */}
          {compact ? <Box width="100%" height={0} testID="selection-extra-break" /> : null}
          {selectionExtra}
        </>
      )}
    </>
  );
}

/** Select All (a text button from `md`, a box below it), then the selection's state and the actions. */
function SelectionCluster({
  compact,
  hasSelection,
  edgeAlign,
  selectAllText,
  selectAllTestId,
  selectAll,
  actions,
  ...rest
}: Compact &
  Omit<ContentToolbarProps, 'rightControls' | 'leadingControls' | 'exclusiveSelection'>): React.JSX.Element {
  // Browsing on a phone it keeps its content's width; selecting it may shrink
  // and wrap, so "Ações" never goes past the toolbar's edge. From `md` it grows.
  const grows = compact ? hasSelection : true;
  // Squeezed beside the leading group, it keeps its widest label's longest
  // word, so the leading group (which scrolls) is what gives way.
  const [floors, setFloors] = React.useState<WordFloors>(NO_FLOORS);
  const floor = hasSelection ? Math.max(floors.clear, floors.count) : 0;
  return (
    <Box
      direction="row"
      align="center"
      wrap={compact}
      columnGap={1.5}
      rowGap={1}
      grow={grows ? 1 : 0}
      shrink={grows ? 1 : 0}
      minWidth={floor}
      ml={edgeAlign ? EDGE_PULL : 0}
      testID="content-toolbar-selection"
    >
      {compact ? (
        <SelectAllBox hasSelection={hasSelection} selectAll={selectAll} selectAllTestId={selectAllTestId} {...rest} />
      ) : (
        <Button variant="text" size="sm" color="neutral" onPress={selectAll} data-testid={selectAllTestId}>
          {selectAllText}
        </Button>
      )}
      {hasSelection ? <SelectionState compact={compact} floors={floors} onFloors={setFloors} {...rest} /> : null}
      {actions === undefined ? null : (
        <Box direction="row" align="center" ml={0.5}>
          {actions}
        </Box>
      )}
    </Box>
  );
}

/** The leading group (search, filters) scrolling sideways, and the right-hand controls. */
function BrowsingClusters({
  hasSelection,
  leadingControls,
  rightControls,
  edgeAlign,
  leadingMeasureProps,
}: Pick<
  NativeContentToolbarProps,
  'hasSelection' | 'leadingControls' | 'rightControls' | 'edgeAlign' | 'leadingMeasureProps'
>): React.JSX.Element {
  const theme = useUiTheme();
  const gapPx = hasSelection ? RIGHT_GAP_PX.selecting : RIGHT_GAP_PX.browsing;
  // Without a leading group the controls wrap, and only a box that can shrink to its line ever wraps.
  const wraps = leadingControls === undefined;
  return (
    <>
      {leadingControls === undefined ? null : (
        <Box grow={1} shrink={1} minWidth={0} testID="content-toolbar-leading" {...leadingMeasureProps}>
          <ScrollView
            horizontal
            testID="content-toolbar-leading-scroll"
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.leading, { gap: theme.spacing(1) }]}
          >
            {leadingControls}
          </ScrollView>
        </Box>
      )}
      <Box
        direction="row"
        align="center"
        wrap={wraps}
        shrink={wraps ? 1 : 0}
        gap={gapPx / theme.spacing(1)}
        ml="auto"
        mr={edgeAlign ? EDGE_PULL : 0}
        testID="content-toolbar-controls"
      >
        {rightControls}
      </Box>
    </>
  );
}

/**
 * The native `ContentToolbar`: the content page's bar of selection (Select
 * All, Clear All, the count, the actions) and browsing controls. Same props
 * as the web's. Without `leadingControls` its groups wrap onto more lines;
 * with them the bar keeps one line and the leading group scrolls sideways.
 * Below the theme's `md` the select-all is a checkbox. No colour is set in a
 * style: every ink goes through a component's own prop.
 */
export function ContentToolbar({
  rightControls,
  leadingControls,
  exclusiveSelection = false,
  hasSelection,
  edgeAlign = false,
  leadingMeasureProps,
  ...rest
}: NativeContentToolbarProps): React.JSX.Element {
  const theme = useUiTheme();
  const compact = useCompact(theme.breakpoints.md);
  // Exclusive: nothing ticked shows no Select All; something ticked shows only the selection.
  const showSelection = !exclusiveSelection || hasSelection;
  const showControls = !exclusiveSelection || !hasSelection;
  return (
    <Box
      direction="row"
      align="center"
      justify="between"
      wrap={leadingControls === undefined}
      gap={2}
      rowGap={1}
      testID="content-toolbar"
    >
      {showSelection ? (
        <SelectionCluster
          compact={compact}
          hasSelection={hasSelection}
          edgeAlign={edgeAlign}
          {...rest}
        />
      ) : null}
      {showControls ? (
        <BrowsingClusters
          hasSelection={hasSelection}
          leadingControls={leadingControls}
          rightControls={rightControls}
          edgeAlign={edgeAlign}
          leadingMeasureProps={leadingMeasureProps}
        />
      ) : null}
    </Box>
  );
}

(ContentToolbar as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  leading: { alignItems: 'center' },
  clip: { position: 'absolute', top: 0, left: 0, width: 0, height: 0, overflow: 'hidden', opacity: 0, pointerEvents: 'none' },
  canvas: { position: 'absolute', top: 0, left: 0, width: 10000, flexDirection: 'row', alignItems: 'flex-start' },
  words: { alignSelf: 'flex-start', alignItems: 'flex-start', flexGrow: 0, flexShrink: 0 },
});
