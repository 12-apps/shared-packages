import * as React from 'react';
import { ScrollView, StyleSheet } from 'react-native';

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
 * What lets Clear All's label take a second line, as the web's does when the
 * cluster is squeezed (beside `leadingControls` on a phone): a native button
 * label is one line except in an option slot that wraps. Nothing is measured
 * and no row is filled; the box around the button is what may shrink.
 */
const WRAPPING_LABEL: OptionSlot = { wrap: true, measure: false, register: () => () => undefined, report: () => undefined };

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
}: Compact &
  Pick<
    ContentToolbarProps,
    'selectedCount' | 'selectedCountLabel' | 'clearSelection' | 'clearAllTestId' | 'clearAllText' | 'selectionExtra'
  >): React.JSX.Element {
  return (
    <>
      <Box shrink={1} minWidth={0} testID="content-toolbar-clear-all">
        <OptionSlotContext.Provider value={WRAPPING_LABEL}>
          <Button variant="text" size="sm" color="neutral" onPress={clearSelection} data-testid={clearAllTestId}>
            {clearAllText}
          </Button>
        </OptionSlotContext.Provider>
      </Box>
      <Box bordered="left" height={DIVIDER_PX} alignSelf="center" />
      {/* The whole count is read: it wraps rather than ending in an ellipsis. */}
      <Box shrink={1} minWidth={0} testID="content-toolbar-count">
        <Text color="secondary" size="sm" testID="selected-count-indicator">
          {selectedCountLabel(selectedCount)}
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
  return (
    <Box
      direction="row"
      align="center"
      wrap={compact}
      columnGap={1.5}
      rowGap={1}
      grow={grows ? 1 : 0}
      shrink={grows ? 1 : 0}
      minWidth={0}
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
      {hasSelection ? <SelectionState compact={compact} {...rest} /> : null}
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
}: Pick<ContentToolbarProps, 'hasSelection' | 'leadingControls' | 'rightControls' | 'edgeAlign'>): React.JSX.Element {
  const theme = useUiTheme();
  const gapPx = hasSelection ? RIGHT_GAP_PX.selecting : RIGHT_GAP_PX.browsing;
  return (
    <>
      {leadingControls === undefined ? null : (
        <Box grow={1} shrink={1} minWidth={0} testID="content-toolbar-leading">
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
        wrap={leadingControls === undefined}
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
  ...rest
}: ContentToolbarProps): React.JSX.Element {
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
        />
      ) : null}
    </Box>
  );
}

(ContentToolbar as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  leading: { alignItems: 'center' },
});
