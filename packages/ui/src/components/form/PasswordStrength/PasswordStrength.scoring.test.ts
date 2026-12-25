import { describe, expect, it } from 'vitest';

import { stepStates, strengthBarShade, strengthGlyph, strengthTone } from './PasswordStrength.metrics';
import {
  buildSuggestions,
  calculatePasswordStrength,
  defaultRequirements,
  evaluateRequirements,
  getStrengthLabel,
  requirementRows,
} from './PasswordStrength.scoring';
import { PT_BR_PASSWORD_STRENGTH_COPY as copy } from '../../../pt-BR.form';

/** The score, the bands and the rows the web and the native meter share. */
describe('PasswordStrength scoring', () => {
  it.each([
    ['', 0],
    ['abc', 19],
    ['Senha', 35],
    ['abcdefgh', 54],
    ['Abcdefg1', 79],
    ['Abcdef1!', 94],
    ['Abcdefghijkl1!xyz', 100],
    // Three points a character up to ten, ten more past 12 and ten more past 16.
    ['a'.repeat(9), 57],
    ['a'.repeat(10), 60],
    ['a'.repeat(12), 60],
    ['a'.repeat(13), 70],
    ['a'.repeat(16), 70],
    ['a'.repeat(17), 80],
  ])('scores %j as %i', (password, score) => {
    expect(calculatePasswordStrength(password, defaultRequirements)).toBe(score);
  });

  it.each([
    [20, 'Muito fraca', 'error', 'main', 'Warning'],
    [21, 'Fraca', 'warning', 'main', 'Warning'],
    [40, 'Fraca', 'warning', 'main', 'Warning'],
    [41, 'Razoável', 'info', 'main', 'Security'],
    [60, 'Razoável', 'info', 'main', 'Security'],
    [61, 'Boa', 'success', 'light', 'Security'],
    [80, 'Boa', 'success', 'light', 'Security'],
    [81, 'Forte', 'success', 'main', 'CheckCircle'],
  ])('puts %i in the band %s', (strength, word, tone, shade, glyph) => {
    expect(getStrengthLabel(strength, copy.bands)).toBe(word);
    expect(strengthTone(strength)).toBe(tone);
    expect(strengthBarShade(strength)).toBe(shade);
    expect(strengthGlyph(strength)).toBe(glyph);
  });

  it('fills the five steps up to the one it is in', () => {
    const drawn = (strength: number): string => stepStates(strength).map((state) => state[0]).join('');
    expect([0, 19, 54, 94].map(drawn)).toEqual(['iiiii', 'aiiii', 'ccaii', 'cccca']);
  });

  it('completes the last step too at 100, and not before', () => {
    const last = (strength: number): string | undefined => stepStates(strength).at(-1);
    expect([81, 99, 100].map(last)).toEqual(['active', 'active', 'completed']);
    expect(stepStates(100)).toEqual(Array(5).fill('completed'));
  });

  it('counts a requirement that is off as met, and leaves it out of the list', () => {
    const letters = { minLength: 6, lowercase: true };
    expect(evaluateRequirements('abcdef', letters)).toEqual({
      length: true,
      uppercase: true,
      lowercase: true,
      numbers: true,
      special: true,
    });
    expect(evaluateRequirements('ABCDEF', { minLength: 6 }).lowercase).toBe(true);
    expect(requirementRows(letters, copy.requirements).map(({ check }) => check)).toEqual(['length', 'lowercase']);
  });

  it('takes these characters as special, and no other', () => {
    const ascii = Array.from({ length: 95 }, (_, index) => String.fromCharCode(32 + index));
    const special = ascii.filter((character) => evaluateRequirements(character, defaultRequirements).special);
    expect(special.join('')).toBe('!"#$%&()*,.:<>?@^{|}');
  });

  it('knows the first and the last of the letters and of the digits', () => {
    const met = (character: string) =>
      Object.entries(evaluateRequirements(character, defaultRequirements)).flatMap(([check, ok]) => (ok ? [check] : []));
    expect(['A', 'Z', 'a', 'z', '0', '9'].map(met)).toEqual([
      ['uppercase'], ['uppercase'], ['lowercase'], ['lowercase'], ['numbers'], ['numbers'],
    ]);
  });

  it('enforces eight when the caller set no minimum, or none', () => {
    for (const requirements of [{}, { minLength: 0 }]) {
      expect(evaluateRequirements('abcdefg', requirements).length).toBe(false);
      expect(evaluateRequirements('abcdefgh', requirements).length).toBe(true);
    }
  });

  it('writes the minimum the caller asked for in its line', () => {
    expect(requirementRows({ minLength: 6 }, copy.requirements)).toEqual([
      { check: 'length', label: copy.requirements.minLength(6) },
    ]);
  });

  it('gives one tip for each requirement not met, in the order of the list', () => {
    const checks = evaluateRequirements('abc', defaultRequirements);
    expect(buildSuggestions(checks, copy.suggestions, 8)).toEqual([
      copy.suggestions.minLength(8),
      copy.suggestions.uppercase,
      copy.suggestions.numbers,
      copy.suggestions.special,
    ]);
  });
});
