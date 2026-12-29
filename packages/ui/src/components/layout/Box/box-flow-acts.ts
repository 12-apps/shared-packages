import { BOX_BASE_KEYS } from './Box.base';

/** The box's own props that do something besides look and layout. */
const ACTING: readonly string[] = ['below', 'inert', 'focusable', 'testID', 'dataTestId'];

/** What a box that draws nothing has no use for: its look, its layout, and `divider`, which `Stack` draws itself. */
const LOOK = new Set<string>([...BOX_BASE_KEYS.filter((key) => !ACTING.includes(key)), 'children', 'divider', 'key']);

const BARE_ELEMENTS: readonly unknown[] = [undefined, 'div', 'span'];

/** The props a box was given that do something with no box drawn. Whatever is not known to be look or layout counts. */
export const actingProps = (props: object): string[] =>
  Object.entries(props).filter(([key, value]) => (key === 'component' ? !BARE_ELEMENTS.includes(value) : value !== undefined && !LOOK.has(key))).map(([key]) => key);

export const acts = (props: object): boolean => actingProps(props).length > 0;
