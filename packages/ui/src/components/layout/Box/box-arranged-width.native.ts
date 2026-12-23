/** A scroller's widths for the paddings the arithmetic cannot count: its arranging View's, and a container's query width. */
import * as React from 'react';
import type { LayoutChangeEvent } from 'react-native';

/** `echo`: the width the last narrowing left, while that narrowing is still being laid out. */
type Seen = { kept: number | null; echo: number | null };

const NOTHING: Seen = { kept: null, echo: null };

/** A narrower width is always taken; a wider one, unless it only answers the narrowing just made. */
function taken(seen: Seen, width: number): Seen {
  // A new object while a narrowing is open, so its wait starts again.
  if (width === seen.echo) return { ...seen };
  if (width === seen.kept) return seen.echo === null ? seen : { ...seen };
  return { kept: width, echo: seen.kept !== null && width < seen.kept ? seen.kept : null };
}

/** react-native-web reports a layout from a timeout set after the frame lays out: a frame, then a timeout of our own. */
function afterNextLayout(done: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(() => {
      timer = setTimeout(done, 0);
    });
  });
  return () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  };
}

/**
 * A scroll bar that takes width narrows that View, a narrower View can arrange
 * the children shorter, and the bar goes again: taken as reported, the two
 * widths alternate for ever. So the narrow one is kept, where nothing wraps:
 * a report back to the width just left is ignored until a layout passes with no
 * report of the narrow one. Only a bar that takes width can make that answer,
 * and every later report is taken. None is kept once that View is gone.
 */
export function useArrangedWidth(mounted: boolean) {
  const [seen, setSeen] = React.useState(NOTHING);
  if (!mounted && seen !== NOTHING) setSeen(NOTHING);
  React.useEffect(() => {
    if (seen.echo === null) return undefined;
    return afterNextLayout(() => setSeen((last) => ({ ...last, echo: null })));
  }, [seen]);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setSeen((last) => taken(last, width));
  }, []);
  return { width: seen.kept, onLayout };
}

/** The width a `below` queries, which no scroll bar changes: taken as reported, none kept once its View is gone. */
export function useQueryWidth(mounted: boolean) {
  const [width, setWidth] = React.useState<number | null>(null);
  if (!mounted && width !== null) setWidth(null);
  const onLayout = React.useCallback((event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width), []);
  return { width, onLayout: mounted ? onLayout : undefined };
}
