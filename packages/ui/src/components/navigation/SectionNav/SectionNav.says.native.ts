import type { SectionNavAction, SectionNavNames, SectionNavPopup } from './SectionNav.base';
import { webData } from '../../../platform/web-data';

/** What a control that opens something reports. A device reads the state; a browser build, what it opens too. */
export function slotOpens({ popup, open }: SectionNavPopup) {
  return { 'aria-haspopup': popup, 'aria-expanded': open };
}

/** The analytics name, as a `data-track` for `webData`. A device draws none. */
export function slotTrack({ trackingName }: SectionNavNames): Record<string, string> {
  return trackingName === undefined ? {} : { track: trackingName };
}

/** What an act says of itself: its name to a reader and to analytics, and what it opens. */
export function actionSays(action: SectionNavAction) {
  return {
    'aria-label': action.accessibleName ?? action.label,
    ...(action.opens ? slotOpens(action.opens) : {}),
    ...webData(slotTrack(action)),
  };
}
