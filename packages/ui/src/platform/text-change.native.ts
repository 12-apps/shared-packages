import type { TextInputChangeEvent } from 'react-native';

/**
 * The change event a native text field hands its caller: React Native's own,
 * with the web's `target.value` beside it.
 *
 * A shared screen writes `onChange={(event) => set(event.target.value)}`. On a
 * device React Native puts the text in `nativeEvent.text`, and its `target` is
 * the host view, so that line would set `undefined`. react-native-web hides it,
 * because there `target` is a real `<input>`.
 *
 * `target` is typed as what every renderer can answer, its `value`: the host
 * view it replaces is reached through the field's `ref`.
 */
export type TextChangeEvent = Omit<TextInputChangeEvent, 'target'> & { target: { value: string } };

/**
 * A `TextInput`'s change event as a {@link TextChangeEvent}.
 *
 * The event is EXTENDED, never spread: `preventDefault` and the rest of its
 * methods live on its prototype, and a spread would drop them. The event React
 * Native dispatched is left as it was.
 */
export function toTextChangeEvent(event: TextInputChangeEvent): TextChangeEvent {
  return Object.create(event, {
    target: { value: { value: event.nativeEvent.text }, enumerable: true },
    // On the original: React asks IT, not this copy, whether propagation stopped
    // and whether to keep the event. An event nobody persisted goes back to React
    // Native's pool after the dispatch, with its `nativeEvent` emptied. The
    // `is...` answers are inherited, so they read the original's state.
    preventDefault: { value: () => event.preventDefault() },
    stopPropagation: { value: () => event.stopPropagation() },
    persist: { value: () => event.persist() },
  }) as TextChangeEvent;
}

/** `onChange` for a React Native `TextInput`, from a handler that reads either spelling. */
export function textChangeHandler(
  onChange: ((event: TextChangeEvent) => void) | undefined,
): ((event: TextInputChangeEvent) => void) | undefined {
  return onChange === undefined ? undefined : (event) => onChange(toTextChangeEvent(event));
}
