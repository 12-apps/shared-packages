/**
 * THE NAMES BOTH RENDERERS EXPORT. No DOM, no MUI and no react-native here:
 * the web capture uses them on `window`, and the native entry exports the
 * same values so a shared caller compiles against either.
 */

/** Property on `window` holding the captured event. Shared with the inline snippet. */
export const PWA_INSTALL_STASH_KEY = '__pwaInstall';

/** Fired after a capture, so an app already running can adopt the event. */
export const PWA_INSTALL_AVAILABLE_EVENT = 'pwa-install-available';
