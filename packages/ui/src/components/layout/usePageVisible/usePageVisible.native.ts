import * as React from 'react';
import { AppState } from 'react-native';

/** An `inactive` app is still drawn, under a system question or the notification shade. */
const read = (): boolean => AppState.currentState !== 'background';

const ON_SCREEN = (): boolean => true;

function subscribe(onChange: () => void): () => void {
  const change = AppState.addEventListener('change', onChange);
  return () => change.remove();
}

/** `true` while the app is on screen: not behind another app, and the device not locked. */
export function usePageVisible(): boolean {
  return React.useSyncExternalStore(subscribe, read, ON_SCREEN);
}
