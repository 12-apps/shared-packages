import { TextInput, type NativeMethods } from 'react-native';

type Field = Pick<NativeMethods, 'measureInWindow'>;

/** One scroller around the field, kept up to date by whoever draws it. */
export interface FieldScroller {
  node: (Pick<NativeMethods, 'measureInWindow'> & { scrollTo: (to: { y: number; animated: boolean }) => void }) | null;
  /** The text field last focused inside it. */
  field: Field | null;
  /** Where it is scrolled to. */
  offset: number;
  /** The height of everything inside it. */
  length: number;
}

interface Span {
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
function focusedField(): Field | null {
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

function measure(node: Field): Promise<Span> {
  return new Promise((resolve) => {
    node.measureInWindow((_x, top, _width, height) => resolve({ top, height }));
  });
}

/**
 * Brings the focused text field into view after the keyboard took part of its
 * room. `scrollers` go from the innermost out; those around another field stay
 * where they are. With no field focused, or with it in view already, nothing
 * moves, so a place scrolled to by hand is kept.
 */
export async function revealFocusedField(scrollers: readonly FieldScroller[]): Promise<void> {
  const focused = focusedField();
  const chain = scrollers.filter((scroller) => scroller.node !== null && scroller.field === focused);
  if (!focused || chain.length === 0) return;
  const [field, ...boxes] = await Promise.all([focused, ...chain.map(({ node }) => node!)].map(measure));
  if (!field) return;
  chain.forEach((scroller, index) => {
    const box = boxes[index]!;
    const furthest = Math.max(0, scroller.length - box.height);
    const to = Math.min(furthest, Math.max(0, scroller.offset + revealBy(field, box)));
    const by = to - scroller.offset;
    if (Math.abs(by) < 1 || revealBy(field, box) === 0) return;
    scroller.node?.scrollTo({ y: to, animated: false });
    // Told now: the scroll event comes later than the next frame of a moving keyboard.
    scroller.offset = to;
    field.top -= by;
  });
}
