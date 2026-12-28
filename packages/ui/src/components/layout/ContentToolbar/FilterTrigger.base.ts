/**
 * WHAT BOTH RENDERERS OF `FilterTrigger` SHARE.
 *
 * No MUI and no react-native here: both builds read this file.
 */
import { EN_US_UI_LABELS } from '../../../en-US.labels';

/** The toggle's accessible name for its state: the caller's, else the English one. */
export const filterToggleName = (open: boolean, openLabel?: string, closeLabel?: string): string =>
  open
    ? (closeLabel ?? EN_US_UI_LABELS.contentToolbar.closeFilters)
    : (openLabel ?? EN_US_UI_LABELS.contentToolbar.openFilters);
