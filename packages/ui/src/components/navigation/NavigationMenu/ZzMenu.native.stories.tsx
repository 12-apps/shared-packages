import * as React from 'react';
import { Text, View } from 'react-native';
import { NavigationMenu, type NavigationMenuItem, type NavigationMenuProps } from './index.native';
import { Icon } from '../../../icons/Icon.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { NavigationProvider } from '../Link/navigation-context';

export default { title: 'Navigation/ZzMenu', parameters: { layout: 'fullscreen' } };
const log = (...a: unknown[]): void => { const w = window as never as { __log?: unknown[] }; (w.__log ??= []).push(a.join(' ')); };
const i = (name: 'Home' | 'Group' | 'Person' | 'Settings') => <Icon name={name} />;
const ITEMS: NavigationMenuItem[] = [
  { id: 'home', label: 'Início', icon: i('Home'), active: true, href: '/' },
  { id: 'orders', label: 'Pedidos em preparação na cozinha principal', icon: i('Group'), badge: 12, href: '/orders', description: 'Acompanhe cada pedido até a entrega ao cliente' },
  { id: 'people', label: 'Clientes', icon: i('Person'), badge: 'novidades da semana', onClick: () => log('people') },
  { id: 'reports', label: 'Relatórios e indicadores de desempenho', icon: i('Settings'), onClick: () => log('reports'), children: [
    { id: 'sales', label: 'Vendas por período', href: '/sales', badge: 3 },
    { id: 'more', label: 'Impostos', children: [{ id: 'icms', label: 'ICMS recolhido por estado', onClick: () => log('icms') }, { id: 'open', label: 'Apuração aberta', active: true, onClick: () => log('open') }] },
  ] },
  { id: 'off', label: 'Indisponível', disabled: true, href: '/off', icon: i('Settings') },
  { id: 'site', label: 'Ajuda', href: 'https://example.com/ajuda', target: '_blank', icon: i('Home') },
];
const MEGA: NavigationMenuItem[] = ['Loja', 'Salão e mesas do restaurante', 'Dinheiro', 'Equipe'].map((label, k) => ({ id: `s${k}`, label, children: ITEMS.map((x) => ({ ...x, id: `${x.id}-${k}` })) }));
function Page({ height, children }: React.PropsWithChildren<{ height?: number }>): React.JSX.Element {
  const { palette } = useUiTheme();
  const [width, setWidth] = React.useState<number>();
  React.useEffect(() => { (window as never as Record<string, unknown>).__width = setWidth; }, []);
  return (
    <NavigationProvider binding={{ useNavigate: () => (to) => log('go', String(to)), useLocation: () => ({ pathname: '/', search: '', hash: '' }), useParams: () => ({}) }}>
      <View style={{ backgroundColor: palette.background.default, minHeight: '100vh' as never }}><View testID="host" style={{ height, width }}>{children}</View></View>
    </NavigationProvider>
  );
}
function Drive({ props: given, height }: { props: Partial<NavigationMenuProps>; height?: number }): React.JSX.Element {
  const [p, set] = React.useState<Partial<NavigationMenuProps>>({});
  React.useEffect(() => { (window as never as Record<string, unknown>).__set = set; }, []);
  return <Page height={height}><NavigationMenu items={ITEMS} {...given} {...p} /></Page>;
}
const LOGO = <Text style={{ color: '#6366F1', fontSize: 20 }}>Mercado</Text>;
export const Vertical = { render: () => <Drive height={620} props={{ logo: LOGO, collapsible: true, collapseLabel: 'Recolher o menu', expandLabel: 'Abrir o menu', endContent: 'Sair da conta', showDividers: true }} /> };
export const Horizontal = { render: () => <Drive props={{ variant: 'horizontal', showDividers: true, endContent: 'Sair da conta' }} /> };
export const Mega = { render: () => <Drive props={{ variant: 'mega', items: MEGA, logo: LOGO }} /> };
export const Collapsed = { render: () => <Drive height={620} props={{ collapsed: true, logo: LOGO, collapsible: true, collapseLabel: 'Recolher', expandLabel: 'Abrir o menu' }} /> };
export const Minimal = { render: () => <Drive height={620} props={{ minimal: true, size: 'lg' }} /> };
