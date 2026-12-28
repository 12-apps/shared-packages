import * as React from 'react';

/**
 * WHAT `htmlFor` AND `aria-describedby` DO IN A DOM, FOR A RENDERER WITHOUT ONE.
 *
 * On the web the browser joins a label, a field and a message by id: pressing
 * `<label for="cep">` focuses `#cep` and gives it its name, and
 * `aria-describedby` reads the message out. React Native has no element ids to
 * look up, so the pieces meet in a registry: a field registers its focus under
 * its `id`, a label asks for the field its `htmlFor` names, and a message
 * registers its text under its own `id`.
 *
 * It knows nothing of `form/Form`, so any label or field can join. Outside a
 * provider every hook here does nothing, and so does an id that names nothing.
 */
type TextKind = 'label' | 'message';

interface FieldRegistry {
  addField: (id: string, focus: () => void) => () => void;
  addText: (kind: TextKind, id: string, text: string) => () => void;
  focusField: (id: string) => void;
  textOf: (kind: TextKind, id: string) => string | undefined;
  subscribe: (listener: () => void) => () => void;
}

/** The first entry added under an id answers for it, as `getElementById` does. */
function createFieldRegistry(): FieldRegistry {
  const fields = new Set<{ id: string; focus: () => void }>();
  const texts = new Set<{ kind: TextKind; id: string; text: string }>();
  const listeners = new Set<() => void>();
  const notify = (): void => listeners.forEach((listener) => listener());

  return {
    addField: (id, focus) => {
      const entry = { id, focus };
      fields.add(entry);
      return () => void fields.delete(entry);
    },
    addText: (kind, id, text) => {
      const entry = { kind, id, text };
      texts.add(entry);
      notify();
      return () => {
        texts.delete(entry);
        notify();
      };
    },
    focusField: (id) => [...fields].find((entry) => entry.id === id)?.focus(),
    textOf: (kind, id) => [...texts].find((entry) => entry.kind === kind && entry.id === id)?.text,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

const FieldFocusContext = React.createContext<FieldRegistry | null>(null);

/**
 * Joins the labels, fields and messages under it. A provider inside another
 * shares the outer one's registry, so a label drawn beside the inner provider
 * still reaches a field drawn inside it.
 */
export function FieldFocusProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const outer = React.useContext(FieldFocusContext);
  const [own] = React.useState(createFieldRegistry);
  return <FieldFocusContext.Provider value={outer ?? own}>{children}</FieldFocusContext.Provider>;
}

function useRegisteredText(kind: TextKind, id: string | undefined, text: string): void {
  const registry = React.useContext(FieldFocusContext);
  React.useEffect(() => {
    if (registry === null || !id || text === '') return undefined;
    return registry.addText(kind, id, text);
  }, [registry, kind, id, text]);
}

/** Names the field `htmlFor` points at with `text`, and returns the press that focuses it. */
export function useFieldLabel(htmlFor: string | undefined, text: string): (() => void) | undefined {
  const registry = React.useContext(FieldFocusContext);
  useRegisteredText('label', htmlFor, text);
  return registry === null || !htmlFor ? undefined : () => registry.focusField(htmlFor);
}

/** Lets a field described by `id` read `text`. */
export function useFieldMessage(id: string | undefined, text: string): void {
  useRegisteredText('message', id, text);
}

const subscribeToNothing = (): (() => void) => () => undefined;

/**
 * Registers a field under its `id`, and returns what the labels and messages
 * around it say: `label` from a label whose `htmlFor` is `id`, `hint` from the
 * messages `describedBy` lists. With no `focus` (a disabled field) a label's
 * press does nothing. `focus` must keep its identity between renders.
 */
export function useLabelledBy({
  id,
  describedBy,
  focus,
}: {
  id: string | undefined;
  /** One id or several separated by spaces, as `aria-describedby` takes them. */
  describedBy: string | undefined;
  focus: (() => void) | undefined;
}): { label: string | undefined; hint: string | undefined } {
  const registry = React.useContext(FieldFocusContext);
  React.useEffect(() => {
    if (registry === null || !id || focus === undefined) return undefined;
    return registry.addField(id, focus);
  }, [registry, id, focus]);

  const subscribe = registry?.subscribe ?? subscribeToNothing;
  const readLabel = (): string | undefined => (id ? registry?.textOf('label', id) : undefined);
  const readHint = (): string | undefined => {
    const messages = (describedBy ?? '').split(/\s+/).map((one) => registry?.textOf('message', one));
    return messages.filter(Boolean).join(' ') || undefined;
  };
  return {
    label: React.useSyncExternalStore(subscribe, readLabel, readLabel),
    hint: React.useSyncExternalStore(subscribe, readHint, readHint),
  };
}
