import { render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  InstallPrompt,
  PWA_INSTALL_AVAILABLE_EVENT,
  PWA_INSTALL_STASH_KEY,
  capturePwaInstallEvent,
  readPwaInstallStash,
  resetPwaInstallStash,
  usePwaInstall,
} from './index.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { UiProvider } from '../../../provider/UiProvider.native';
import { PT_BR_INSTALL_PROMPT_COPY } from '../../../pt-BR.utility';

const copy = PT_BR_INSTALL_PROMPT_COPY;

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe('InstallPrompt (native)', () => {
  it('draws nothing, whatever it is given, since a device runs the installed app', () => {
    const onInstall = vi.fn();
    const onDismiss = vi.fn();
    const { container } = render(
      <UiProvider>
        <InstallPrompt copy={copy} description="Mais rápido" onInstall={onInstall} onDismiss={onDismiss} data-testid="ip" />
      </UiProvider>,
    );
    expect(container).toBeEmptyDOMElement();
    expect(onInstall).not.toHaveBeenCalled();
    expect(onDismiss).not.toHaveBeenCalled();
  });

  it('takes a line of its own in an inline form, as the web card does', () => {
    expect((InstallPrompt as InlineLevel).inlineLevel).toBe(false);
  });

  it('says the app is installed and cannot be installed, with one answer for every render', () => {
    const onInstalled = vi.fn();
    const { result, rerender } = renderHook(() => usePwaInstall({ storageKey: 'k', dismissForDays: 0, onInstalled }));
    const first = result.current;
    expect(first).toMatchObject({ canInstall: false, platform: 'unsupported', isInstalled: true });
    rerender();
    expect(result.current).toBe(first);
    expect(result.current.promptInstall).toBe(first.promptInstall);
    expect(Object.isFrozen(first)).toBe(true);
    expect(onInstalled).not.toHaveBeenCalled();
  });

  it('answers a prompt with unavailable, and a dismissal writes nothing', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const { result } = renderHook(() => usePwaInstall({ storageKey: 'install-dismissed' }));
    await expect(result.current.promptInstall()).resolves.toBe('unavailable');
    result.current.dismiss();
    expect(setItem).not.toHaveBeenCalled();
    expect(window.localStorage.getItem('install-dismissed')).toBeNull();
  });

  it('captures nothing: no listener, no stash, and a teardown that is safe to call', () => {
    const listen = vi.spyOn(window, 'addEventListener');
    const teardown = capturePwaInstallEvent();
    expect(listen).not.toHaveBeenCalled();
    expect(PWA_INSTALL_STASH_KEY in window).toBe(false);
    expect(readPwaInstallStash()).toBeNull();
    expect(() => teardown()).not.toThrow();
    expect(() => resetPwaInstallStash()).not.toThrow();
  });

  it('names the stash and the event as the web does', () => {
    expect(PWA_INSTALL_STASH_KEY).toBe('__pwaInstall');
    expect(PWA_INSTALL_AVAILABLE_EVENT).toBe('pwa-install-available');
  });
});
