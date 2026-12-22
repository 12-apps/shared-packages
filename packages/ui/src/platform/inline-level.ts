/**
 * The static a component carries to say how the web lays it out beside others
 * in a block: `true` for one that shares its line (an inline box, as `Button`
 * is), `false` for one that takes a line of its own (`Box`). A function answers
 * from the element's props. React Native has no inline layout, so a parent that
 * stands in for a web block (`Form variant="inline"`) reads it. A component
 * without it is laid out by what the parent can see.
 */
export interface InlineLevel {
  inlineLevel?: boolean | ((props: Readonly<Record<string, unknown>>) => boolean);
}
