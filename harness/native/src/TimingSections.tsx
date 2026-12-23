import { TimingDiagram, type TimingDiagramProps } from '@12-apps/ui/data-display/TimingDiagram';
import * as React from 'react';

import { Section } from './Section';

const COPY: TimingDiagramProps['copy'] = {
  regionLabel: 'Tempo da requisição por fase',
  heading: 'Tempo da requisição',
  dns: 'Busca de DNS',
  connect: 'Conexão',
  ssl: 'SSL/TLS',
  request: 'Requisição',
  response: 'Resposta',
  total: (time) => `Total: ${time}`,
  totalTime: (time) => `Tempo total: ${time}`,
};
/** `connect` takes no time, so no layout draws it. */
const REQUEST: TimingDiagramProps['data'] = { dns: 45, connect: 0, ssl: 75, request: 0.4, response: 380, total: 500.4 };
/** What a screen has before its first request answers. */
const NOTHING_YET: TimingDiagramProps['data'] = { total: 0 };
const LAYOUTS = ['waterfall', 'stacked', 'horizontal'] as const;

export function TimingDiagramSection(): React.JSX.Element {
  return (
    <Section title="TimingDiagram" testID="section-timing-diagram">
      {LAYOUTS.map((variant) => (
        <TimingDiagram key={variant} copy={COPY} data={REQUEST} variant={variant} testID={`timing-${variant}`} />
      ))}
      <TimingDiagram copy={COPY} data={NOTHING_YET} variant="stacked" testID="timing-stacked-empty" />
    </Section>
  );
}
