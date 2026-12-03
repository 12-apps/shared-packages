import { describe, expect, it } from 'vitest';

import { EN_US_INTEGRATION_DIAGNOSTICS_MESSAGES as EN } from '../en-US';
import { INTEGRATION_DIAGNOSTICS_MESSAGES } from '../locales';
import { PT_BR_INTEGRATION_DIAGNOSTICS_MESSAGES as PT } from '../pt-BR';

describe('the messages packs', () => {
  it('are keyed by tag and carry the same keys in both languages', () => {
    expect(INTEGRATION_DIAGNOSTICS_MESSAGES['pt-BR']).toBe(PT);
    expect(INTEGRATION_DIAGNOSTICS_MESSAGES['en-US']).toBe(EN);
    expect(Object.keys(EN).sort()).toEqual(Object.keys(PT).sort());
    expect(Object.keys(EN.outcome).sort()).toEqual(Object.keys(PT.outcome).sort());
  });

  it('write the prototype\'s relative times and window words', () => {
    expect(PT.ago(30_000)).toBe('agora');
    expect(PT.ago(3 * 60_000)).toBe('há 3 min');
    expect(PT.ago(2 * 3_600_000 + 5 * 60_000)).toBe('há 2 h');
    expect(PT.empty(1)).toBe('Nenhuma falha na última 1 h');
    expect(PT.empty(48)).toBe('Nenhuma falha nas últimas 48 h');
    expect(PT.errorClass('weird_class')).toBe('weird_class');
    expect(PT.errorClass(null)).toBe('Sem erro estruturado');
  });
});
