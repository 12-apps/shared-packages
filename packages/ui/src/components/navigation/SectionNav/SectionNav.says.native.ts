import type { SectionNavNames, SectionNavPopup } from './SectionNav.base';

/** What a control that opens something reports. A device reads the state; a browser build, what it opens too. */
export function slotOpens({ popup, open }: SectionNavPopup) {
  return { 'aria-haspopup': popup, 'aria-expanded': open };
}

/** The analytics name, as a `data-track` for `webData`. A device draws none. */
export function slotTrack({ trackingName }: SectionNavNames): Record<string, string> {
  return trackingName === undefined ? {} : { track: trackingName };
}
