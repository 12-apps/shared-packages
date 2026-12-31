import { useState } from 'react';

/** What a screen moves the focus to: the web's element, or a device's view. */
export interface Focusable {
  focus: (options?: { preventScroll?: boolean }) => void;
}

/** A place on the screen the focus goes to from code. */
export interface FocusPlace {
  /** The `ref` of what takes the focus. */
  attach: (node: Focusable | null) => void;
  /** What is there now; null while it is not drawn. */
  node: () => Focusable | null;
}

function newPlace(): FocusPlace {
  let shown: Focusable | null = null;
  return {
    attach: (node) => {
      shown = node;
    },
    node: () => shown,
  };
}

/** One place, the same for as long as the component is mounted. */
export function useFocusPlace(): FocusPlace {
  const [place] = useState(newPlace);
  return place;
}
