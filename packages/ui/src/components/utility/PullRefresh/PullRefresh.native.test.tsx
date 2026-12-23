import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { Platform, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_TABLE_FILTER_COPY } from '../../../pt-BR';
import { createUiTheme } from '../../../tokens/theme';
import { Popover } from '../../data-display/Popover/index.native';
import { Dialog } from '../../feedback/Dialog/index.native';
import { Modal } from '../../feedback/Modal/index.native';
import { StackedModal, StackedModalProvider } from '../../feedback/StackedModal/index.native';
import { UsableModal } from '../../feedback/UsableModal/index.native';
import { ToastHost } from '../../feedback/toast-host/ToastHost.native';
import { Select } from '../../form/Select/index.native';
import { AppFrame } from '../../layout/AppFrame/index.native';
import { Drawer } from '../../layout/Drawer/index.native';
import { Screen } from '../../layout/Screen/index.native';
import { ScrollArea } from '../../layout/ScrollArea/index.native';
import { Sidebar } from '../../layout/Sidebar/index.native';
import { TableFilter } from '../../layout/TableFilter/index.native';
import { DropdownMenu } from '../../navigation/DropdownMenu/index.native';
import { FixedLayer } from '../FixedLayer/index.native';
import { InfiniteScroll } from '../InfiniteScroll/index.native';
import { Portal, PortalHost } from '../Portal/index.native';
import { TopLayer } from '../TopLayer/index.native';
import { PullRefresh, PullRefreshIndicator, type PullRefreshProps } from './index.native';
import { LABELS, pullTracker, THRESHOLD } from './PullRefresh.fixtures';

/**
 * THE NATIVE `PullRefresh`. react-native-web's `RefreshControl` is a `View` that
 * drops `onRefresh`, so it is replaced by one that shows its props: these tests
 * say WHICH scroller got the control and what reaches the host. The pull itself
 * is the platform's, and is not tried here.
 *
 * react-native-web's `ScrollView` draws itself inside its control, as Android does.
 */
interface ControlProps {
  children?: React.ReactNode;
  enabled?: boolean;
  refreshing: boolean;
  onRefresh?: () => void;
  progressViewOffset?: number;
  tintColor?: string;
  colors?: string[];
  progressBackgroundColor?: string;
}
const control = vi.hoisted(() => ({ last: undefined as unknown }));

vi.mock('react-native', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-native')>()),
  RefreshControl: (props: ControlProps) => {
    control.last = props;
    return (
      <div data-testid="control">
        <button type="button" onClick={props.onRefresh}>
          pull
        </button>
        {props.children}
      </div>
    );
  },
}));

const theme = createUiTheme();
const controls = (): HTMLElement[] => screen.queryAllByTestId('control');
const given = (): ControlProps => control.last as ControlProps;

function Pull(props: Partial<PullRefreshProps>): React.JSX.Element {
  return (
    <PullRefresh refreshing={false} onRefresh={vi.fn()} labels={LABELS} tracker={pullTracker()} thresholdPx={THRESHOLD} canStart={() => true} {...props} />
  );
}

const windowOf = (width: number): void => {
  vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width, height: 800, scale: 1, fontScale: 1 });
};

const row = <Text>Mesa 4</Text>;
/** Loses its count when it is mounted again. */
function Counter(): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return <button type="button" onClick={() => setCount(count + 1)}>{`count ${count}`}</button>;
}
/** A scroller that takes the pull wherever it finds it. */
const probe = <ScrollArea regionLabel="Orders">{row}</ScrollArea>;

const noop = (): void => {};
const loadMore = { hasMore: false, loading: false, loadMore: noop, loadingText: 'Loading', endText: 'End' };

