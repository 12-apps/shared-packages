/**
 * Where this device keeps the settings on a PHONE when the host hands in no
 * `storage`; `preferences-storage.ts` is the browser's.
 *
 * React Native has no synchronous store of its own, so these last as long as
 * the app runs: closing it forgets the settings and the button's spot. A host
 * that wants them kept passes `storage` to `createAttentionPreferences`.
 */
import type { PreferencesStorage } from './preferences-kept';

const kept = new Map<string, string>();

export const deviceStorage: PreferencesStorage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => void kept.set(key, value),
};
