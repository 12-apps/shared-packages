export type { ListBaseProps, ListCellBaseProps, ListColumns, ListItemBaseProps, ListTrack } from './List.base';
import type { ListBaseProps, ListCellBaseProps, ListItemBaseProps } from './List.base';

/** The web `List`: a `<ul>`. */
export type ListProps = ListBaseProps;

/** The web `List.Item`: an `<li>`. */
export type ListItemProps = ListItemBaseProps;

/** The web `List.Cell`: one cell of a row, in the list's columns. */
export type ListCellProps = ListCellBaseProps;
