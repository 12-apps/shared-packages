import { describe, expect, it } from 'vitest';

import { statusMeaning, statusTone, visibleStatusWord } from '../SettingsLayout.base';

describe('what a status says', () => {
  it('shows a word for attention and down only, trimmed', () => {
    expect(visibleStatusWord({ status: 'attention', statusText: ' Pendente ' })).toBe('Pendente');
    expect(visibleStatusWord({ status: 'down', statusText: ' Parou ' })).toBe('Parou');
    expect(visibleStatusWord({ status: 'down', statusText: '  ' })).toBeUndefined();
    expect(visibleStatusWord({ status: 'attention', statusText: '  ' })).toBeUndefined();
    expect(visibleStatusWord({ status: 'ok', statusText: 'Pendente' })).toBeUndefined();
  });

  it('means its label, else its visible word', () => {
    expect(statusMeaning({ status: 'attention', statusText: 'Pendente', statusLabel: 'Falta o CNPJ' })).toBe('Falta o CNPJ');
    expect(statusMeaning({ status: 'attention', statusText: 'Pendente' })).toBe('Pendente');
    expect(statusMeaning({ status: 'ok', statusText: 'Pendente' })).toBeUndefined();
    expect(statusMeaning({ status: 'down', statusText: 'Parou' })).toBe('Parou');
  });

  it('tones attention amber and down red, and nothing else', () => {
    expect(statusTone('attention')).toBe('warning');
    expect(statusTone('down')).toBe('error');
    for (const status of ['ok', 'off', 'new', 'locked', undefined] as const) {
      expect(statusTone(status)).toBeUndefined();
    }
  });
});
