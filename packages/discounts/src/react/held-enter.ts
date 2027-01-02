import { useEffect, useRef } from "react";

/**
 * A browser's half (a device's is `held-enter.native.ts`): the Enter that
 * answers a question, still held, presses nothing after it (FUT-9322). The
 * focus moves as the question closes, and the key's repeats would go on there:
 * after a discard, on the button that opened the form, opening it again; after
 * "stay", in the form's own field, saving it. Space needs none of this: it
 * presses on its release.
 *
 * Returns what to call as the question is answered. While `asking`, it notes
 * whether an Enter was pressed and is down, so an answer by mouse waits for no
 * key. The repeats of the Enter that asked are not a press: kept back, they
 * would leave the form with its question gone unanswered.
 */
export function useHeldEnter(asking: boolean): () => void {
  const down = useRef(false);
  const end = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!asking) return;
    down.current = false;
    return hearEnter((event) => {
      if (!event.repeat) down.current = event.type === "keydown";
    });
  }, [asking]);

  useEffect(() => () => end.current?.(), []);

  return () => {
    if (down.current) end.current = ignoreRepeats();
  };
}

/** Every Enter of the page, ahead of whatever it is on. */
function hearEnter(listener: (event: KeyboardEvent) => void): () => void {
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === "Enter") listener(event);
  };
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);
  return () => {
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("keyup", onKey, true);
  };
}

/** Until the key comes up. Its release can be lost, so a fresh press or the window losing the focus ends it too. */
function ignoreRepeats(): () => void {
  const unhear = hearEnter((event) => {
    if (!event.repeat) return end();
    event.preventDefault();
    event.stopPropagation();
  });
  const end = (): void => {
    unhear();
    window.removeEventListener("blur", end);
  };
  window.addEventListener("blur", end);
  return end;
}
