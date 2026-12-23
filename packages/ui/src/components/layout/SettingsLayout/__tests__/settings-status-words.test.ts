import { describe, expect, it } from 'vitest';

import { statusMeaning, visibleStatusWord } from '../SettingsLayout.base';

describe('what a status says', () => {
  it('shows a word for attention only, trimmed', () => {
    expect(visibleStatusWord({ status: 'attention', statusText: ' Pendente ' })).toBe('Pendente');
    expect(visibleStatusWord({ status: 'attention', statusText: '  ' })).toBeUndefined();
    expect(visibleStatusWord({ status: 'ok', statusText: 'Pendente' })).toBeUndefined();
  });

  it('means its label, else its visible word', () => {
    expect(statusMeaning({ status: 'attention', statusText: 'Pendente', statusLabel: 'Falta o CNPJ' })).toBe('Falta o CNPJ');
    expect(statusMeaning({ status: 'attention', statusText: 'Pendente' })).toBe('Pendente');
    expect(statusMeaning({ status: 'ok', statusText: 'Pendente' })).toBeUndefined();
  });
});
