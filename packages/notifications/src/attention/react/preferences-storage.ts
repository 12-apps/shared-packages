/** Where this device keeps the settings in a BROWSER: `localStorage`. `preferences-storage.native.ts` is the phone's. */
import type { PreferencesStorage } from './preferences-kept';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** The page's `localStorage`, looked up on every call; its changes are the ones another tab makes. */
export const deviceStorage: PreferencesStorage = {
  getItem: (key) => storage()?.getItem(key) ?? null,
  setItem(key, value) {
    const target = storage();
    if (target === null) throw new Error('no storage');
    target.setItem(key, value);
  },
  subscribe(key, onChange) {
    if (typeof window === 'undefined') return () => undefined;
    const onStorage = (event: StorageEvent): void => {
      if (event.key === key) onChange(event.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  },
};
