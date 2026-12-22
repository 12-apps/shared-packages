import type { BoxBaseProps, BoxBelow } from './Box.base';

/**
 * A BOX'S CONTAINER OVERRIDES, ONCE FOR BOTH RENDERERS.
 *
 * `below` says what a box changes while a container is narrower than a
 * width. The web writes each entry as a container query (`Box.tsx`), so the
 * browser answers it before it paints; native has no container query, so the
 * container box measures its own width and hands it down (`Box.native.tsx`),
 * and the box writes the same overrides over its own props when the width is
 * under the line (`applyBelow`). Either way it is the space the box is GIVEN,
 * never the window's.
 */

/** `below` as a list, in the order given: a later entry wins where two set the same prop. */
export const belowList = (below: BoxBaseProps['below']): readonly BoxBelow[] => {
  if (below === undefined) return [];
  return Array.isArray(below) ? below : [below as BoxBelow];
};

/** The measured widths of the containers around a native box: the nearest, and each by its name. */
export interface ContainerWidths {
  nearest: number | null;
  named: Readonly<Record<string, number | null>>;
}

export const NO_CONTAINER: ContainerWidths = { nearest: null, named: {} };

/** The widths a box with `container` hands its descendants: its own, as the nearest and under its name. */
export function withContainer(outer: ContainerWidths, name: string, width: number | null): ContainerWidths {
  return { nearest: width, named: { ...outer.named, [name]: width } };
}

/**
 * Whether an entry holds: its container is measured and narrower than the
 * entry's width. A container not measured yet (native's first frame), or none
 * at all, holds nothing — the web's query matches no container either. A
 * `phoneOrTouch` entry always holds here: a native screen is a touch screen.
 */
export function belowApplies(entry: BoxBelow, widths: ContainerWidths): boolean {
  if (entry.phoneOrTouch === true) return true;
  const width = entry.container === undefined ? widths.nearest : widths.named[entry.container];
  return typeof width === 'number' && width < entry.width;
}

/** The box props an entry writes over the box's own. */
export function belowOverrides(entry: BoxBelow): Partial<BoxBaseProps> {
  const props: Partial<BoxBaseProps> = {};
  if (entry.wrap !== undefined) props.wrap = entry.wrap;
  if (entry.direction !== undefined) props.direction = entry.direction;
  if (entry.columns !== undefined) props.columns = entry.columns;
  if (entry.rows !== undefined) props.rows = entry.rows;
  return props;
}

/** Native: the box's props with every entry that holds written over them, and whether one hides the box. */
export function applyBelow<P extends BoxBaseProps>(props: P, widths: ContainerWidths): { props: P; hidden: boolean } {
  let next = props;
  let hidden = false;
  for (const entry of belowList(props.below)) {
    if (!belowApplies(entry, widths)) continue;
    next = { ...next, ...belowOverrides(entry) };
    if (entry.hidden) hidden = true;
  }
  return { props: next, hidden };
}

/**
 * A container's name as a CSS identifier (web): `box-` and the name, each
 * character outside `[A-Za-z0-9-]` (`_` included) written as `_<hex>_`. Any
 * string the prop takes then names one container, the same in the box and in
 * every query (`order list`, `2col` and `none` included, none of them valid
 * bare), and two different names never write the same identifier.
 */
export const containerIdent = (name: string): string =>
  `box-${name.replace(/[^A-Za-z0-9-]/gu, (char) => `_${(char.codePointAt(0) ?? 0).toString(16)}_`)}`;
