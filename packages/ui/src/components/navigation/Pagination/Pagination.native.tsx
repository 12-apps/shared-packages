import * as React from 'react';
import { StyleSheet, View } from 'react-native';

import {
  defaultItemLabel,
  PAGINATION_DEFAULTS,
  PAGINATION_LABEL,
  PAGINATION_TEST_ID,
} from './Pagination.base';
import { itemMargin, listStyle, type ItemLook } from './Pagination.look.native';
import { PAGINATION_BLOCK_GAP } from './Pagination.metrics';
import { paginationItems, type PaginationItemModel } from './Pagination.range';
import type { PaginationProps } from './Pagination.types.native';
import { ItemsPerPageSelect, PageInfo, PaginationItem } from './PaginationParts.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { childTestId, resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { withDefaults } from '../../../utils/withDefaults';

type Resolved = PaginationProps & typeof PAGINATION_DEFAULTS;

/** The items to draw. Dots say where you are and nothing else: no window, no steps, no ellipsis. */
function itemsFor(p: Resolved): PaginationItemModel[] {
  if (p.variant !== 'dots') return paginationItems(p);
  return paginationItems({
    ...p,
    boundaryCount: 0,
    siblingCount: 0,
    showFirstButton: false,
    showLastButton: false,
    hidePrevButton: true,
    hideNextButton: true,
  }).filter((item) => item.type === 'page');
}

/** A page keeps its key as the window moves, so the pressed button keeps the focus. */
const keyOf = (item: PaginationItemModel): string => (item.type === 'page' ? `page-${item.page}` : item.type);

/**
 * The native `Pagination`: the web's variants, sizes and page windows on a row
 * of `Pressable`s, under the same test ids and the same labels.
 */
export const Pagination = React.forwardRef<View, PaginationProps>(function Pagination(props, ref) {
  const theme = useUiTheme();
  const [listOpen, setListOpen] = React.useState(false);
  const p = withDefaults(props, PAGINATION_DEFAULTS) as Resolved;
  const { variant, size, color, firstIcon, lastIcon, previousIcon, nextIcon } = p;
  const look: ItemLook = { variant, size, color };
  const itemLabel = p.getItemAriaLabel ?? defaultItemLabel;

  return (
    <View
      testID={resolveTestId(p, PAGINATION_TEST_ID)}
      // Raised while the list is open: react-native-web gives every View a
      // `z-index`, and the content under the control would paint over the list.
      style={[
        styles.root,
        { gap: theme.spacing(PAGINATION_BLOCK_GAP) },
        listOpen ? { zIndex: theme.zIndex.modal } : null,
        p.style,
      ]}
    >
      {p.showItemsPerPage && p.onItemsPerPageChange ? (
        <ItemsPerPageSelect
          pageSizeLabel={p.pageSizeLabel}
          value={p.itemsPerPage}
          options={p.itemsPerPageOptions}
          size={size}
          disabled={p.disabled}
          testId={childTestId(p, 'items-per-page', PAGINATION_TEST_ID)}
          open={listOpen}
          onOpenChange={setListOpen}
          onChange={p.onItemsPerPageChange}
        />
      ) : null}

      <View ref={ref} role="navigation" aria-label={p['aria-label'] ?? PAGINATION_LABEL} style={styles.nav}>
        <View role="list" style={listStyle(theme, variant)}>
          {itemsFor(p).map((item) => (
            <View key={keyOf(item)} role="listitem" style={itemMargin(theme, size)}>
              <PaginationItem
                item={item}
                look={look}
                icons={{ firstIcon, lastIcon, previousIcon, nextIcon }}
                label={itemLabel(item.type, item.page, item.selected)}
                testId={resolveTestId(p, PAGINATION_TEST_ID) ?? PAGINATION_TEST_ID}
                onPress={p.onChange}
              />
            </View>
          ))}
        </View>
      </View>

      {p.showPageInfo ? (
        <PageInfo size={size} testId={childTestId(p, 'info', PAGINATION_TEST_ID)}>
          {p.pageInfoFormat(p.page, p.count)}
        </PageInfo>
      ) : null}
    </View>
  );
});

Pagination.displayName = 'Pagination';
/** The web root is a flex `Box` around MUI's `<nav>`, a block: it takes its own line. */
(Pagination as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  // Capped, because a view in a row never shrinks here as a web flex item does:
  // without it the items run past the parent instead of wrapping.
  root: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', maxWidth: '100%' },
  nav: { maxWidth: '100%' },
});
