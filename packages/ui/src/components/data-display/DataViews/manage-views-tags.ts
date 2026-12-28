/**
 * The tags a "Gerenciar visões" row shows after a view's name, shared by the
 * web and native dialogs (FUT-7936).
 */
import type { DataViewsCopy } from "./data-views-copy";
import type { SavedViewSummary } from "./data-views-types";

/**
 * Default, pinned, shared, someone else's: in that order. The pinned and
 * shared words are the view nav's (`copy.nav`), so a non-pt copy shows its own.
 */
export function viewTags(view: SavedViewSummary, copy: Pick<DataViewsCopy, "manageViews" | "nav">): string[] {
  const list: string[] = [];
  if (view.isDefault) list.push(copy.manageViews.defaultTag);
  if (view.pinned) list.push(copy.nav.pinnedTag);
  if (view.shared) list.push(copy.nav.sharedTag);
  if (!view.isOwner) list.push(copy.manageViews.otherUserTag);
  return list;
}
