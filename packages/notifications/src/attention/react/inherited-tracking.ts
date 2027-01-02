/**
 * The letter spacing words take from the page around them, in em of their own
 * size: the page spaces its 16px text by 0.00938em, and what is set smaller
 * inside it keeps that length, not that share. `Text` states its own, so it is
 * handed this one.
 */
export const inheritedTracking = (size: number): number => (0.00938 * 16) / size;
