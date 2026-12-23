/* eslint-disable */
// @ts-nocheck
import React from 'react';
const noop = () => {};
const COL = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'];
export const navigation = { useNavigate: () => noop, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useParams: () => ({}), useHref: (to) => `/app${to}`, openExternal: noop };
/** What every ground is read with. */
export const content = ({ Button, Text, Chip, Link }) => {
  const B = () => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 4, maxWidth: 460 }}>
    {['outline', 'ghost', 'text', 'glass', 'solid', 'gradient'].map((v) => <Button key={v} variant={v}>{v}</Button>)}
    {COL.map((c) => <Button key={c} variant="outline" color={c}>{'o-' + c}</Button>)}{['danger', 'warning', 'success'].map((c) => <Button key={c} variant="ghost" color={c}>{'g-' + c}</Button>)}
    <Link to="/x">enlace</Link><Text>palavra</Text><Text color="secondary">fraca</Text><Chip label="etiqueta" color="primary" variant="soft" /><Chip label="cheia" color="primary" /></div>;
  const Mini = () => <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxWidth: 420 }}><Button variant="outline">m-outline</Button><Button variant="ghost">m-ghost</Button><Button variant="outline" color="danger">m-danger</Button><Button>m-solid</Button><Link to="/x">m-enlace</Link><Text>m-palavra</Text></div>;
  return { B, Mini };
};
export const COLORS = COL;
export const ITEMS = [{ id: 'h', type: 'header', label: 'Titulo' }, { id: 'a', label: 'Simples', shortcut: 'Ctrl A' }, ...COL.map((c) => ({ id: c, label: 'i-' + c, color: c }))];
export const of = (names, f) => Object.fromEntries(names.map((n) => f(n)));
export const Anchor = ({ children }) => { const [el, set] = React.useState(null); return <><div ref={set} style={{ width: 40, height: 20 }} />{el && children(el)}</>; };
/** The scenes that both platforms have, same props. */
export const shared = (U) => {
  const { B, Mini } = content(U); const I = [...ITEMS, { id: 'n', label: 'no', component: <U.Button variant="outline">c-outline</U.Button> }, { id: 'k', label: 'no', component: <U.Button variant="outline" color="danger">c-danger</U.Button> }];
  const Raise = ({ v }) => { const api = U.useSonner(); React.useEffect(() => { ['toast', 'success', 'error', 'warning', 'info'].forEach((k) => api[k]('S-' + k, { variant: v, persistent: true, closable: true, description: <Mini />, action: { label: 'act-' + k, onClick: noop }, cancel: { label: 'can-' + k, onClick: noop } })); }, []); return null; };
  return {
    page: () => <B />,
    ...of(['default', 'glass', 'arrow', 'bare'], (v) => ['pop-' + v, () => <Anchor>{(el) => <U.Popover open anchorEl={el} variant={v} maxWidth={500}><B /></U.Popover>}</Anchor>]),
    ...of(['default', 'glass', 'minimal'], (v) => ['drop-' + v, () => <U.DropdownMenu open variant={v} items={I} trigger={<U.Button>menu</U.Button>} maxHeight={1600} />]),
    ...of(['default', 'glass', 'fullscreen', 'drawer', 'bottom-sheet', 'side-panel'], (v) => ['dlg-' + v, () => <U.Dialog open variant={v} title="Titulo" description="Descricao" showCloseButton closeLabel="Fechar" onClose={noop}><U.DialogContent><B /></U.DialogContent><U.DialogActions><Mini /></U.DialogActions></U.Dialog>]),
    'dlg-gradient': () => <U.Dialog open gradient title="Titulo" description="Descricao" showCloseButton closeLabel="Fechar" onClose={noop}><U.DialogContent><B /></U.DialogContent></U.Dialog>,
    ...of(['left', 'glass'], (v) => ['drw-' + v, () => <U.Drawer open variant={v} onClose={noop} width={520}><U.DrawerHeader showCloseButton closeLabel="Fechar" onClose={noop}>Titulo</U.DrawerHeader><U.DrawerContent padding><B /></U.DrawerContent></U.Drawer>]),
    'stacked': () => <U.StackedModal open glass={false} onClose={noop} backLabel="Voltar" closeLabel="Fechar" navigationTitle="Titulo" actions={<Mini />}><B /></U.StackedModal>,
    'stacked-glass': () => <U.StackedModal open glass onClose={noop} backLabel="Voltar" closeLabel="Fechar" navigationTitle="Titulo" actions={<Mini />}><B /></U.StackedModal>,
    ...of(['modal', 'sheet'], (l) => ['usable-' + l, () => <U.UsableModal open layout={l} title="Titulo" onClose={noop} backLabel="Voltar" closeLabel="Fechar" footer={<Mini />}><B /></U.UsableModal>]),
    toasts: () => <div>{['default', 'success', 'error', 'warning', 'info'].flatMap((v) => [false, true].map((g) => <div key={v + g} style={{ padding: 4 }}><U.Toast id={v + g} message={<Mini />} variant={v} glass={g} persistent closable closeLabel="Fechar" action={{ label: `act-${v}${g ? '-g' : ''}`, onClick: noop }} onClose={noop} /></div>))}</div>,
    ...of(['default', 'glass', 'minimal'], (v) => ['sonner-' + v, () => <U.SonnerProvider dismissLabel="Fechar"><Raise v={v} />{U.web ? <U.Toaster visibleToasts={6} expand closeButton /> : null}</U.SonnerProvider>]),
    banners: () => <div>{['info', 'success', 'warning', 'critical'].map((v) => <U.Banner key={v} variant={v} title={'T-' + v} description="Descricao" dismissible dismissLabel="Fechar" actions={[{ label: 'p-' + v, onClick: noop, variant: 'primary' }, { label: 's-' + v, onClick: noop, variant: 'secondary' }]}><Mini /></U.Banner>)}</div>,
    alerts: () => <div>{['info', 'success', 'warning', 'danger', 'glass', ...COL.map((c) => 'gradient:' + c)].map((k) => { const [v, c] = k.split(':'); return <U.Alert key={k} variant={v} color={c} title={'T-' + k} description="Descricao" closable closeLabel="Fechar"><Mini /></U.Alert>; })}</div>,
    ...of(['default', 'glass', 'gradient', 'elevated', 'outlined'], (v) => ['card-' + v, () => <U.Card variant={v}><B /></U.Card>]),
    picker: () => <U.PickerSheet open onClose={noop} kicker="Passo" title="Titulo" searchPlaceholder="Buscar" searchLabel="Buscar" closeLabel="Fechar" foot="Rodape" onPick={noop} items={[{ id: 'a', label: 'Um', meta: 'meta', selected: true }, { id: 'b', label: 'Dois', meta: 'meta' }]} />,
    ...of(['default', 'glass', 'dark'], (v) => ['map-' + v, () => <div style={{ width: 600 }}><U.MapPreview copy={U.MAPCOPY} variant={v} height="400px" center={{ lat: -23, lng: -46 }} marker showControls showSearch interactive markers={[{ position: { lat: -23, lng: -46 }, title: 'Loja', description: 'Aberta' }]} /></div>]),
    ...of(['default', 'glass', 'gradient', 'elevated', 'minimal', 'cards'], (v) => ['car-' + v, () => <div style={{ width: 640 }}><U.Carousel copy={U.CACOPY} variant={v} gradient={v === 'gradient'} glass={v === 'glass'} height={420} showCounter items={[{ id: 'a', content: <B />, title: 'Titulo', description: 'Descricao' }, { id: 'b', content: <Mini />, title: 'Outro' }]} /></div>]),
    lightbox: () => <U.Lightbox copy={U.LBCOPY} isOpen onClose={noop} thumbnails items={[{ src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', alt: 'a', caption: 'Legenda' }, { src: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', alt: 'b', caption: 'Outra' }]} />,
  };
};
