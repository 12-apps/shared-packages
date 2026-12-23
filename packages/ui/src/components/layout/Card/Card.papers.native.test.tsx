/** Which parts inside a native gradient Card stand on a paper of their own, and so on the page again (FUT-8028). */
import { render } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Card } from './Card.native';
import { PT_BR_CAROUSEL_COPY, PT_BR_TABLE_FILTER_COPY } from '../../../pt-BR';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { createUiTheme } from '../../../tokens/theme';
import { Carousel } from '../../data-display/Carousel/index.native';
import { Popover } from '../../data-display/Popover/index.native';
import { SonnerToast } from '../../feedback/Sonner/SonnerToast.native';
import { Toast } from '../../feedback/Toast/Toast.native';
import { FixedLayer } from '../../utility/FixedLayer/index.native';
import { Accordion, AccordionDetails, AccordionSummary } from '../Accordion/index.native';
import { SettingsLayout } from '../SettingsLayout/index.native';
import { Sidebar } from '../Sidebar/index.native';
import { TableFilter } from '../TableFilter/index.native';

afterEach(() => { vi.restoreAllMocks(); });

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
  'a Popover': (probe) => <Popover open anchorEl={null} nonModal>{probe}</Popover>,
  'a Toast': (probe) => <Toast id="t" message={<>{probe}</>} onClose={none} />,
  'a Sonner toast': (probe) => <SonnerToast toast={{ id: 't', title: <>{probe}</>, visible: true } as never} closable={false} onDismiss={none} />,
  'a painted FixedLayer': (probe) => <FixedLayer surface="paper">{probe}</FixedLayer>,
};
const CLEAR: Record<string, (probe: React.ReactNode) => React.ReactNode> = {
  'a collapsible Sidebar': (probe) => <Sidebar variant="collapsible">{probe}</Sidebar>,
  'a divided settings rail': rail('divided'),
  'a plain slide': slide('default'),
  'an unpainted FixedLayer': (probe) => <FixedLayer>{probe}</FixedLayer>,
};

/** The grounds read inside `part`, in a gradient Card. */
function groundsIn(part: (probe: React.ReactNode) => React.ReactNode): readonly string[] | undefined {
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 1280, height: 800, scale: 1, fontScale: 1 });
  const read = vi.fn<(grounds: readonly string[] | undefined) => void>();
  const Probe = () => { read(useUiTheme().grounds); return null; };
  render(<UiThemeContext.Provider value={createUiTheme()}><Card variant="gradient">{part(<Probe />)}</Card></UiThemeContext.Provider>);
  expect(read).toHaveBeenCalled();
  return read.mock.lastCall?.[0];
}

describe('papers in a native gradient Card (FUT-8028)', () => {
  it.each(Object.entries(PAPERS))('%s stands on the page', (_name, part) => {
    expect(groundsIn(part)).toBeUndefined();
  });

  it.each(Object.entries(CLEAR))('%s stands on the gradient', (_name, part) => {
    expect(groundsIn(part)?.length).toBeGreaterThan(0);
  });
});
