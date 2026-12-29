import { Keyboard, TextInput, type NativeMethods } from 'react-native';

export type Field = Pick<NativeMethods, 'measureInWindow'>;

/** What a `ScrollView`'s ref is and React Native's types leave out: its host view, with more methods. */
export type ScrollerNode = Pick<NativeMethods, 'measureInWindow' | 'measureLayout'> & {
  scrollTo: (to: { y: number; animated: boolean }) => void;
  /** The view that holds the content, and moves as it scrolls. */
  getInnerViewRef: () => Field | null;
};

/** One scroller around the field. */
export interface FieldScroller {
  node: ScrollerNode | null;
  /** The text field last focused inside it. */
  field: Field | null;
  /** The scrollers inside it that hold `field` too, from the innermost out. */
  inside?: readonly FieldScroller[];
}

export interface Span {
  top: number;
  height: number;
}

/** Air left between a revealed field and the edge it was hidden behind, in dp. */
const GAP = 8;

/**
 * How far a scroller has to move for `field` to be inside `box`: 0 when it is
 * already. A field taller than the box shows its top.
 */
export function revealBy(field: Span, box: Span): number {
  const above = field.top - box.top;
  if (above < 0) return above - GAP;
  const below = above + field.height - box.height;
  return below > 0 ? Math.min(below + GAP, above) : 0;
}

/** react-native-web keeps the older of the two names. */
export function focusedField(): Field | null {
  const state: { currentlyFocusedInput?: () => unknown; currentlyFocusedField?: () => unknown } = TextInput.State;
  const field = state.currentlyFocusedInput ? state.currentlyFocusedInput() : state.currentlyFocusedField?.();
  return (field as Field | null | undefined) ?? null;
}

const claimed = new WeakSet<object>();

/**
 * Ends a focus event at the layer the field is in: React carries it on, out of
 * the `Modal`, into whatever renders that, where the field is not. Every
 * native overlay with a `Modal` of its own puts it on the view inside.
 */
export function claimFocus({ nativeEvent }: { nativeEvent: object }): void {
  claimed.add(nativeEvent);
}

/** The text field a focus event is for, or `null` when a layer inside has it. */
export function fieldOf({ nativeEvent }: { nativeEvent: object }): Field | null {
  return claimed.has(nativeEvent) ? null : focusedField();
}

/** The scrollers each focus event has come through so far, from the innermost out. */
const cameThrough = new WeakMap<object, FieldScroller[]>();

/**
 * Notes the field a focus event inside the scroller is for, and the scrollers
 * between the two: any of them can lose its room together with this one.
 *
 * As a button inside takes the focus, a device can still name a text field that
 * had it before, which can be one behind the layer. Only the field the event is
 * on is known to be inside, or the one an earlier event was on.
 */
export function noteField(scroller: FieldScroller, event: { nativeEvent: object; target?: unknown }): void {
  const field = fieldOf(event);
  const path = cameThrough.get(event.nativeEvent) ?? [];
  cameThrough.set(event.nativeEvent, [...path, scroller]);
  const onField = event.target === undefined || event.target === field;
  if (field && !onField && field === scroller.field) return;
  scroller.field = onField ? field : null;
  scroller.inside = scroller.field ? path : [];
}

/** A node that is gone, or not displayed, answers zeros: `measureInWindow` has no failure to report. */
export function measure(node: Field): Promise<Span> {
  return new Promise((resolve) => {
    node.measureInWindow((_x, top, _width, height) => resolve({ top, height }));
  });
}

/**
 * Android runs a view's commands before the layout of the same frame is
 * mounted, so a scroll sent from a layout event is cut to the old range. The
 * frame after has it mounted.
 */
export const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

export interface Scroller {
  node: ScrollerNode;
  content: Field;
}

