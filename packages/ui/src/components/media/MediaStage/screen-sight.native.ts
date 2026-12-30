import { AppState } from 'react-native';

import type { ScreenSight } from './stall-clock';

/** A device's answer: whether the app is in front. */
export const appSight: ScreenSight = {
  hidden: () => AppState.currentState === 'background',
  watch: (onChange) => {
    const subscription = AppState.addEventListener('change', onChange);
    return () => subscription.remove();
  },
};
