import * as React from 'react';
import { Keyboard, type View } from 'react-native';

import { measurable } from '../../../platform/control-handle.native';
import { useFormScope, type FormScope } from '../../../platform/form-scope.native';
import { useRevealField } from '../../../platform/scroll-scope.native';
import type { Focusable } from '../../utility/TopLayer/TopLayer.base';

/**
 * WHERE THE FIELDS OF A FORM STAND, FOR A RENDERER WITH NO DOM TO READ.
 *
 * The web finds the first invalid field by asking the document, and the browser
 * finds the submit button Enter presses. Here each field tells the form of
 * itself, and the form measures them when it needs their order: React mounts a
 * field that appears later at the end, wherever it is drawn.
 */
interface FormFieldEntry {
  name: string;
  /** It is typed in, so the keyboard stays up while it has the focus. */
  typed: boolean;
  /** It takes no focus now. */
  off: boolean;
  /** Its label, its control and its message. */
  node: View | null;
  focus: () => void;
  reveal: () => void;
}

type FieldRef = React.RefObject<FormFieldEntry | null>;

interface PlacedField {
  field: FormFieldEntry;
  ref: FieldRef;
  top: number;
  left: number;
  height: number;
}

/** A view that is gone, or not displayed, answers zeros. */
function place(ref: FieldRef): Promise<PlacedField | null> {
  return new Promise((resolve) => {
    const field = ref.current;
    if (!field?.node) {
      resolve(null);
      return;
    }
    field.node.measureInWindow((left, top, _width, height) => resolve(height > 0 ? { field, ref, top, left, height } : null));
  });
}

/** Row by row from the top, and from the left in a row. A field whose top is above the middle of a row's first one is in that row. */
function inReadingOrder(placed: readonly PlacedField[]): PlacedField[] {
  const rows: PlacedField[][] = [];
  for (const one of [...placed].sort((a, b) => a.top - b.top)) {
    const row = rows.at(-1);
    const first = row?.[0];
    if (row && first && one.top < first.top + first.height / 2) row.push(one);
    else rows.push([one]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.left - b.left));
}

/** The fields that are drawn and can take the focus, in the order a person meets them. */
async function fieldsInOrder(refs: Iterable<FieldRef>): Promise<PlacedField[]> {
  const placed = await Promise.all([...refs].map(place));
  return inReadingOrder(placed.filter((one) => one !== null)).filter(({ field }) => !field.off);
}

function goTo({ field }: PlacedField): void {
  // A list or a toggle takes no letters: a keyboard left up would only cover it.
  if (!field.typed) Keyboard.dismiss();
  field.focus();
  field.reveal();
}

export interface FormFields {
  add: (ref: FieldRef) => () => void;
  /** Something may have changed place: looks again for the last field. */
  look: () => void;
  /** The keyboard's own key was pressed in `ref`: on to the next field, or, in the last one, the submit. */
  leave: (ref: FieldRef) => Promise<void>;
  /** Focuses and shows the first field `wanted` answers to. */
  goToFirst: (wanted: (name: string) => boolean) => Promise<void>;
  isLast: (ref: FieldRef) => boolean;
  subscribe: (listener: () => void) => () => void;
}

/** `submit` must keep its identity: it is read once. */
export function createFormFields(submit: () => void): { fields: FormFields; scope: FormScope } {
  const refs = new Set<FieldRef>();
  const listeners = new Set<() => void>();
  const submitters = new Set<{ off: boolean }>();
  let last: FieldRef | null = null;
  let frame: number | null = null;

  const findLast = async (): Promise<void> => {
    frame = null;
    const found = (await fieldsInOrder(refs)).at(-1)?.ref ?? null;
    if (found === last) return;
    last = found;
    listeners.forEach((listener) => listener());
  };
  const look = (): void => {
    frame ??= requestAnimationFrame(() => void findLast());
  };

  // As a browser does for Enter: a form with a submit button is sent only through one that is on.
  const submitByKey = (): void => {
    if (submitters.size === 0 || [...submitters].some(({ off }) => !off)) submit();
  };

  return {
    fields: {
      look,
      add: (ref) => {
        refs.add(ref);
        look();
        return () => {
          refs.delete(ref);
          look();
        };
      },
      leave: async (ref) => {
        const placed = await fieldsInOrder(refs);
        const at = placed.findIndex((one) => one.ref === ref);
        if (at === -1) return;
        const next = placed[at + 1];
        if (next) goTo(next);
        else submitByKey();
      },
      goToFirst: async (wanted) => {
        const first = (await fieldsInOrder(refs)).find(({ field }) => wanted(field.name));
        if (first) goTo(first);
      },
      isLast: (ref) => ref === last,
      subscribe: (listener) => {
        listeners.add(listener);
        return () => void listeners.delete(listener);
      },
    },
    scope: {
      submit,
      addSubmitter: (off) => {
        const button = { off };
        submitters.add(button);
        return () => void submitters.delete(button);
      },
    },
  };
}

const FormFieldsContext = React.createContext<FormFields | null>(null);

export const FormFieldsProvider = FormFieldsContext.Provider;

const subscribeToNothing = (): (() => void) => () => undefined;

export interface BoundFormField<T extends Focusable> {
  /** For the control's `inputRef`. */
  control: React.RefObject<T | null>;
  /** For the view round the label, the control and the message. */
  shell: { ref: React.RefObject<View | null>; look: () => void };
  /** What a text field's own key says and does; empty outside a form. */
  keys: { enterKeyHint?: 'next' | 'done'; onSubmitEditing?: () => void };
}

/** Tells the form of a field. One drawn over the page, outside the form as the browser sees it, is none of its fields. */
export function useFormField<T extends Focusable>({ name, off, typed = false }: { name: string; off: boolean; typed?: boolean }): BoundFormField<T> {
  const around = React.useContext(FormFieldsContext);
  const form = useFormScope() === null ? null : around;
  const reveal = useRevealField();
  const node = React.useRef<View>(null);
  const control = React.useRef<T>(null);
  const entry = React.useRef<FormFieldEntry>(null);

  React.useImperativeHandle(entry, () => ({
    name,
    typed,
    off,
    node: node.current,
    focus: () => control.current?.focus(),
    reveal: () => {
      if (node.current) reveal(node.current, measurable(control.current));
    },
  }));
  React.useEffect(() => form?.add(entry), [form]);
  React.useEffect(() => form?.look(), [form, off]);

  const readLast = (): boolean => form?.isLast(entry) ?? false;
  const last = React.useSyncExternalStore(form?.subscribe ?? subscribeToNothing, readLast, readLast);
  return {
    control,
    shell: { ref: node, look: () => form?.look() },
    keys: form && typed ? { enterKeyHint: last ? 'done' : 'next', onSubmitEditing: () => void form.leave(entry) } : {},
  };
}
