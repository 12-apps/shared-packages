import type { InstallOutcome, PwaInstallState, UsePwaInstallOptions } from './InstallPrompt.types';

const unavailable = (): Promise<InstallOutcome> => Promise.resolve('unavailable');
const nothingToDismiss = (): void => undefined;

/**
 * One answer for every render, so a caller's effect that depends on
 * `promptInstall` or `dismiss` never re-runs for a new function.
 */
const INSTALLED: PwaInstallState = Object.freeze({
  canInstall: false,
  platform: 'unsupported',
  isInstalled: true,
  promptInstall: unavailable,
  dismiss: nothingToDismiss,
});

/**
 * The install state on a device: always installed, never installable. A
 * native app is the installed thing, so there is no prompt to fire
 * (`promptInstall` resolves `'unavailable'`) and nothing to dismiss. The
 * options are the web's and are ignored: no storage is read or written, and
 * `onInstalled` is never called.
 */
export const usePwaInstall = (_options: UsePwaInstallOptions = {}): PwaInstallState => INSTALLED;
