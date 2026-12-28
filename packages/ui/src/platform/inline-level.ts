import type { ReactNode } from 'react';

/** What a component answers: its own line or a shared one, or that it is laid out as what it `holds` is. */
export type InlineAnswer = boolean | { holds: ReactNode };

/**
 * The static a component carries to say how the web lays it out beside others
 * in a block: `true` for one that shares its line (an inline box, as `Button`
 * is, or one that draws nothing in place, as `Dialog` does), `false` for one
 * that takes a line of its own (`Box`), `{ holds }` for one laid out as its
 * content is. A function answers from the element's props. React Native has no
 * inline layout, so a parent that stands in for a web block
 * (`Form variant="inline"`) reads it. Every component of the native library has
 * one (`Form.inline.native.test.tsx`); one without it is the caller's.
 */
export interface InlineLevel {
  inlineLevel?: boolean | ((props: Readonly<Record<string, unknown>>) => InlineAnswer);
}

type Holder = (props: Readonly<Record<string, unknown>>) => { holds: ReactNode };

/** For a component that draws a box round its children which the web does not. */
export const byWhatItHolds: Holder = ({ children }) => ({ holds: children as ReactNode });

/** For a component that draws its children and nothing else, a provider: they are children of the box round it. */
export const seenThrough: Holder = ({ children }) => ({ holds: children as ReactNode });
