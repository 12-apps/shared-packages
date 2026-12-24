/** Which parts inside a native gradient Card stand on a paper of their own, and so on the page again (FUT-8028). */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Card } from './Card.native';
import { PT_BR_CAROUSEL_COPY, PT_BR_TABLE_FILTER_COPY } from '../../../pt-BR';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { AlertDialog } from '../../data-display/AlertDialog/index.native';
import { alertDialogLook } from '../../data-display/AlertDialog/AlertDialog.look.native';
import { Carousel } from '../../data-display/Carousel/index.native';
import { Popover } from '../../data-display/Popover/index.native';
import { StatCard } from '../../data-display/StatCard/index.native';
import { Table } from '../../data-display/Table/index.native';
import { SonnerToast } from '../../feedback/Sonner/SonnerToast.native';
import { Toast } from '../../feedback/Toast/Toast.native';
import { Menubar } from '../../form/Menubar/index.native';
import { AppHeader } from '../../navigation/AppHeader/index.native';
import { Breadcrumbs } from '../../navigation/Breadcrumbs/index.native';
import { NavigationMenu } from '../../navigation/NavigationMenu/index.native';
import { FixedLayer } from '../../utility/FixedLayer/index.native';
import { Accordion, AccordionDetails, AccordionSummary } from '../Accordion/index.native';
import { SettingsLayout } from '../SettingsLayout/index.native';
import { Sidebar } from '../Sidebar/index.native';
import { TableFilter } from '../TableFilter/index.native';

afterEach(() => { vi.restoreAllMocks(); });

const CRUMB_COPY = { showMore: 'm', moreItems: 'i' };
const none = (): void => undefined;
const rail = (variant: 'card' | 'divided') => (probe: React.ReactNode) => (
  <SettingsLayout title="s" railVariant={variant} groups={[{ id: 'g', label: 'g', items: [{ id: 'a', label: 'a', icon: probe }] }]} activeItemId="a">{null}</SettingsLayout>
);
const slide = (variant: 'cards' | 'default') => (probe: React.ReactNode) => <Carousel copy={PT_BR_CAROUSEL_COPY} variant={variant} items={[{ id: '1', content: <>{probe}</> }]} />;

const PAPERS: Record<string, (probe: React.ReactNode) => React.ReactNode> = {
  'an Accordion summary': (probe) => <Accordion><AccordionSummary><>{probe}</></AccordionSummary></Accordion>,
  'an Accordion region': (probe) => <Accordion defaultExpanded><AccordionSummary>s</AccordionSummary><AccordionDetails>{probe}</AccordionDetails></Accordion>,
  'a fixed Sidebar': (probe) => <Sidebar>{probe}</Sidebar>,
  'a floating Sidebar': (probe) => <Sidebar variant="floating">{probe}</Sidebar>,
  'a glass Sidebar': (probe) => <Sidebar variant="glass">{probe}</Sidebar>,
  'a card settings rail': rail('card'),
  'a cards slide': slide('cards'),
  'a TableFilter panel': (probe) => (
    <TableFilter open onOpenChange={none} copy={PT_BR_TABLE_FILTER_COPY}>
      <TableFilter.Layout><TableFilter.Panel onClearAll={none}>{probe}</TableFilter.Panel></TableFilter.Layout>
    </TableFilter>
  ),
  'an AlertDialog': (probe) => <AlertDialog open title="t">{probe}</AlertDialog>,
  'a Popover': (probe) => <Popover open anchorEl={null} nonModal>{probe}</Popover>,
  'a Toast': (probe) => <Toast id="t" message={<>{probe}</>} onClose={none} />,
  'a Sonner toast': (probe) => <SonnerToast toast={{ id: 't', title: <>{probe}</>, visible: true } as never} closable={false} onDismiss={none} />,
  'a painted FixedLayer': (probe) => <FixedLayer surface="paper">{probe}</FixedLayer>,
  'a StatCard': (probe) => <StatCard label="l" value="1" icon={probe} />,
  'elevated Breadcrumbs': (probe) => <Breadcrumbs variant="elevated" copy={CRUMB_COPY} items={[{ label: 'a', icon: probe }]} />,
  'an AppHeader': (probe) => <AppHeader actions={probe}>a</AppHeader>,
  'a Menubar': (probe) => <Menubar ariaLabel="m" items={[]} endContent={probe} />,
  'a NavigationMenu': (probe) => <NavigationMenu items={[]} endContent={probe} />,
};
const CLEAR: Record<string, (probe: React.ReactNode) => React.ReactNode> = {
  'a Table, whose rows paint nothing': (probe) => <Table emptyText="e" columns={[{ key: 'a', label: 'a', render: () => <>{probe}</> }] as never} data={[{ id: '1', a: 1 }] as never} />,
  'a transparent Menubar': (probe) => <Menubar ariaLabel="m" items={[]} transparent endContent={probe} />,
  'a minimal NavigationMenu': (probe) => <NavigationMenu items={[]} minimal endContent={probe} />,
  'a collapsible Sidebar': (probe) => <Sidebar variant="collapsible">{probe}</Sidebar>,
  'a divided settings rail': rail('divided'),
  'a plain slide': slide('default'),
  'an unpainted FixedLayer': (probe) => <FixedLayer>{probe}</FixedLayer>,
};

const PAGE = createUiTheme();
/** The theme read inside `part`, in a gradient Card. */
function themeIn(part: (probe: React.ReactNode) => React.ReactNode): UiTheme | undefined {
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 });
  const read = vi.fn<(theme: UiTheme) => void>();
  const Probe = () => { read(useUiTheme()); return null; };
  render(<UiThemeContext.Provider value={PAGE}><Card variant="gradient">{part(<Probe />)}</Card></UiThemeContext.Provider>);
  expect(read).toHaveBeenCalled();
  return read.mock.lastCall?.[0];
}

describe('papers in a native gradient Card (FUT-8028)', () => {
  it.each(Object.entries(PAPERS))('%s stands on the page, with exactly its palette', (_name, part) => {
    const inside = themeIn(part);
    expect(inside?.grounds).toBeUndefined();
    expect(inside?.palette).toBe(PAGE.palette);
  });

  it.each(Object.entries(CLEAR))('%s stands on the gradient', (_name, part) => {
    expect(themeIn(part)?.grounds?.length).toBeGreaterThan(0);
  });

  it('an AlertDialog written in it paints its own words as on the page', () => {
    themeIn((probe) => <AlertDialog open title="t" description="d">{probe}</AlertDialog>);
    expect(screen.getByRole('heading', { name: 't' })).toHaveStyle({ color: alertDialogLook(PAGE, 'default', false, false).title });
  });
});
