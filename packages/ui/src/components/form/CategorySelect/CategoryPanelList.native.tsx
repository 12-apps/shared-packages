import * as React from 'react';
import { FlatList, ScrollView, Text, View, type ListRenderItemInfo } from 'react-native';

import { categoryCheckState, flattenRows, isLeafCategory, leavesOf, type CategoryRowRef } from './category-tree';
import { CategorySectionHeading, CategoryTreeRow } from './CategoryRows.native';
import { buttonRowStyle, emptyBodyStyle, emptyStyle, emptyTitleStyle, messageButtonStyle } from './CategoryPanel.look.native';
import { listContentStyle, listStyle, skeletonsStyle } from './CategoryRows.look.native';
import { px } from './CategorySelect.look.native';
import { METRICS } from './CategorySelect.metrics';
import type { CategoryGroup } from './CategorySelect.types';
import type { CategoryActions } from './useCategoryCommit';
import type { CategorySelectState } from './useCategorySelect';
import type { CategorySelectCopy } from '../../../copy';
import { webAria, webRole } from '../../../platform/aria';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Skeleton } from '../../layout/Skeleton/Skeleton.native';
import { Button } from '../Button/Button.native';

/** How many skeleton rows stand in for the catalogue while it loads. */
const SKELETON_ROWS = 6;

interface PanelListProps {
  copy: CategorySelectCopy;
  state: CategorySelectState;
  actions: CategoryActions;
  sheet: boolean;
  single: boolean;
  loading: boolean;
  showCounts: boolean;
  allowParentSelection: boolean;
  onClearQuery: () => void;
  onCreateCategory: ((name?: string) => void) | undefined;
  dataTestId: string;
}

function LoadingRows(): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={skeletonsStyle(theme)}>
      {Array.from({ length: SKELETON_ROWS }, (_unused, index) => (
        <Skeleton
          key={index}
          variant="rectangular"
          height={px(theme, METRICS.rowHeightPx)}
          borderRadius={px(theme, METRICS.rowRadiusPx)}
        />
      ))}
    </View>
  );
}

interface MessageProps {
  title: string;
  body: string;
  testID: string;
  children: React.ReactNode;
}

/** A title and a line under it, over whatever can be done about them. */
function Message({ title, body, testID, children }: MessageProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID={testID} style={emptyStyle(theme)}>
      <Text style={emptyTitleStyle(theme)}>{title}</Text>
      <Text style={emptyBodyStyle(theme)}>{body}</Text>
      <View style={buttonRowStyle(theme)}>{children}</View>
    </View>
  );
}

/** No categories exist at all: an onboarding moment, not an error. */
function EmptyCatalogue({ onCreateCategory, dataTestId, copy }: PanelListProps): React.JSX.Element {
  return (
    <Message title={copy.emptyTitle} body={copy.purpose} testID={`${dataTestId}-empty-catalogue`}>
      {onCreateCategory ? (
        <Button size="sm" wrapLabel style={messageButtonStyle} onPress={() => onCreateCategory()}>
          {copy.createCategory}
        </Button>
      ) : null}
    </Message>
  );
}

/** The search found nothing: offer creation, or the way back. */
function NoResults({ state, onClearQuery, onCreateCategory, dataTestId, copy }: PanelListProps): React.JSX.Element {
  const name = state.query.trim();
  return (
    <Message title={copy.noResults.title(state.query)} body={copy.noResults.hint} testID={`${dataTestId}-no-results`}>
      <Button size="sm" variant="outline" wrapLabel style={messageButtonStyle} onPress={onClearQuery}>
        {copy.noResults.clearSearch}
      </Button>
      {onCreateCategory ? (
        <Button
          size="sm"
          wrapLabel
          style={messageButtonStyle}
          onPress={() => onCreateCategory(name)}
          data-testid={`${dataTestId}-create`}
        >
          {copy.noResults.create(name)}
        </Button>
      ) : null}
    </Message>
  );
}

/** Every node on show by its id: a lookup per row would walk the tree each time. */
function nodesById(groups: CategoryGroup[], into = new Map<string, CategoryGroup>()): Map<string, CategoryGroup> {
  groups.forEach((group) => {
    into.set(group.category.id, group);
    nodesById(group.subcategories, into);
  });
  return into;
}

const keyOf = (row: CategoryRowRef): string => row.id;
const alwaysOpen = (): boolean => true;

/**
 * The tree, drawn as one flat list so that only the rows near the window exist,
 * however many the catalogue has.
 *
 * On a two-level tree in single-select a parent that cannot be picked is a
 * heading with its children always on show; the web's `CategoryPanelList` tells
 * why a third level turns that off.
 */
function Rows(props: PanelListProps): React.JSX.Element {
  const { state, actions, sheet, single, allowParentSelection, showCounts, dataTestId, copy } = props;
  const { visibleGroups, isExpanded, toggleExpanded, draft, query } = state;
  const theme = useUiTheme();
  const headings = single && !allowParentSelection && !state.deepTree;
  const rows = React.useMemo(
    () => (headings ? flattenRows(visibleGroups, alwaysOpen) : state.rows),
    [headings, visibleGroups, state.rows],
  );
  const nodes = React.useMemo(() => nodesById(visibleGroups), [visibleGroups]);

  const drawRow = ({ item }: ListRenderItemInfo<CategoryRowRef>): React.JSX.Element | null => {
    const node = nodes.get(item.id);
    if (node === undefined) return null;
    const leaf = isLeafCategory(node);
    if (headings && !leaf) return <CategorySectionHeading option={node.category} query={query} />;
    return (
      <CategoryTreeRow
        option={node.category}
        query={query}
        row={item}
        expanded={isExpanded(item.id)}
        sheet={sheet}
        checkState={allowParentSelection || leaf ? categoryCheckState(node, draft) : undefined}
        single={single}
        selectedCount={leaf ? 0 : leavesOf(node).filter((id) => draft.has(id)).length}
        showCounts={showCounts}
        onToggleExpanded={() => toggleExpanded(item.id)}
        onActivate={() => (leaf ? actions.activateSubcategory(item.id) : actions.activateCategory(node))}
        dataTestId={dataTestId}
        copy={copy}
      />
    );
  };

  return (
    <FlatList
      data={rows}
      keyExtractor={keyOf}
      renderItem={drawRow}
      initialNumToRender={12}
      windowSize={5}
      keyboardShouldPersistTaps="handled"
      testID={`${dataTestId}-list`}
      {...webRole('listbox')}
      {...(single ? {} : webAria({ 'aria-multiselectable': true }))}
      style={listStyle(theme, sheet)}
      contentContainerStyle={listContentStyle(theme)}
    />
  );
}

/** The scrolling body of the panel, and the three things it shows instead of rows. */
export function CategoryPanelList(props: PanelListProps): React.JSX.Element {
  const { state, loading, sheet, dataTestId } = props;
  const theme = useUiTheme();
  if (!loading && state.visibleGroups.length > 0) return <Rows {...props} />;
  const searched = state.query.trim().length > 0;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      testID={`${dataTestId}-list`}
      style={listStyle(theme, sheet)}
      contentContainerStyle={listContentStyle(theme)}
    >
      {loading ? <LoadingRows /> : null}
      {!loading && searched ? <NoResults {...props} /> : null}
      {!loading && !searched ? <EmptyCatalogue {...props} /> : null}
    </ScrollView>
  );
}
