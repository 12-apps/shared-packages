/**
 * The values the save-view form collects (the current view state is captured by
 * the parent). Its own file so the saved-views controller, which the native
 * build shares, reads it without the MUI modal (SaveViewModal re-exports it).
 */
export interface SaveViewPayload {
  name: string;
  description: string;
  shared: boolean;
  pinned: boolean;
  isDefault: boolean;
}
