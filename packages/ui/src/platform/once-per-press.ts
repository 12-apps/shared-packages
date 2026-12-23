/**
 * The trigger answers one press with `onClick`, `onPress` or both (the house
 * `Button` calls both, in one turn): whichever handlers it reads are given the
 * same `toggle`, which runs once per turn, so no press opens and closes at once.
 */
export function oncePerPress(toggle: () => void): () => void {
  let pressing = false;
  return () => {
    if (pressing) return;
    pressing = true;
    queueMicrotask(() => {
      pressing = false;
    });
    toggle();
  };
}
