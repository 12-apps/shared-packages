/**
 * WHAT BOTH RENDERERS OF `FilterTrigger` SHARE.
 *
 * No MUI and no react-native here: both builds read this file.
 */
import { EN_US_CONTENT_TOOLBAR_LABELS } from '../../../copy/en-US.content-toolbar';

/** The toggle's accessible name for its state: the caller's, else the English one. */
export const filterToggleName = (open: boolean, openLabel?: string, closeLabel?: string): string =>
  open
    ? (closeLabel ?? EN_US_CONTENT_TOOLBAR_LABELS.closeFilters)
    : (openLabel ?? EN_US_CONTENT_TOOLBAR_LABELS.openFilters);
