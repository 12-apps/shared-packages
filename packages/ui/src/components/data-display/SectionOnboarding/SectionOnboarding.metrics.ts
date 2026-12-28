/**
 * The web `SectionOnboarding`'s numbers, in theme spacing units, as the
 * native renderer reads them (the web sets the same ones in its `sx`).
 */

/** The configured card's padding (`p: 2`). */
export const CONFIGURED_PADDING_UNITS = 2;

/** Room between the configured summary and the revealed form (`mt: 3`). */
export const CONFIGURED_CONTENT_MARGIN_TOP_UNITS = 3;

/** Gap between the summary's icon, words and toggle (`spacing={2}`). */
export const SUMMARY_GAP_UNITS = 2;

/** Gap between the steps and the form while setting up (`spacing={3}`). */
export const IN_PROGRESS_GAP_UNITS = 3;

/** Gap between the step preview and the hero (`spacing={1}`). */
export const HERO_GAP_UNITS = 1;

/** Room under the steps' scroller, for its scroll bar (`pb: 1`). */
export const STEPS_PADDING_BOTTOM_UNITS = 1;

/** MUI's `CheckCircle` at its default `1.5rem`. */
export const SUMMARY_ICON_SIZE = 24;

/** The default test id of the root; every part's id starts with it. */
export const SECTION_ONBOARDING_TEST_ID = 'section-onboarding';

/** The summary is a row from MUI's `sm` breakpoint up, a column below it. */
export const summaryDirection = (windowWidth: number, sm: number): 'row' | 'column' =>
  windowWidth >= sm ? 'row' : 'column';
