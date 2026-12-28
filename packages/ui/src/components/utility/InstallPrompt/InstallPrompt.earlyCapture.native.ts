import { PWA_INSTALL_AVAILABLE_EVENT, PWA_INSTALL_STASH_KEY } from './InstallPrompt.base';
import type { PwaInstallStash } from './InstallPrompt.types';

export { PWA_INSTALL_AVAILABLE_EVENT, PWA_INSTALL_STASH_KEY };

const noTeardown = (): void => undefined;

/**
 * The web's pre-React capture of `beforeinstallprompt`, on a device: there is
 * no such event and no `window` to listen on, so it starts nothing and its
 * teardown does nothing. Safe to call from a shared entry module.
 */
export const capturePwaInstallEvent = (): (() => void) => noTeardown;

/** No capture ever runs on a device, so there is never a stash. */
export const readPwaInstallStash = (): PwaInstallStash | null => null;

/** Nothing was captured, so there is nothing to reset. */
export const resetPwaInstallStash = (): void => undefined;
