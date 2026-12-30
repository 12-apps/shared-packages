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

interface Span {
  top: number;
  height: number;
}

/** Air left between a revealed field and the edge it was hidden behind, in dp. */
const GAP = 8;

/**
 * How far a scroller has to move for `field` to be inside `box`: 0 when it is
 * already. A field taller than the box shows its top. `room` is what a caller
 * wants kept over that top, in place of the usual air, and `under` what it wants
 * kept below: a field closer to the foot than `under` is moved, in view or not.
 */
export function revealBy(field: Span, box: Span, room?: number, under?: number): number {
  const above = field.top - box.top;
  if (above < 0) return above - (room ?? GAP);
  const below = above + field.height + (under ?? 0) - box.height;
  return below > 0 ? Math.min(below + (under === undefined ? GAP : 0), Math.max(0, above - (room ?? 0))) : 0;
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
function measure(node: Field): Promise<Span> {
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

interface Scroller {
  node: ScrollerNode;
  content: Field;
}

/** The scrollers that are mounted, each with the view it moves. */
const mounted = (nodes: readonly (ScrollerNode | null)[]): Scroller[] =>
  nodes.flatMap((node) => {
    const content = node?.getInnerViewRef();
    return node && content ? [{ node, content }] : [];
  });

/** Where a revealed field stops, for a caller that says. */
export interface RevealPlace {
  /** Kept over the top of `field`, in dp, when that is where it stops. */
  over?: number | undefined;
  /** Kept under its foot, in dp, whether or not that is where it stops. */
  under?: number | undefined;
  /** The top of `field` goes to the scroller's top edge, wherever it is now. */
  toStart?: boolean | undefined;
}

interface Reveal extends RevealPlace {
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
async function moveInto(field: Field, scrollers: readonly Scroller[], { keyboardTop = Infinity, control, over, under, toStart }: Reveal = {}): Promise<void> {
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
    const wanted = toStart ? at.top - box.top - (over ?? 0) : revealBy(at, { top: box.top, height: room }, over, under);
    const offset = box.top - content.top;
    const furthest = Math.max(0, content.height - box.height);
    const to = Math.min(furthest, Math.max(0, offset + wanted));
    if (wanted === 0 || Math.abs(to - offset) < 1) return;
    node.scrollTo({ y: to, animated: false });
    at.top -= to - offset;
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
 * from the innermost scroller out. `place` is where it stops.
 */
export async function revealField(field: Field, nodes: readonly (ScrollerNode | null)[], control?: Field | null, place?: RevealPlace): Promise<void> {
  await nextFrame();
  // react-native-web's `Keyboard` has no `metrics`.
  await moveInto(field, mounted(nodes), { keyboardTop: (Keyboard as Partial<typeof Keyboard>).metrics?.()?.screenY, control, ...place });
}
