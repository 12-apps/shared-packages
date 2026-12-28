/**
 * WHAT A TIMING DIAGRAM SAYS, with no renderer behind it: which phases there
 * are, each one's share of the total, and how a time reads.
 */
import type { TimingData } from './TimingDiagram.base';
import type { TimingDiagramCopy } from '../../../copy/data-display';
import type { TIMING_PHASES } from '../../../tokens/ink.core';

export type PhaseKey = 'dns' | 'connect' | 'ssl' | 'request' | 'response';

/** The phases in the order a request goes through them. */
const PHASE_KEYS: readonly PhaseKey[] = ['dns', 'connect', 'ssl', 'request', 'response'];

/** Which of the theme's named timing colours each phase takes. */
export const PHASE_INK: Record<PhaseKey, keyof typeof TIMING_PHASES> = {
  dns: 'dns',
  connect: 'connect',
  ssl: 'tls',
  request: 'request',
  response: 'response',
};

export interface Phase {
  key: PhaseKey;
  label: string;
  value: number;
}

/** A bar carries its own time only past this share of the total, in percent. */
const LABEL_SHARE_FLOOR = 10;

export const carriesLabel = (share: number): boolean => share > LABEL_SHARE_FLOOR;

/** Each phase's share of the total, in percent: the width of its bar. */
export function phaseShares(data: TimingData): Record<PhaseKey, number> {
  const share = (key: PhaseKey): number => ((data[key] || 0) / (data.total || 1)) * 100;
  return {
    dns: share('dns'),
    connect: share('connect'),
    ssl: share('ssl'),
    request: share('request'),
    response: share('response'),
  };
}

/** The phases to draw: a phase that is absent, or that took no time, has no bar and no legend entry. */
export function recordedPhases(data: TimingData, copy: TimingDiagramCopy): Phase[] {
  return PHASE_KEYS.flatMap((key) => {
    const value = data[key];
    return value !== undefined && value > 0 ? [{ key, label: copy[key], value }] : [];
  });
}

export const formatTime = (ms: number): string => {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
};

/** A time without the noise a clock's fractions carry: "45.3ms", never "45.30000001907ms". */
export const readTime = (ms: number): string => formatTime(ms < 1000 ? Number(ms.toPrecision(4)) : ms);

/** A figure's characters in em, on the generous side: nothing measures a text before it is drawn. */
const DIGIT_EM = 0.62;
const POINT_EM = 0.3;

/** The type size at which a bar's figure fits its length: its own size, or a smaller one. */
export function fittingSize(amount: string, fontSize: number, room: number): number {
  const digits = amount.replace('.', '');
  const em = digits.length * DIGIT_EM + (amount.length - digits.length) * POINT_EM;
  return Math.min(fontSize, room / em);
}

/** Where a bar starts and how long it is, both in percent of the plot. */
export interface PlacedPhase extends Phase {
  start: number;
  share: number;
}

/** What the shares may add up to before they count as running past the plot: a sum's rounding does not. */
const FULL_PLOT = 100.01;

/**
 * Each phase after the one before. Phases that add up to more than their total
 * (or a total still at zero) are drawn to one smaller scale, so that every bar
 * stays inside the plot and keeps its proportion to the others.
 */
export function placePhases(phases: readonly Phase[], data: TimingData): PlacedPhase[] {
  const shares = phaseShares(data);
  const sum = phases.reduce((all, { key }) => all + shares[key], 0);
  const fit = sum > FULL_PLOT ? 100 / sum : 1;
  let end = 0;
  return phases.map((phase) => {
    const start = end;
    const share = shares[phase.key] * fit;
    end += share;
    return { ...phase, start, share };
  });
}

export interface PressReach {
  before: number;
  after: number;
}

/** Splits what a press area is `missing` between its two sides, as far as each has room for it. */
export function pressReach(missing: number, room: PressReach): PressReach {
  const wanted = Math.max(0, missing);
  const after = Math.min(wanted - Math.min(wanted / 2, room.before), room.after);
  return { before: Math.min(wanted - after, room.before), after };
}

/**
 * How far one bar's press area reaches past it along the plot, to be `target`
 * long. It takes free plot, and what a longer neighbour can spare and still be
 * `target` long itself; from a neighbour as short as itself it takes nothing.
 * A bar painted `least` long over a shorter place answers on all of its paint.
 */
export function reachAlong(sizes: readonly number[], index: number, plot: { width: number; target: number; least: number }): PressReach {
  const { width, target, least } = plot;
  const size = sizes[index] ?? 0;
  const start = sizes.slice(0, index).reduce((sum, length) => sum + length, 0);
  const spare = (length: number): number => Math.max(0, length - target) / 2;
  const next = sizes[index + 1];
  const paint = Math.max(0, least - size);
  const paintsBack = start > width / 2;
  return pressReach(target - size, {
    before: Math.max(spare(sizes[index - 1] ?? 0), paintsBack ? paint : 0),
    after: Math.max(next === undefined ? width - start - size : spare(next), paintsBack ? 0 : paint),
  });
}
