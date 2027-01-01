import { useEffect, useRef } from "react";

/**
 * A browser's half (a device's is `held-enter.native.ts`): the Enter that
 * answers a question, still held, presses nothing after it (FUT-9322). The
 * answer closes the form, the focus goes back to the button that opened it, and
 * the key's repeats would press that button and open the form again. Space needs
 * none of this: it presses on its release.
 *
 * Returns what to call as the question is answered. While `asking`, it notes
 * whether an Enter is down, so an answer by mouse waits for no key.
 */
export function useHeldEnter(asking: boolean): () => void {
  const down = useRef(false);
  const end = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!asking) return;
    down.current = false;
    return hearEnter((event) => {
      down.current = event.type === "keydown";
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
