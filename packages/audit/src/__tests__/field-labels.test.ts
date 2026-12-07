import { describe, expect, it } from 'vitest';

import { AuditConfigError } from '../core/errors';
import { defineAuditVocabulary, redactDiff } from '../core/vocabulary';

/**
 * A diff's FIELDS and VALUES in the host's words.
 *
 * The keys a writer persists are wire vocabulary: they stay what they are on
 * the row. What a reader sees for them is copy, so a resource may declare a
 * label per field, words per value, and the vocabulary may name its booleans.
 * Everything falls back to the raw key or value, so a host that declares none
 * of it renders what it rendered before.
 */
const labelled = () =>
  defineAuditVocabulary({
    actions: { 'gate.open': { label: 'Gate opened' } },
    resources: {
      gate: {
        label: 'Gate',
        fields: {
          open: 'Open',
          side: { label: 'Side', values: { north: 'North side', south: ({ locale }) => (locale === 'xx' ? 'Sul' : 'South side') } },
          note: ({ locale }) => (locale === 'xx' ? 'Nota' : 'Note'),
        },
      },
      plain: { label: 'Plain', fields: ['count'] },
    },
    booleans: { true: ({ locale }) => (locale === 'xx' ? 'Sim' : 'Yes'), false: 'No' },
  });

describe('a field label map', () => {
  it('is still the allowlist: only the declared fields reach a row', () => {
    expect(redactDiff(labelled(), 'gate', { open: true, side: 'north', secret: 'x' })).toEqual({
      open: true,
      side: 'north',
    });
    expect([...(labelled().allowlistFor('gate') ?? [])]).toEqual(['open', 'side', 'note']);
  });

  it('labels a declared field for the reader, and falls back to the key otherwise', () => {
    const vocabulary = labelled();
    expect(vocabulary.fieldLabel('gate', 'open')).toBe('Open');
    expect(vocabulary.fieldLabel('gate', 'note', { locale: 'xx' })).toBe('Nota');
    expect(vocabulary.fieldLabel('gate', 'unknown')).toBe('unknown');
    expect(vocabulary.fieldLabel('plain', 'count')).toBe('count');
    expect(vocabulary.fieldLabel('nope', 'count')).toBe('count');
  });

  it('words a declared value, then a boolean, and otherwise prints the value', () => {
    const vocabulary = labelled();
    expect(vocabulary.valueLabel('gate', 'side', 'north')).toBe('North side');
    expect(vocabulary.valueLabel('gate', 'side', 'south', { locale: 'xx' })).toBe('Sul');
    expect(vocabulary.valueLabel('gate', 'side', 'east')).toBe('east');
    expect(vocabulary.valueLabel('gate', 'open', true, { locale: 'xx' })).toBe('Sim');
    expect(vocabulary.valueLabel('plain', 'count', false)).toBe('No');
    expect(vocabulary.valueLabel('plain', 'count', 3)).toBe('3');
    expect(vocabulary.valueLabel('plain', 'count', null)).toBe('null');
  });

  it('prints a boolean as it is when the vocabulary names no booleans', () => {
    const vocabulary = defineAuditVocabulary({
      actions: { a: { label: 'A' } },
      resources: { r: { label: 'R', fields: ['on'] } },
    });
    expect(vocabulary.valueLabel('r', 'on', true)).toBe('true');
    expect(vocabulary.fieldLabel('r', 'on')).toBe('on');
  });

  it('refuses at assembly what would render an empty cell or drop every field', () => {
    const build = (fields: unknown, booleans?: unknown) => () =>
      defineAuditVocabulary({
        actions: { a: { label: 'A' } },
        resources: { r: { label: 'R', fields: fields as never } },
        ...(booleans === undefined ? {} : { booleans: booleans as never }),
      });
    expect(build({})).toThrow(AuditConfigError);
    expect(build({ on: '  ' })).toThrow(/resources\["r"\]\.fields\["on"\]/);
    expect(build({ ' on': 'On' })).toThrow(/surrounding whitespace/);
    expect(build({ on: { label: 'On', values: { yes: '' } } })).toThrow(/values\["yes"\]/);
    expect(build(['on'], { true: 'Yes' })).toThrow(/booleans\.false/);
  });
});
