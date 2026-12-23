/**
 * The tags a "Gerenciar visões" row shows after a view's name, shared by the
 * web and native dialogs (FUT-7936).
 */
import type { ManageViewsCopy } from "./data-views-copy";
import type { SavedViewSummary } from "./data-views-types";

/**
 * Default, pinned, shared, someone else's: in that order. The pinned and
 * shared words are not in `ManageViewsCopy` yet, so they stay the literals the
 * web dialog always showed.
 */
export function viewTags(view: SavedViewSummary, copy: ManageViewsCopy): string[] {
  const list: string[] = [];
  if (view.isDefault) list.push(copy.defaultTag);
  if (view.pinned) list.push("Fixada");
  if (view.shared) list.push("Compartilhada");
  if (!view.isOwner) list.push(copy.otherUserTag);
  return list;
}
