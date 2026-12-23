export type { ListBaseProps, ListCellBaseProps, ListColumns, ListItemBaseProps, ListTrack } from './List.base';
import type { ListBaseProps, ListCellBaseProps, ListItemBaseProps } from './List.base';

/** The native `List`: a `View` with `role="list"`. */
export type ListProps = ListBaseProps;

/** The native `List.Item`: a `View` with `role="listitem"`. */
export type ListItemProps = ListItemBaseProps;

/** The native `List.Cell`: one cell of a row, in the list's columns. */
export type ListCellProps = ListCellBaseProps;
