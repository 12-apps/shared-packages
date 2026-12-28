import * as React from 'react';
import { Dimensions } from 'react-native';

import type { BoxDimension, BoxMaxHeight } from './Box.base';
import type { NativeBoxLayout } from './box-layout';
import { pxAsDp, type BoxPx } from './box-px';

const windowHeight = (): number => Dimensions.get('window').height;
const noHeight = (): number => 0;
const listenToNothing = () => () => undefined;

function listenToWindow(changed: () => void): () => void {
  const subscription = Dimensions.addEventListener('change', changed);
  return () => subscription.remove();
}

/** A number as MUI reads it on the web: above 1 a length, up to 1 a fraction of the parent, 0 itself. */
function numberCap(value: number): number | `${number}%` | undefined {
  if (!Number.isFinite(value) || value < 0) return undefined;
  return value > 0 && value <= 1 ? `${value * 100}%` : value;
}

/** The cap in dp or as a percentage, the window being `viewport` high. */
function capOf(maxHeight: BoxMaxHeight, viewport: number): number | `${number}%` | undefined {
  if (typeof maxHeight === 'number') return numberCap(maxHeight);
  return typeof maxHeight === 'string' ? maxHeight : Math.max(0, viewport - maxHeight.viewportMinus);
}

/** CSS lets `minHeight` win over `maxHeight`; Yoga is given the raised cap, which two lengths can be compared for. */
const raisedTo = (cap: number | `${number}%` | undefined, floor: BoxDimension | undefined) =>
  typeof cap === 'number' && typeof floor === 'number' ? Math.max(cap, floor) : cap;

/**
 * `maxHeight` as a `View` draws it. Only a box with a `viewportMinus` listens
 * to the window, so a rotation redraws those boxes and no other.
 */
export function useMaxHeight(maxHeight: BoxMaxHeight | undefined, minHeight: BoxDimension | BoxPx | undefined): Pick<NativeBoxLayout, 'maxHeight'> {
  const follows = typeof maxHeight === 'object';
  const height = follows ? windowHeight : noHeight;
  const viewport = React.useSyncExternalStore(follows ? listenToWindow : listenToNothing, height, height);
  const drawn = maxHeight === undefined ? undefined : raisedTo(capOf(maxHeight, viewport), pxAsDp(minHeight));
  return drawn === undefined ? {} : { maxHeight: drawn };
}