/** The scrollers that are mounted, each with the view it moves. */
export const mounted = (nodes: readonly (ScrollerNode | null)[]): Scroller[] =>
  nodes.flatMap((node) => {
    const content = node?.getInnerViewRef();
    return node && content ? [{ node, content }] : [];
  });

/**
 * Sends a scroller `by` dp on from where it stands, no further than its content
 * goes, and answers how far that is: 0 when it stays.
 */
export function scrollOn(node: ScrollerNode, { box, content }: { box: Span; content: Span }, by: number, animated: boolean): number {
  const offset = box.top - content.top;
  const furthest = Math.max(0, content.height - box.height);
  const to = Math.min(furthest, Math.max(0, offset + by));
  if (by === 0 || Math.abs(to - offset) < 1) return 0;
  node.scrollTo({ y: to, animated });
  return to - offset;
}

/** The top of a keyboard that is up. react-native-web's `Keyboard` has no `metrics`. */
export const keyboardTopNow = (): number | undefined => (Keyboard as Partial<typeof Keyboard>).metrics?.()?.screenY;

interface Reveal {
  keyboardTop?: number | undefined;
  control?: Field | null | undefined;
}

/**
 * Moves each scroller, from the innermost out, by what `field` needs to be in
 * view. Everything is measured together, where a scroller stands included. A
 * scroll reaches the measurements late on a device, so a second call may still
 * see the first one's start: it then sends the scroller to the same place again.
 *
 * What lies under `keyboardTop` counts as out of view. Where the least room is
 * less than `field` takes, it is `control`, a part of it, that has to be in
 * view, once it can be measured.
 */
async function moveInto(field: Field, scrollers: readonly Scroller[], { keyboardTop = Infinity, control }: Reveal = {}): Promise<void> {
  if (scrollers.length === 0) return;
  const [whole, part, ...spans] = (await Promise.all(
    [field, control ?? field, ...scrollers.flatMap(({ node, content }) => [node, content])].map(measure),
  )) as [Span, Span, ...Span[]];
  if ([whole, ...spans].some(({ height }) => height === 0)) return;
  const moves = scrollers.map(({ node }, index) => {
    const [box, content] = spans.slice(2 * index) as [Span, Span];
    return { node, box, content, room: Math.min(box.height, Math.max(0, keyboardTop - box.top)) };
  });
  const fits = whole.height <= Math.min(...moves.map(({ room }) => room));
  const at = fits || part.height === 0 ? whole : part;
  moves.forEach(({ node, box, content, room }) => {
    const wanted = revealBy(at, { top: box.top, height: room });
    at.top -= scrollOn(node, { box, content }, wanted, false);
  });
}

/**
 * Brings the focused text field into view after the keyboard took part of its
 * room. `scrollers` go from the innermost out; those around another field stay
 * where they are. With no field focused, or with it in view already, nothing
 * moves, so a place scrolled to by hand is kept.
 */
export async function revealFocusedField(scrollers: readonly FieldScroller[]): Promise<void> {
  await nextFrame();
  const field = focusedField();
  if (field) await moveInto(field, mounted(scrollers.map(({ node, field: inside }) => (inside === field ? node : null))));
}

/**
 * The same for a view that is no text field, such as the button a dialog opens
 * on: a device never scrolls to what takes the focus. A text field inside the
 * scroller that has the focus by then keeps its place.
 */
export async function revealView(view: Field, scroller: FieldScroller): Promise<void> {
  await nextFrame();
  const field = focusedField();
  if (!field || field !== scroller.field) await moveInto(view, mounted([scroller.node]));
}

/**
 * Brings `field` into view, clear of a keyboard that is up, or `control`, the
 * part of it that is used, where there is no room for all of it. `nodes` go
 * from the innermost scroller out.
 */
export async function revealField(field: Field, nodes: readonly (ScrollerNode | null)[], control?: Field | null): Promise<void> {
  await nextFrame();
  await moveInto(field, mounted(nodes), { keyboardTop: keyboardTopNow(), control });
}
