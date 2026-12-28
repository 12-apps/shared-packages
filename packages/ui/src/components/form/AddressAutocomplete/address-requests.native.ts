import * as React from 'react';
import { AppState } from 'react-native';

import { ADDRESS_POSITION_OPTIONS } from './AddressAutocomplete.metrics';
import type { AddressCoordinates, AddressServices } from './AddressAutocomplete.types.native';

/** Whether nothing newer was asked, and the field is still there. */
export type IsCurrent = () => boolean;

/**
 * One question at a time: what is asked now makes every earlier answer late,
 * and so does the field's end. A late answer is dropped by whoever asked.
 */
export function useNewestRequest(): () => IsCurrent {
  const newest = React.useRef<object | null>(null);
  React.useEffect(
    () => () => {
      newest.current = null;
    },
    [],
  );
  return React.useCallback(() => {
    const own = {};
    newest.current = own;
    return () => newest.current === own;
  }, []);
}

/**
 * Runs `onTimeout` once `ms` have gone by with the app in front. The system's
 * question for the permission takes the app from the front, and the time a
 * person takes to answer it is not the device's.
 */
function afterInFront(ms: number, onTimeout: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const wait = (state: string | null): void => {
    clearTimeout(timer);
    timer = state === 'inactive' || state === 'background' ? undefined : setTimeout(onTimeout, ms);
  };
  wait(AppState.currentState);
  const change = AppState.addEventListener('change', wait);
  return () => {
    clearTimeout(timer);
    change.remove();
  };
}

/** The device's position, or a rejection once it has taken too long: a provider need not have a timeout of its own. */
export function positionInTime(services: AddressServices): Promise<AddressCoordinates> {
  return new Promise((resolve, reject) => {
    const stop = afterInFront(ADDRESS_POSITION_OPTIONS.timeout, () => {
      stop();
      reject(new Error('The position took too long.'));
    });
    // Inside a promise, so that a call that throws at once is a rejection too.
    void Promise.resolve()
      .then(() => services.getCurrentPosition(ADDRESS_POSITION_OPTIONS))
      .then(resolve, reject)
      .finally(stop);
  });
}
