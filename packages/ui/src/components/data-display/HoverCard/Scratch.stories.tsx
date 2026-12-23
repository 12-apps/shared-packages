import * as React from 'react';
import { HoverCard } from './HoverCard';
import { InteractiveTooltip } from '../InteractiveTooltip/InteractiveTooltip';
import { Button } from '../../form/Button/Button';
export default { title: 'Scratch/Web', parameters: { layout: 'fullscreen' } };
const T = 'Terça teve 60 erros em 1.247 pedidos. A maior parte veio do pagamento por cartão entre 19h e 20h, quando a operadora ficou fora do ar.';
const L: any = [['Padrao', { showArrow: true }], ['Detalhado', { variant: 'detailed', showArrow: true }], ['Minimo', { variant: 'minimal' }], ['Vidro', { variant: 'glass', showArrow: true }], ['Brilho', { glow: true }], ['Pulso', { pulse: true }], ['Carregando', { loading: true }],
 ['top', { placement: 'top', showArrow: true }], ['left', { placement: 'left', showArrow: true }], ['right', { placement: 'right', showArrow: true }]];
const I: any = [['iPadrao', {}], ['iEscuro', { variant: 'dark' }], ['iClaro', { variant: 'light' }], ['iVidro', { variant: 'glass' }], ['iPequeno', { size: 'sm' }], ['iGrande', { size: 'lg' }], ['iLongo', { pinnedContent: T }]];
export const All = { render: () => <div style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: '16px', alignItems: 'center' }}>
 {L.map(([n, p]: any) => <HoverCard key={n} dataTestId={n} loadingText="Carregando…" enterDelay={0} title="Mesa 4" description="Dois pedidos em aberto" trigger={<Button size="sm">{n}</Button>} {...p}>Salão, perto da janela</HoverCard>)}
 {I.map(([n, p]: any) => <InteractiveTooltip key={n} dataTestId={n} hoverContent="95,2%" pinnedContent="60 erros em 1.247" {...p}><Button size="sm">{n}</Button></InteractiveTooltip>)}
</div> };
