import { render } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { nodeText, useAnnouncement, type AnnounceLevel } from './announce.native';

const announce = vi.fn();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  return {
    ...actual,
    Platform: { ...actual.Platform, get OS() { return actual.Platform.OS; } },
  };
});

function Speaker({ text, level = 'polite' }: { text: string; level?: AnnounceLevel }): null {
  useAnnouncement(text, level);
  return null;
}

describe('nodeText', () => {
  it('reads strings, numbers and the text inside elements, in order', () => {
    expect(nodeText('Salvo')).toBe('Salvo');
    expect(nodeText(['Mesa ', 4])).toBe('Mesa 4');
    expect(nodeText(<Text>Salvo em <Text>Mesa {4}</Text></Text>)).toBe('Salvo em Mesa 4');
  });

  it('says nothing for what holds no text', () => {
    expect(nodeText(null)).toBe('');
    expect(nodeText(false)).toBe('');
    expect(nodeText(<Text />)).toBe('');
  });
});

describe('useAnnouncement', () => {
  beforeEach(() => {
    // react-native-web has no such method: only iOS calls it.
    Object.assign(AccessibilityInfo, { announceForAccessibilityWithOptions: announce });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    announce.mockReset();
  });

  it('interrupts for an assertive text and queues a polite one on iOS', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    render(<Speaker text="Falha ao salvar" level="assertive" />);
    expect(announce).toHaveBeenLastCalledWith('Falha ao salvar', { queue: false });
    render(<Speaker text="Salvo" />);
    expect(announce).toHaveBeenLastCalledWith('Salvo', { queue: true });
    expect(announce).toHaveBeenCalledTimes(2);
  });

  it('speaks again only when the words change', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    const { rerender } = render(<Speaker text="Enviando" />);
    rerender(<Speaker text="Enviando" />);
    expect(announce).toHaveBeenCalledTimes(1);
    rerender(<Speaker text="Enviado" />);
    expect(announce).toHaveBeenLastCalledWith('Enviado', { queue: true });
  });

  it('stays quiet with no words, and where a live region already speaks', () => {
    const os = vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    render(<Speaker text="  " />);
    os.mockReturnValue('android');
    render(<Speaker text="Salvo" />);
    expect(announce).not.toHaveBeenCalled();
  });
});
