import type { BoxBaseProps } from './Box.base';
import type { BoxBelow, BoxContainerLine } from './box-below-entry';
import { isLengthExpression } from './box-expression';
import { pxAsDp } from './box-px';

/**
 * A BOX'S CONTAINER OVERRIDES, ONCE FOR BOTH RENDERERS.
 *
 * `below` says what a box changes while a container is narrower than a
 * width, or, with `from`, at least that wide. The web writes each entry as a container query (`Box.tsx`), so the
 * browser answers it before it paints; native has no container query, so the
 * container box measures its own width and hands it down (`Box.native.tsx`),
 * and the box writes the same overrides over its own props when the width is
 * on the entry's side of the line (`applyBelow`). Either way it is the space the box is GIVEN,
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

/** The container widths an entry holds between: `from` in, `width` out, either one open. */
export interface ContainerRange {
  from?: BoxContainerLine;
  width?: BoxContainerLine;
  container?: string;
  phoneOrTouch?: boolean;
}

const widthOf = ({ container }: ContainerRange, widths: ContainerWidths): number | null | undefined =>
  container === undefined ? widths.nearest : widths.named[container];

/**
 * Whether an entry holds: its container is measured, at least `from` wide and
 * narrower than `width`. A container not measured yet (native's first frame), or none
 * at all, holds nothing: the web's query matches no container either. A
 * `phoneOrTouch` entry always holds here: a native screen is a touch screen.
 */
export function belowApplies(entry: ContainerRange | BoxBelow, widths: ContainerWidths): boolean {
  if (entry.phoneOrTouch === true) return true;
  const width = widthOf(entry, widths);
  if (typeof width !== 'number') return false;
  return (entry.from === undefined || width >= pxAsDp(entry.from)) && (entry.width === undefined || width < pxAsDp(entry.width));
}

/** Whether there is no such container around the box: the web's query then answers neither yes nor no, and `show` hides nothing. */
const noContainer = ({ container }: ContainerRange, { named }: ContainerWidths): boolean =>
  container === undefined ? Object.keys(named).length === 0 : !(container in named);

/** `below`'s `show`: whether the box has such entries and none of them holds, nor names a container that is not there. */
function shownNowhere(entries: readonly BoxBelow[], widths: ContainerWidths): boolean {
  const shows = entries.filter((entry) => entry.show === true);
  return shows.length > 0 && !shows.some((entry) => belowApplies(entry, widths) || noContainer(entry, widths));
}

const OVERRIDES = ['wrap', 'direction', 'columns', 'rows', 'pr'] as const;

/** The box props an entry writes over the box's own. */
export const belowOverrides = (entry: BoxBelow): Partial<BoxBaseProps> =>
  Object.fromEntries(OVERRIDES.filter((key) => entry[key] !== undefined).map((key) => [key, entry[key]]));

/** Native draws no CSS expression: without its `pr`, the side reads what is under it (the box's own `pr`, `px` or `p`). */
function withoutExpression<P extends Partial<BoxBaseProps>>(props: P): P {
  if (!isLengthExpression(props.pr)) return props;
  const { pr: _pr, ...rest } = props;
  return rest as P;
}

/** Native: whether an entry that holds writes the box's `pr`, which then wins over `bleed`'s padding, as on web. */
export const belowWritesPr = (props: BoxBaseProps, widths: ContainerWidths): boolean =>
  belowList(props.below).some((entry) => belowApplies(entry, widths) && withoutExpression(belowOverrides(entry)).pr !== undefined);

/** Native: the box's props with every entry that holds written over them, and whether one, or its own `hidden`, hides the box. */
export function applyBelow<P extends BoxBaseProps>(props: P, widths: ContainerWidths): { props: P; hidden: boolean } {
  const { hidden: own = false, ...shown } = props;
  let next = withoutExpression(shown as P);
  const entries = belowList(props.below);
  let hidden = own || shownNowhere(entries, widths);
  for (const entry of entries) {
    if (!belowApplies(entry, widths)) continue;
    next = { ...next, ...withoutExpression(belowOverrides(entry)) };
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
