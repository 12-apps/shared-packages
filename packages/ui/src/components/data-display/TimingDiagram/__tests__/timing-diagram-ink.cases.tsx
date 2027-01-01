import { screen } from '@testing-library/react';
import * as React from 'react';

import { PT_BR_TIMING_DIAGRAM_COPY as copy } from '../../../../pt-BR.data-display';
import { type Mark, readsOnGrounds, type Renderer, type Word } from '../../../../tokens/__tests__/reads-on-grounds';
import { paintsOf } from '../../../../tokens/__tests__/seen-in';
import type { TimingDiagramBaseProps } from '../TimingDiagram.base';

const DATA = { dns: 100, connect: 110, ssl: 120, request: 130, response: 140, total: 600 };
const PHASES = ['dns', 'connect', 'ssl', 'request', 'response'] as const;

const bar = (key: string): HTMLElement => screen.getByTestId(`timing-segment-${key}`);
const everyText = (text: string): Word[] => screen.getAllByText(text).map((element, index) => [`${text} ${index}`, element] as const);
/** The heading, and each phase named in the legend and, in the rows, beside its bar. */
const plain = (): Word[] => [copy.heading, ...PHASES.map((key) => copy[key])].flatMap(everyText);
/** The time on each bar: native writes its number and its unit apart. */
const times = (): Word[] =>
  PHASES.map((key) => {
    const label = bar(key).querySelector('[data-testid="timing-label"]')!;
    return [`${key} time`, label.firstElementChild ?? label] as const;
  });

/** The bars as they begin, on what each lies in: in the rows a bar has a part of its own. */
const bars = (): Mark[] =>
  PHASES.map((key) => {
    const painted = screen.queryByTestId(`timing-bar-${key}`) ?? bar(key).querySelector('.bar') ?? bar(key);
    return [`${key} bar`, paintsOf(painted)[0]!, painted.parentElement!];
  });

/** The three layouts, their legend and their bars' own times (FUT-8239). */
export function timingDiagramInkCases({ TimingDiagram, ...renderer }: Renderer & { TimingDiagram: React.ComponentType<TimingDiagramBaseProps> }): void {
  const scene = (variant: 'waterfall' | 'stacked' | 'horizontal') => (): React.JSX.Element => (
    <TimingDiagram copy={copy} data={DATA} variant={variant} animated={false} />
  );
  readsOnGrounds('TimingDiagram', renderer, {
    waterfall: { draw: scene('waterfall'), words: () => [...plain(), ...['0ms', '300ms', '600ms'].flatMap(everyText)], onData: times, marks: bars },
    stacked: { draw: scene('stacked'), words: () => [...plain(), ...['0ms', copy.total('600ms')].flatMap(everyText)], onData: times, marks: bars },
    horizontal: { draw: scene('horizontal'), words: () => [...plain(), ...times(), ...everyText(copy.totalTime('600ms'))], marks: bars },
  });
}
