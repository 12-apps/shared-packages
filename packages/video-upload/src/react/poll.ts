/**
 * When the status is asked again. The conversion takes seconds to a minute or two, so the
 * first questions are quick and the later ones spread out: 1 s, 1.5 s, 2.3 s … up to 10 s.
 */
const POLL_FIRST_MS = 1000;
const POLL_FACTOR = 1.5;
export const POLL_MAX_MS = 10_000;

/** After this long with no answer that settles it, polling stops and the person is told. */
export const POLL_GIVE_UP_MS = 15 * 60 * 1000;

/** This many answers in a row that are neither a state nor a plain refusal count as the server being down. */
export const POLL_MAX_BAD_ANSWERS = 6;

/** The wait before the status is asked for the `attempt`th time (0 is the first wait). */
export function pollDelay(attempt: number): number {
  return Math.min(POLL_MAX_MS, Math.round(POLL_FIRST_MS * POLL_FACTOR ** attempt));
}

/** This many requests in a row with no answer at all (the connection) are worth a sentence; fewer are silent. */
export const POLL_MAX_LOST = 6;
