/* eslint-disable */
// @ts-nocheck
// Scenes for what main brought in 47c9b41c: Calendar, RegionMap, Resizable, ScrollArea, NotificationStatusNotice, the circular Progress track and the wrapped Button label.
import React from 'react';
const noop = () => {};
const D = new Date(2026, 2, 14);
const CL = { previousMonth: 'Mês anterior', nextMonth: 'Próximo mês', chooseMonth: (m) => `${m}, escolher mês`, chooseYear: (y) => `${y}, escolher ano`, months: 'Meses', years: 'Anos' };
const STORE = { latitude: -19.8157, longitude: -43.9542 };
const ring = (w, e) => { const at = (n, a) => [STORE.latitude + n, STORE.longitude + a]; return [at(0.009, w), at(0.009, e), at(-0.009, e), at(-0.009, w)]; };
const COPY = { mapLabel: 'Mapa', legendExcluded: 'Sem entrega', legendCircle: (m) => `Raio de ${m / 1000} km`, legendCenter: 'Loja', showList: (n) => `Ver ${n} bairros`, hideList: 'Esconder a lista', listLabel: 'Bairros', rowState: { excluded: 'Sem entrega', outside: 'Fora do raio' }, scale: (m) => `${m} m` };
const AREAS = [{ id: 'west', name: 'Venda Nova', rings: [ring(-0.024, -0.006)], excluded: true }, { id: 'east', name: 'Minascaixa', rings: [ring(0.006, 0.024)], excluded: false }];
const COLORS = ['primary', 'secondary', 'success', 'warning', 'danger', 'info', 'neutral'];
const Box = ({ children }) => <div style={{ padding: 20, width: 640, position: 'relative' }}>{children}</div>;
const Scrolled = ({ children }) => { const ref = React.useRef(null);
  React.useEffect(() => { const go = () => ref.current?.querySelectorAll('*').forEach((e) => { if (e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { e.scrollTop = 300; e.dispatchEvent(new Event('scroll')); } }); const t = setTimeout(go, 150); return () => clearTimeout(t); }, []);
  return <div ref={ref}>{children}</div>; };
export const fresh = (U) => ({
  'new-calendar': () => <Box><U.Calendar ariaLabel="a" locale="pt-BR" labels={CL} value={D} defaultMonth={D} onChange={noop} isDateDisabled={(d) => d.getDate() === 20} /></Box>,
  'new-calendar-range': () => <Box><U.Calendar ariaLabel="a" locale="pt-BR" labels={CL} selectionMode="range" defaultMonth={D} range={{ start: D, end: new Date(2026, 2, 19) }} onIntermediateRangeChange={noop} /></Box>,
  'new-calendar-selectors': () => <Box><U.Calendar ariaLabel="a" locale="pt-BR" labels={CL} captionLayout="selectors" defaultMonth={new Date(2001, 0, 1)} minDate={new Date(1995, 0, 1)} maxDate={new Date(2013, 9, 27)} value={new Date(2001, 0, 5)} onChange={noop} /></Box>,
  'new-region': () => <Box><U.RegionMap regions={AREAS} center={STORE} circles={[{ radiusMetres: 3000 }]} copy={COPY} labelMode="visible" listMode="shown" onToggle={noop} maxHeight="320px" /></Box>,
  'new-region-pin': () => <Box><U.RegionMap regions={[]} center={STORE} circles={[{ radiusMetres: 3000 }]} copy={COPY} listMode="none" pin={{ at: STORE, label: 'Loja', ariaLabel: 'Mover', stepMetres: 300, onMove: noop, onDrop: noop }} maxHeight="320px" /></Box>,
  'new-resizable': () => <Box><U.Resizable labels={U.RL} handles={['right', 'bottom', 'bottomRight']} width={200} height={120} onResize={noop}><U.Text>Resumo</U.Text></U.Resizable></Box>,
  ...Object.fromEntries(['default', 'glass'].map((v) => ['new-scroll-' + v, () => <Box><Scrolled><U.ScrollArea regionLabel="Pedidos" height={180} variant={v === 'glass' ? 'glass' : undefined} scrollToTopButton scrollToTopLabel="Topo">{Array.from({ length: 20 }, (_, i) => <div key={i} style={{ padding: 12 }}><U.Text>{`Pedido ${i + 1}`}</U.Text></div>)}</U.ScrollArea></Scrolled></Box>])),
  'new-notice': () => <Box><U.NotificationStatusNotice status="enabled" title="Ligadas" description="A gente avisa" /><U.NotificationStatusNotice status="disabled" title="Desligadas" enableLabel="Ligar" onEnable={noop} /><U.NotificationStatusNotice status="disabled" title="Ligando" enableLabel="Ligando já" onEnable={noop} pending /><U.NotificationStatusNotice status="blocked" title="Bloqueadas" stepsToggleLabel="Habilitar" defaultStepsOpen steps={['Abra o menu', 'Permita']} /></Box>,
  ...Object.fromEntries([true, 'neutral'].map((k) => ['new-track-' + k, () => <Box>{COLORS.map((c) => <U.Progress key={c} variant="circular" value={40} color={c} track={k} roundCap showLabel aria-label={c} />)}</Box>])),
  'new-wrap': () => <Box>{['solid', 'outline', 'ghost', 'text', 'glass', 'gradient'].map((v) => COLORS.map((c) => <U.Button key={v + c} variant={v} color={c} wrapLabel>{v + ' ' + c}</U.Button>))}</Box>,
});
