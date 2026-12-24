/**
 * How strong a password is, and what it still lacks.
 *
 * Read by both renderers, so the web and a device give one password the same
 * score, the same band and the same tips. No MUI and no react-native here.
 */
import type { PasswordRequirementCopy, PasswordStrengthCopy } from '../../../copy';
import type { PasswordRequirements } from './PasswordStrength.base';

export const defaultRequirements: PasswordRequirements = {
  minLength: 8,
  uppercase: true,
  lowercase: true,
  numbers: true,
  special: true,
};

const SPECIAL_CHARACTERS = /[!@#$%^&*(),.?":{}|<>]/;
export const DEFAULT_MIN_LENGTH = 8;

// Points awarded per satisfied requirement.
const REQUIREMENT_POINTS = {
  length: 20,
  uppercase: 10,
  lowercase: 10,
  numbers: 15,
  special: 15,
} as const;

export type RequirementChecks = Record<keyof typeof REQUIREMENT_POINTS, boolean>;

// A requirement that is switched off counts as satisfied. This was previously
// written out twice — once to score the password and once to render the
// checklist — so the two could drift.
export const evaluateRequirements = (
  password: string,
  requirements: PasswordRequirements,
): RequirementChecks => {
  if (!password) {
    return { length: false, uppercase: false, lowercase: false, numbers: false, special: false };
  }

  return {
    length: password.length >= (requirements.minLength || DEFAULT_MIN_LENGTH),
    uppercase: !requirements.uppercase || /[A-Z]/.test(password),
    lowercase: !requirements.lowercase || /[a-z]/.test(password),
    numbers: !requirements.numbers || /\d/.test(password),
    special: !requirements.special || SPECIAL_CHARACTERS.test(password),
  };
};

const lengthBonus = (length: number): number => {
  const base = Math.min(length * 3, 30);
  const over12 = length > 12 ? 10 : 0;
  const over16 = length > 16 ? 10 : 0;

  return base + over12 + over16;
};

export const calculatePasswordStrength = (
  password: string,
  requirements: PasswordRequirements,
): number => {
  if (!password) return 0;

  const checks = evaluateRequirements(password, requirements);
  const earned = Object.entries(REQUIREMENT_POINTS).reduce(
    (total, [key, points]) => total + (checks[key as keyof RequirementChecks] ? points : 0),
    0,
  );

  return Math.min(earned + lengthBonus(password.length), 100);
};

// The four ceilings, and which band each one names. The band NAMES come from
// the host's table — only the thresholds are ours.
const STRENGTH_BANDS: ReadonlyArray<[number, keyof PasswordStrengthCopy['bands']]> = [
  [20, 'veryWeak'],
  [40, 'weak'],
  [60, 'fair'],
  [80, 'good'],
];

export const getStrengthLabel = (
  strength: number,
  bands: PasswordStrengthCopy['bands'],
): string => bands[STRENGTH_BANDS.find(([ceiling]) => strength <= ceiling)?.[1] ?? 'strong'];

// One tip per unmet requirement, in checklist order. The `length` tip carries
// the configured minimum, so the number in the sentence is the one enforced.
const SUGGESTION_KEYS: ReadonlyArray<[keyof RequirementChecks, keyof PasswordRequirementCopy]> = [
  ['length', 'minLength'],
  ['uppercase', 'uppercase'],
  ['lowercase', 'lowercase'],
  ['numbers', 'numbers'],
  ['special', 'special'],
];

export const buildSuggestions = (
  checks: RequirementChecks,
  copy: PasswordRequirementCopy,
  minLength: number,
): string[] =>
  SUGGESTION_KEYS.filter(([check]) => !checks[check]).map(([, key]) =>
    key === 'minLength' ? copy.minLength(minLength) : copy[key],
  );

/** One line of the checklist: which check it reads, and its words. */
export interface RequirementRow {
  check: keyof RequirementChecks;
  label: string;
}

/** The checklist: one row per requirement that is switched on, in reading order. */
export const requirementRows = (
  requirements: PasswordRequirements,
  copy: PasswordRequirementCopy,
): RequirementRow[] => {
  const rows: ReadonlyArray<[unknown, RequirementRow]> = [
    [requirements.minLength, { check: 'length', label: copy.minLength(requirements.minLength ?? 0) }],
    [requirements.uppercase, { check: 'uppercase', label: copy.uppercase }],
    [requirements.lowercase, { check: 'lowercase', label: copy.lowercase }],
    [requirements.numbers, { check: 'numbers', label: copy.numbers }],
    [requirements.special, { check: 'special', label: copy.special }],
  ];
  return rows.filter(([enabled]) => Boolean(enabled)).map(([, row]) => row);
};
