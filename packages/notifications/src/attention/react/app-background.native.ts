/** Whether the app is in the background, where the attention button neither sounds nor buzzes. */
import { AppState } from 'react-native';

/**
 * In the background the button stays silent, and nothing is replayed on the
 * way back: the push notification already announces the same news there, and
 * both together would ring twice for one thing. The news itself stays in the
 * dock for the return.
 *
 * Only `background` counts. iOS says `inactive` under a call banner or with the
 * control centre open, when the app is still in front of the person: it plays.
 *
 * A browser has no such rule: a hidden tab plays.
 */
export const inBackground = (): boolean => AppState.currentState === 'background';