describe('PullRefresh (native)', () => {
  beforeEach(() => {
    control.last = undefined;
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['ScrollArea', <ScrollArea regionLabel="Orders" key="s">{row}</ScrollArea>],
    ['ScrollArea both ways', <ScrollArea regionLabel="Orders" key="b" orientation="both">{row}</ScrollArea>],
    ['Screen', <Screen key="n">{row}</Screen>],
    ['AppFrame.Main', <AppFrame.Main key="a">{row}</AppFrame.Main>],
    ['InfiniteScroll', <InfiniteScroll key="i" {...loadMore}>{row}</InfiniteScroll>],
  ])('hands one refresh control to %s, and its pull to the host', (_name, scroller) => {
    const onRefresh = vi.fn();
    render(<Pull onRefresh={onRefresh} offsetTop={24}>{scroller}</Pull>);
    expect(controls()).toHaveLength(1);
    expect(given()).toMatchObject({
      enabled: true,
      refreshing: false,
      progressViewOffset: 24,
      tintColor: theme.palette.text.secondary,
      colors: [theme.palette.primary.main],
      progressBackgroundColor: theme.palette.background.paper,
    });
    fireEvent.click(screen.getByText('pull'));
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Mesa 4')).toBeInTheDocument();
  });

  it.each([
    ['ScrollArea', <ScrollArea regionLabel="Orders" key="s">{row}</ScrollArea>],
    ['Screen', <Screen key="n">{row}</Screen>],
    ['AppFrame.Main', <AppFrame.Main key="a">{row}</AppFrame.Main>],
    ['InfiniteScroll', <InfiniteScroll key="i" {...loadMore}>{row}</InfiniteScroll>],
  ])('gives %s no control outside a PullRefresh', (_name, scroller) => {
    render(scroller);
    expect(controls()).toHaveLength(0);
  });

  it.each([
    ['a horizontal ScrollArea', (inner: React.ReactNode) => <ScrollArea regionLabel="Orders" orientation="horizontal">{inner}</ScrollArea>],
    ['a horizontal InfiniteScroll', (inner: React.ReactNode) => <InfiniteScroll {...loadMore} variant="horizontal">{inner}</InfiniteScroll>],
    ['a reverse InfiniteScroll', (inner: React.ReactNode) => <InfiniteScroll {...loadMore} variant="reverse">{inner}</InfiniteScroll>],
    ['a Screen that does not scroll', (inner: React.ReactNode) => <Screen scroll={false}>{inner}</Screen>],
  ])('goes through %s, untouched, to the scroller inside', (_name, wrap) => {
    const { rerender } = render(<Pull>{wrap(row)}</Pull>);
    expect(controls()).toHaveLength(0);
    rerender(<Pull>{wrap(probe)}</Pull>);
    expect(controls()).toHaveLength(1);
  });

  it('goes to the outermost scroller, and to each of two side by side', () => {
    const { rerender } = render(<Pull><Screen>{probe}</Screen></Pull>);
    expect(controls()).toHaveLength(1);
    rerender(<Pull>{probe}{probe}</Pull>);
    expect(controls()).toHaveLength(2);
  });

  it.each([['disabled', { disabled: true }], ['loading', { loading: true }]])('is kept, and not pulled, by a %s ScrollArea', (_name, state) => {
    render(<Pull refreshing><ScrollArea regionLabel="Orders" {...state}>{probe}</ScrollArea></Pull>);
    expect(controls()).toHaveLength(1);
    expect(given()).toMatchObject({ enabled: false, refreshing: true });
  });

  it("gives way to the Screen's own refreshControl, and still stops there", () => {
    render(<Pull><Screen scrollViewProps={{ refreshControl: <Text>own</Text> as never }}>{probe}</Screen></Pull>);
    expect(controls()).toHaveLength(0);
  });

  it('starts nothing while a refresh runs, and says that it runs', async () => {
    const onRefresh = vi.fn();
    const { rerender } = render(<Pull onRefresh={onRefresh} dataTestId="live">{probe}</Pull>);
    expect(screen.getByTestId('live')).toHaveTextContent('');
    rerender(<Pull onRefresh={onRefresh} dataTestId="live" refreshing>{probe}</Pull>);
    expect(given().refreshing).toBe(true);
    expect(await screen.findByText(LABELS.refreshing)).toBeInTheDocument();
    fireEvent.click(screen.getByText('pull'));
    expect(onRefresh).not.toHaveBeenCalled();
    rerender(<Pull onRefresh={onRefresh} dataTestId="live">{probe}</Pull>);
    expect(screen.getByTestId('live')).toHaveTextContent('');
  });

  describe.each(['android', 'ios'] as const)('on %s, turned off', (os) => {
    beforeEach(() => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os as never);
    });

    it.each([['enabled goes', { enabled: false }], ['onRefresh goes', { onRefresh: undefined }]])('draws and says nothing when %s', (_name, off) => {
      render(<Pull refreshing {...off}>{probe}</Pull>);
      expect(screen.queryAllByText(LABELS.refreshing)).toHaveLength(0);
      expect(controls()).toHaveLength(os === 'ios' ? 0 : 1);
      if (os === 'android') expect(given()).toMatchObject({ enabled: false, refreshing: false });
    });
  });

  it('keeps the state of what it holds when the pull is taken away on Android', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android' as never);
    const page = <Screen><Counter /></Screen>;
    const { rerender } = render(<Pull>{page}</Pull>);
    fireEvent.click(screen.getByText('count 0'));
    rerender(<Pull enabled={false}>{page}</Pull>);
    expect(screen.getByText('count 1')).toBeInTheDocument();
    rerender(<Pull onRefresh={undefined}>{page}</Pull>);
    expect(screen.getByText('count 1')).toBeInTheDocument();
    rerender(<Pull>{page}</Pull>);
    expect(screen.getByText('count 1')).toBeInTheDocument();
  });

  function Filters({ children = probe }: { children?: React.ReactNode }): React.JSX.Element {
    return (
      <TableFilter open onOpenChange={noop} copy={PT_BR_TABLE_FILTER_COPY}>
        <TableFilter.Panel onClearAll={noop}>{children}</TableFilter.Panel>
      </TableFilter>
    );
  }

  it('reaches a list in a Sidebar or a TableFilter that stands in the page', () => {
    windowOf(1280);
    const { rerender } = render(<Pull><Sidebar>{probe}</Sidebar></Pull>);
    expect(controls()).toHaveLength(1);
    rerender(<Pull><Filters /></Pull>);
    expect(controls()).toHaveLength(1);
  });

  it.each([
    ['Dialog', <Dialog key="d" open onClose={noop}>{probe}</Dialog>],
    ['Drawer', <Drawer key="w" open onClose={noop}>{probe}</Drawer>],
    ['Modal', <Modal key="m" open onClose={noop}>{probe}</Modal>],
    ['StackedModal', <StackedModalProvider key="k"><StackedModal open onClose={noop} navigationTitle="Mesa" backLabel="Back">{probe}</StackedModal></StackedModalProvider>],
    ['UsableModal', <UsableModal key="u" open onClose={noop} title="Mesa" closeLabel="Close" backLabel="Back">{probe}</UsableModal>],
    ['TopLayer', <TopLayer key="t" open onClose={noop} label="Mesa">{probe}</TopLayer>],
    ['DropdownMenu', <DropdownMenu key="n" open onClose={noop} trigger={<Text>Menu</Text>} items={[{ id: 'list', label: 'List', component: probe }]} />],
    ['Popover', <Popover key="p" open onClose={noop}>{probe}</Popover>],
    ['Popover that is a notice', <Popover key="o" nonModal open>{probe}</Popover>],
    ['Portal', <PortalHost key="h"><Portal>{probe}</Portal></PortalHost>],
    ['FixedLayer', <FixedLayer key="f">{probe}</FixedLayer>],
    ['toast', <ToastHost key="q" position="bottom-right">{probe}</ToastHost>],
  ])('does not reach a list in an open %s', async (_name, overlay) => {
    windowOf(390);
    render(<Pull>{overlay}</Pull>);
    expect(await screen.findByText('Mesa 4')).toBeInTheDocument();
    expect(controls()).toHaveLength(0);
  });

  /** The two pieces that are a layer only at times, drawn as one or as a part of the page. */
  const sometimesLayers: [string, (layer: boolean, held: React.ReactNode) => React.JSX.Element][] = [
    ['a Sidebar', (layer, held) => <Sidebar variant={layer ? 'floating' : 'fixed'}>{held}</Sidebar>],
    ['a TableFilter panel', (layer, held) => {
      windowOf(layer ? 390 : 800);
      return <Filters>{held}</Filters>;
    }],
  ];

  describe.each(sometimesLayers)('%s that turns into a layer and back', (_name, draw) => {
    it.each(['android', 'ios'] as const)('has no pull to take while it is one, on %s', (os) => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue(os as never);
      // On iOS a refresh that runs is announced by a call react-native-web has not got.
      render(<Pull refreshing={os === 'android'}>{draw(true, probe)}</Pull>);
      expect(screen.getByText('Mesa 4')).toBeInTheDocument();
      expect(controls()).toHaveLength(os === 'ios' ? 0 : 1);
      if (os === 'android') expect(given()).toMatchObject({ enabled: false, refreshing: false });
    });

    it('keeps the state of what a scroller in it holds, on Android', () => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android' as never);
      const held = <ScrollArea regionLabel="Orders"><Counter /></ScrollArea>;
      const { rerender } = render(<Pull>{draw(false, held)}</Pull>);
      expect(given().enabled).toBe(true);
      fireEvent.click(screen.getByText('count 0'));
      rerender(<Pull>{draw(true, held)}</Pull>);
      fireEvent.click(screen.getByText('count 1'));
      rerender(<Pull>{draw(false, held)}</Pull>);
      expect(screen.getByText('count 2')).toBeInTheDocument();
      expect(given().enabled).toBe(true);
    });

    it('gives no control outside a PullRefresh', () => {
      render(draw(true, probe));
      expect(controls()).toHaveLength(0);
    });
  });

  it('does not reach the list a Select opens', async () => {
    render(<Pull><Select options={[{ value: '4', label: 'Mesa 4' }]} /></Pull>);
    fireEvent.click(screen.getByRole('combobox'));
    expect(await screen.findByRole('option', { name: 'Mesa 4' })).toBeInTheDocument();
    expect(controls()).toHaveLength(0);
  });
});

