/**
 * Every other native control that is pressed, as the trigger of `HoverCard` and `InteractiveTooltip`:
 * its own press runs once. One that shows its press opens the layer; one that has a use of its own for it does not.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOut, type LaidOut } from './__tests__/laid-out';
import { HoverCard } from '../components/data-display/HoverCard/index.native';
import { InteractiveTooltip } from '../components/data-display/InteractiveTooltip/index.native';
import { Button } from '../components/form/Button/index.native';
import { HeaderButton } from '../components/form/HeaderButton/index.native';
import { Menubar } from '../components/form/Menubar/index.native';
import { Accordion, AccordionSummary } from '../components/layout/Accordion/index.native';
import { BoxButton } from '../components/layout/BoxButton/index.native';
import { BoxLink } from '../components/layout/BoxLink/index.native';
import { Card } from '../components/layout/Card/index.native';
import { RowButton } from '../components/layout/RowButton/index.native';
import { ContextMenu } from '../components/navigation/ContextMenu/index.native';
import { DropdownMenu } from '../components/navigation/DropdownMenu/index.native';
import { Link, NavigationProvider, type NavigationBinding } from '../components/navigation/Link/index.native';
import { Pagination } from '../components/navigation/Pagination/index.native';
import { Tabs } from '../components/navigation/Tabs/index.native';
import { Text } from '../components/typography/Text/index.native';
import { SocialLoginButton } from '../social-login-button/index.native';

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

const PIECES: [name: string, draw: (child: React.ReactElement) => React.ReactElement][] = [
  ['HoverCard', (child) => <HoverCard testID="tip" loadingText="Carregando" trigger={child}>Dois pedidos</HoverCard>],
  ['InteractiveTooltip', (child) => <InteractiveTooltip testID="tip" hoverContent="95%" pinnedContent="Dois pedidos">{child}</InteractiveTooltip>],
];

// eslint-disable-next-line test-flakiness/no-element-removal-check -- it tells open from closed; a press is answered inside act.
const isOpen = (): boolean => screen.queryByTestId('tip-layer') !== null;

const binding: NavigationBinding = {
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
};

type Press = () => void;
const SHOWN: [name: string, draw: (press: Press) => React.ReactElement][] = [
  ['Button', (press) => <Button onClick={press}>Mesa</Button>],
  ['HeaderButton', (press) => <HeaderButton text="Mesa" icon={null} onClick={press} />],
  ['BoxButton', (press) => <BoxButton onClick={press}><Text>Mesa</Text></BoxButton>],
  ['BoxLink', (press) => <BoxLink href="#mesa" onClick={press}><Text>Mesa</Text></BoxLink>],
  ['Link', (press) => <Link to="/mesa" onClick={press}>Mesa</Link>],
  ['RowButton', (press) => <RowButton aria-label="Mesa" onClick={press}><Text>Mesa</Text></RowButton>],
  ['Card', (press) => <Card onClick={press}><Text>Mesa</Text></Card>],
  ['SocialLoginButton', (press) => <SocialLoginButton provider="google" onClick={press} />],
];

describe.each(PIECES)('%s (native), round a control that shows its press', (_piece, draw) => {
  it.each(SHOWN)('opens beside the press of %s, once', (_name, control) => {
    const press = vi.fn();
    render(<NavigationProvider binding={binding}>{draw(control(press))}</NavigationProvider>);
    // The narrow HeaderButton draws its icon alone, so it is found by its name.
    fireEvent.click(screen.queryByText(/Mesa|Google/) ?? screen.getByLabelText('Mesa'));
    expect(press).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(true);
  });
});

const ITEMS = [{ id: 'a', label: 'Mesa', content: null }, { id: 'b', label: 'Conta', content: null }];
const KEPT: [name: string, draw: (press: Press) => React.ReactElement, on: string][] = [
  ['Tabs', (press) => <Tabs closeTabLabel="Fechar" items={ITEMS} value="a" onChange={press} />, 'Conta'],
  ['Pagination', (press) => <Pagination pageSizeLabel="Por página" page={1} count={3} onChange={press} />, '2'],
  ['Accordion', (press) => <Accordion onChange={press}><AccordionSummary>Conta</AccordionSummary></Accordion>, 'Conta'],
  ['Menubar', (press) => <Menubar ariaLabel="Menu" items={[{ id: 'a', label: 'Conta', action: press }]} />, 'Conta'],
  ['DropdownMenu', (press) => <DropdownMenu onOpen={press} trigger={<Button>Conta</Button>} items={[{ id: 'a', label: 'Pix' }]} />, 'Conta'],
];

describe.each(PIECES)('%s (native), round a control with a use of its own for the press', (_piece, draw) => {
  it.each(KEPT)('leaves %s its press, once, and opens nothing', (_name, control, on) => {
    const press = vi.fn();
    render(draw(control(press)));
    fireEvent.click(screen.getByText(on));
    expect(press).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  it('leaves a ContextMenu its long press', () => {
    const open = vi.fn();
    render(draw(<ContextMenu onOpen={open} openLabel="Opções" items={[{ id: 'a', label: 'Pix' }]}><Text>Conta</Text></ContextMenu>));
    fireEvent.contextMenu(screen.getByText('Conta'));
    expect(open).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });
});
