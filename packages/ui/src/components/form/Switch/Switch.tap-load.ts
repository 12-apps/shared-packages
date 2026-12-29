import * as React from 'react';

type TapArea = typeof import('./Switch.tap').SwitchTapArea;

/** The touch area once its file has arrived, kept so that a later mount has it at once. */
let arrived: TapArea | null = null;
const waitingMounts = new Set<() => void>();

const onArrival = (listener: () => void): (() => void) => {
  waitingMounts.add(listener);
  return () => waitingMounts.delete(listener);
};

/** From the first ask on: one file for every switch. A failed load clears it. */
let asked = false;
/** The file's own area, held back while a press is under way. */
let loaded: TapArea | null = null;
let pressed = false;
let timer: ReturnType<typeof setTimeout> | undefined;
const PRESS_EVENTS = ['pointerdown', 'pointerup', 'pointercancel'];

/**
 * The area changes which element is under the pointer at the control's edge, so
 * a press it arrived in would end on another one than it began on, and no click
 * would come. It waits for the end of any press, and for the click after it.
 * A press that began before the first ask sent no event here: the root tells it,
 * being active while a mouse button is down and for a moment after a tap.
 */
function arrive(): void {
  if (!loaded || pressed) return;
  if (document.documentElement.matches(':active')) return later(50);
  stopWatching();
  arrived = loaded;
  waitingMounts.forEach((listener) => listener());
}

function later(ms: number): void {
  clearTimeout(timer);
  timer = setTimeout(arrive, ms);
}

function onPress({ type }: Event): void {
  pressed = type === 'pointerdown';
  later(0);
}

function stopWatching(): void {
  clearTimeout(timer);
  PRESS_EVENTS.forEach((type) => document.removeEventListener(type, onPress, true));
}

function ask(): void {
  if (asked) return;
  asked = true;
  pressed = false;
  PRESS_EVENTS.forEach((type) => document.addEventListener(type, onPress, true));
  import('./Switch.tap').then(
    ({ SwitchTapArea }) => {
      loaded = SwitchTapArea;
      arrive();
    },
    () => {
      // The switch goes on working at its own size, and the next mount asks again.
      asked = false;
      stopWatching();
    },
  );
}

/** The server never draws the area, so hydration may not either, even when the file is already here. */
const nothingYet = (): null => null;

type TapAreaProps = Omit<React.ComponentProps<TapArea>, 'tapSize'> & { tapSize?: number };

/** The drawn touch area, asked for when a switch with `tapSize` mounts: most switches never set it. */
export function useTapArea({ tapSize, ...rest }: TapAreaProps): React.ReactElement | null {
  const area = React.useSyncExternalStore(onArrival, () => arrived, nothingYet);
  const wanted = tapSize !== undefined;
  React.useEffect(() => {
    if (wanted) ask();
  }, [wanted]);
  return area && tapSize !== undefined ? React.createElement(area, { tapSize, ...rest }) : null;
}
