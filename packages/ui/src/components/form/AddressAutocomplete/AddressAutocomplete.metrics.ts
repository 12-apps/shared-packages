/** The numbers both `AddressAutocomplete` renderers read. */

/** How long the typing rests before a search. */
export const ADDRESS_DEBOUNCE_MS = 300;

/** How the device is asked where it is. */
export const ADDRESS_POSITION_OPTIONS = {
  enableHighAccuracy: true,
  timeout: 10_000,
  maximumAge: 600_000, // 10 minutes
};

/** A suggestion's two lines, in px. */
export const ADDRESS_OPTION_TEXT = { primary: 14.4, primaryWeight: 500, secondary: 12.8 } as const;

/** A suggestion's spaces, in theme units. */
export const ADDRESS_OPTION_UNITS = { padding: 1.5, gap: 1.5, overIcon: 0.5, underPrimary: 0.25 } as const;
