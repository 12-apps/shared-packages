import * as React from 'react';
import type { TextInput } from 'react-native';

import { useTableFilterContext } from './TableFilterContext';

/**
 * How many times the panel's "clear all" was pressed. A browser blurs the field
 * before that press, which commits its draft for the clear to undo; a finger
 * leaves the field focused, and a value that stays `''` never tells it. So the
 * fields read the press itself.
 */
export const ClearCountContext = React.createContext(0);

/**
 * The text of a field, ahead of the value it stands for. A value changed from
 * outside replaces it, unless `standsFor` says it already means that value, and
 * "clear all" always does.
 */
export function useDraft<TValue>(
  value: TValue,
  textOf: (value: TValue) => string,
  standsFor: (draft: string, value: TValue) => boolean = () => false,
): [string, (draft: string) => void] {
  const clears = React.useContext(ClearCountContext);
  const [draft, setDraft] = React.useState(() => textOf(value));
  const [seen, setSeen] = React.useState({ value, clears });
  if (!Object.is(seen.value, value) || seen.clears !== clears) {
    setSeen({ value, clears });
    if (seen.clears !== clears || !standsFor(draft, value)) setDraft(textOf(value));
  }
  return [draft, setDraft];
}

/** A field of a panel that closes gives the keyboard back, which commits its draft as leaving it does. */
export function useBlurOnClose(): React.RefObject<TextInput | null> {
  const { open } = useTableFilterContext();
  const field = React.useRef<TextInput>(null);
  React.useEffect(() => {
    if (!open) field.current?.blur();
  }, [open]);
  return field;
}