describe('PullRefreshIndicator (native)', () => {
  const chip = (): HTMLElement => screen.getByTestId('chip');

  it('draws its phase: nothing at rest, an arrow, the arrow turned, a spinner', () => {
    const draw = (phase: 'idle' | 'pulling' | 'armed' | 'refreshing') => <PullRefreshIndicator phase={phase} status="" dataTestId="chip" />;
    const { rerender } = render(draw('idle'));
    expect(chip().querySelectorAll('svg')).toHaveLength(0);
    rerender(draw('pulling'));
    const arrow = chip().querySelector('svg');
    expect(arrow).not.toBeNull();
    expect(chip()).toHaveStyle({ backgroundColor: theme.palette.background.paper });
    rerender(draw('armed'));
    expect(chip().querySelector('path')?.getAttribute('stroke')).toBe(theme.palette.primary.main);
    rerender(draw('refreshing'));
    expect(chip().querySelector('[role="progressbar"]')).not.toBeNull();
  });

  it('says its status and stands where it is told, a CSS length aside', () => {
    const { rerender } = render(<PullRefreshIndicator phase="armed" status={LABELS.armed} offsetTop={30} zIndex={5} dataTestId="chip" />);
    act(() => {});
    expect(screen.getByText(LABELS.armed)).toBeInTheDocument();
    expect(chip()).toHaveStyle({ position: 'absolute', top: '30px', zIndex: '5' });
    rerender(<PullRefreshIndicator phase="armed" status="" offsetTop="calc(1px + 2px)" zIndex="auto" dataTestId="chip" />);
    expect(chip()).toHaveStyle({ top: '0px', zIndex: '1250' });
  });
});
