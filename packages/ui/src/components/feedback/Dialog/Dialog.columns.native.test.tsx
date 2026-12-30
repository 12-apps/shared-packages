import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Dimensions, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext, type EdgeInsets } from 'react-native-safe-area-context';
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { DIALOG_PULSE } from './Dialog.metrics';
import { Dialog } from './Dialog.native';
import { DIALOG_COLUMN } from './Dialog.placement.metrics';
import { placeByWidth, type DialogPlacementOptions } from './Dialog.placement.native';
import { DialogActions, DialogContent, DialogHeader } from './DialogParts.native';
import { phone } from '../../../__tests__/soft-keyboard';
import { Box as LibraryBox } from '../../layout/Box/Box.native';
import { Stack } from '../../layout/Stack/Stack.native';

/** react-native-web reads the window from `documentElement`, which jsdom leaves at 0. */
function setWindow(width: number, height: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  Object.defineProperty(document.documentElement, 'clientHeight', { configurable: true, value: height });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

afterEach(() => {
  setWindow(0, 0);
});

const ring = vi.hoisted(() => vi.fn<(props: object) => null>(() => null));
vi.mock('../../../platform/pulse-ring.native', () => ({ PulseRing: ring }));

const COLUMNS = { media: 340, wideMedia: 440, content: 420 };
const LANDSCAPE: EdgeInsets = { top: 0, bottom: 21, left: 59, right: 59 };

const Box = ({ id, name }: { id: string; name?: keyof typeof DIALOG_COLUMN }) => (
  <View testID={id} {...(name ? DIALOG_COLUMN[name] : null)} />
);

const WrappedFooter = () => (
  <DialogActions testID="actions">
    <View />
  </DialogActions>
);

/** The named children as the caller writes them: the column name is a prop of the direct child. */
const columnChildren = [
  <View key="close" testID="close" {...DIALOG_COLUMN.close} />,
  <View key="media" testID="media" {...DIALOG_COLUMN.media} />,
  <View key="content" testID="content" {...DIALOG_COLUMN.content} />,
  <Box key="message" id="message" />,
  <DialogActions key="actions" testID="actions">
    <View />
  </DialogActions>,
];

const dialog = (options: DialogPlacementOptions, insets: EdgeInsets | null = null) => (
  <SafeAreaInsetsContext.Provider value={insets}>
    <Dialog open showCloseButton={false} dataTestId="d" placement={placeByWidth(options)}>
      {columnChildren}
    </Dialog>
  </SafeAreaInsetsContext.Provider>
);

const styleOf = (id: string) => getComputedStyle(screen.getByTestId(id));
/** The style around a named child. */
const around = (id: string) => getComputedStyle(screen.getByTestId(id).parentElement!);

function drawnAt(width: number, options: DialogPlacementOptions, insets: EdgeInsets | null = null) {
  setWindow(width, 800);
  return render(dialog(options, insets));
}

describe('Dialog columns (native)', () => {
  it('keeps the content column clear at the end and lays it there', () => {
    drawnAt(900, { columns: COLUMNS });
    expect(styleOf('d')).toMatchObject({ width: '760px', paddingRight: '420px' });
    expect(around('content')).toMatchObject({ position: 'absolute', top: '0px', bottom: '0px', right: '0px', width: '420px' });
    expect(around('media')).toMatchObject({ flexGrow: '1', flexShrink: '1', minHeight: '0px' });
    expect(around('close')).toMatchObject({ position: 'absolute', top: '12px', right: '12px', zIndex: '6' });
    expect(screen.getByTestId('message').parentElement).toBe(screen.getByTestId('d'));
    expect(screen.getByTestId('actions').parentElement).toBe(screen.getByTestId('d'));
  });

  it.each([
    [1535, '760px'],
    [1536, '860px'],
  ])('is %s wide at %idp', (width, wide) => {
    drawnAt(width, { columns: COLUMNS });
    expect(styleOf('d').width).toBe(wide);
  });

  it('keeps the media width past 1536dp with no wide one', () => {
    drawnAt(1920, { columns: { media: 300, content: 400 } });
    expect(styleOf('d').width).toBe('700px');
  });

  it('takes the end width over the sum of the columns', () => {
    drawnAt(1280, { columns: COLUMNS, endWidth: 900 });
    expect(styleOf('d').width).toBe('900px');
  });

  it('leaves the children in one column under 900dp', () => {
    drawnAt(899, { columns: COLUMNS });
    expect(styleOf('d')).toMatchObject({ width: '100%', paddingRight: '0px' });
    expect(around('content')).toMatchObject({ position: 'relative', flexGrow: '1', flexShrink: '1' });
    expect(around('media')).toMatchObject({ flexGrow: '0', flexShrink: '1' });
    expect(around('close').position).toBe('relative');
  });

  it('keeps both columns and the close button clear of a side and a foot inset', () => {
    drawnAt(932, { columns: COLUMNS }, LANDSCAPE);
    expect(styleOf('d')).toMatchObject({ width: '819px', paddingRight: '479px', paddingBottom: '21px' });
    expect(around('content')).toMatchObject({ right: '59px', bottom: '21px', width: '420px' });
    expect(around('close')).toMatchObject({ right: '71px', top: '12px' });
  });

  it('does not remount a child when the window crosses 900dp', () => {
    drawnAt(899, { columns: COLUMNS });
    const before = [screen.getByTestId('content'), screen.getByTestId('media'), screen.getByTestId('actions')];
    setWindow(900, 800);
    expect([screen.getByTestId('content'), screen.getByTestId('media'), screen.getByTestId('actions')]).toEqual(before);
    expect(around('content').position).toBe('absolute');
  });

  it('wraps nothing without the option, whatever the children are named', () => {
    drawnAt(1280, {});
    expect(screen.getByTestId('media').parentElement).toBe(screen.getByTestId('d'));
  });

  it('draws a loose string child as text, where it stands', () => {
    setWindow(900, 800);
    render(
      <Dialog open showCloseButton={false} dataTestId="d" placement={placeByWidth({ columns: COLUMNS })}>
        loose words
      </Dialog>,
    );
    const text = screen.getByText('loose words');
    expect(text).not.toBe(screen.getByTestId('d'));
    expect(text.parentElement).toBe(screen.getByTestId('d'));
  });

  it('hands the pulse ring its spread, duration, fade and alpha', () => {
    render(
      <Dialog open pulse showCloseButton={false} dataTestId="d" placement={placeByWidth({ columns: COLUMNS })}>
        {columnChildren}
      </Dialog>,
    );
    expect(ring.mock.lastCall?.[0]).toMatchObject({
      spread: DIALOG_PULSE.spread,
      durationMs: DIALOG_PULSE.durationMs,
      fadeAt: DIALOG_PULSE.fadeAt,
      opacity: DIALOG_PULSE.alpha,
    });
  });

  it('adds no padded body around columns that hold no slot', () => {
    setWindow(1280, 800);
    render(
      <Dialog open dataTestId="d" placement={placeByWidth({ columns: COLUMNS })}>
        <View testID="media" {...DIALOG_COLUMN.media} />
      </Dialog>,
    );
    expect(screen.getByTestId('media').parentElement!.parentElement).toBe(screen.getByTestId('d'));
  });

  it('places the columns a fragment groups', () => {
    setWindow(1280, 800);
    render(
      <Dialog open showCloseButton={false} dataTestId="d" placement={placeByWidth({ columns: COLUMNS })}>
        <>
          <View testID="media" {...DIALOG_COLUMN.media} />
          <>
            <View testID="content" {...DIALOG_COLUMN.content} />
            loose words
          </>
        </>
      </Dialog>,
    );
    expect(around('content')).toMatchObject({ position: 'absolute', width: '420px' });
    expect(around('media')).toMatchObject({ flexGrow: '1' });
    expect(screen.getByText('loose words')).not.toBe(screen.getByTestId('d'));
  });

  it('with the keyboard up, takes the content column to the foot of what is left', async () => {
    const device = phone();
    onTestFinished(() => device.undo());
    // The phone's keyboard, under a window wide enough for the columns.
    vi.mocked(Dimensions.get).mockReturnValue({ width: 1280, height: 844, scale: 1, fontScale: 1 });
    drawnAt(1280, { columns: COLUMNS }, LANDSCAPE);
    const overlay = screen.getByTestId('d').parentElement as HTMLElement;
    await device.layOut(overlay, { height: 844 });
    expect(around('content').bottom).toBe('21px');
    device.showKeyboard();
    await waitFor(() => expect(around('content').bottom).toBe('0px'));
  });
});

describe('Dialog footerHidden (native)', () => {
  it.each([
    [389, 'none'],
    [899, 'none'],
    [900, 'flex'],
  ])('at %idp shows the footer as %s, still mounted', (width, display) => {
    drawnAt(width, { footerHidden: true });
    expect(styleOf('actions').display).toBe(display);
  });

  it('shows the footer without the option', () => {
    drawnAt(390, { footerHidden: false });
    expect(styleOf('actions').display).toBe('flex');
  });

  const Row = ({ id }: { id: string }) => (
    <View>
      <DialogActions testID={id}>
        <View />
      </DialogActions>
    </View>
  );

  it('leaves shown a row nested in a content slot, a named column or the caller\'s own box', () => {
    setWindow(390, 800);
    render(
      <Dialog open showCloseButton={false} placement={placeByWidth({ footerHidden: true, columns: COLUMNS })}>
        <DialogContent>
          <Row id="in-content" />
        </DialogContent>
        <View {...DIALOG_COLUMN.media}>
          <Row id="in-column" />
        </View>
        <>
          <View>
            <DialogActions testID="in-box">
              <View />
            </DialogActions>
          </View>
        </>
        <WrappedFooter />
      </Dialog>,
    );
    expect(['in-content', 'in-column', 'in-box'].map((id) => styleOf(id).display)).toEqual(['flex', 'flex', 'flex']);
    expect(styleOf('actions').display).toBe('none');
  });

  it('with no columns, keeps a box\'s own row beside its words and folds a footer a fragment groups', () => {
    setWindow(390, 800);
    render(
      <Dialog open showCloseButton={false} placement={placeByWidth({ footerHidden: true })}>
        <View>
          <Text>row words</Text>
          <DialogActions testID="in-box">
            <View />
          </DialogActions>
        </View>
        <>
          <DialogActions testID="grouped">
            <View />
          </DialogActions>
        </>
      </Dialog>,
    );
    expect([styleOf('in-box').display, styleOf('grouped').display]).toEqual(['flex', 'none']);
  });

  it('draws loose words as text in a body with a fold', () => {
    setWindow(390, 800);
    render(
      <Dialog open showCloseButton={false} placement={placeByWidth({ footerHidden: true })}>
        loose words
      </Dialog>,
    );
    expect(screen.getByText('loose words').className).toContain('css-text');
  });

  it('folds a footer a component renders, and not the footer of a dialog drawn inside', () => {
    setWindow(390, 800);
    render(
      <Dialog open placement={placeByWidth({ footerHidden: true })}>
        <DialogContent>
          <Dialog open>
            <DialogActions testID="inner">
              <View />
            </DialogActions>
          </Dialog>
        </DialogContent>
        <WrappedFooter />
      </Dialog>,
    );
    expect(styleOf('actions').display).toBe('none');
    expect(styleOf('inner').display).toBe('flex');
  });
});

const Pass = ({ children }: { children: React.ReactNode }) => <>{children}</>;
const Form = React.createContext('form');

const footer = (testID: string) => (
  <DialogActions testID={testID}>
    <View />
  </DialogActions>
);

describe.each([
  ['no columns', {}],
  ['columns', { columns: COLUMNS }],
])('Dialog footerHidden with %s: what counts as a box (native)', (_name, options) => {
  const draw = (children: React.ReactNode) => {
    setWindow(390, 800);
    render(
      <Dialog open showCloseButton={false} placement={placeByWidth({ footerHidden: true, ...options })}>
        {children}
      </Dialog>,
    );
  };

  it('folds a footer inside a context provider and inside a component returning its children', () => {
    draw(
      <>
        <Form.Provider value="x">
          <DialogContent>words</DialogContent>
          {footer('provided')}
        </Form.Provider>
        <Pass>{footer('passed')}</Pass>
      </>,
    );
    expect([styleOf('provided').display, styleOf('passed').display]).toEqual(['none', 'none']);
  });

  it.each([
    ['a View', View],
    ['a ScrollView', ScrollView],
    ["the library's Box", LibraryBox],
    ["the library's Stack", Stack],
    ['a DialogHeader', DialogHeader],
  ] as [string, React.ComponentType<{ children: React.ReactNode }>][])('leaves shown a row beside words in %s', (_box, Holder) => {
    draw(
      <Holder>
        <Text>row words</Text>
        {footer('held')}
      </Holder>,
    );
    expect(styleOf('held').display).toBe('flex');
  });
});

describe.each([
  ['no columns', 390, {}],
  ['no columns', 1280, {}],
  ['columns', 390, { columns: COLUMNS }],
  ['columns', 1280, { columns: COLUMNS }],
])('Dialog footerHidden toggled with %s at %idp (native)', (_name, width, options) => {
  it('remounts nothing and keeps what each child holds', () => {
    setWindow(width, 800);
    const mounts: string[] = [];
    const Kept = ({ id }: { id: string }) => {
      const [presses, setPresses] = React.useState(0);
      React.useEffect(() => {
        mounts.push(id);
      }, [id]);
      return (
        <Text testID={id} onPress={() => setPresses(presses + 1)}>
          {presses}
        </Text>
      );
    };
    const ids = ['in-view', 'in-content', 'in-actions', 'in-fragment', 'bare'];
    const toggled = (footerHidden: boolean | undefined) => (
      <Dialog open showCloseButton={false} placement={placeByWidth({ ...options, footerHidden })}>
        <View>
          <Kept id="in-view" />
        </View>
        <DialogContent>
          <Kept id="in-content" />
        </DialogContent>
        <DialogActions>
          <Kept id="in-actions" />
        </DialogActions>
        <>
          <Kept id="in-fragment" />
        </>
        <Kept id="bare" />
      </Dialog>
    );
    const view = render(toggled(undefined));
    for (const id of ids) fireEvent.click(screen.getByTestId(id));
    for (const footerHidden of [false, true, false, undefined]) view.rerender(toggled(footerHidden));
    expect(mounts.sort()).toEqual([...ids].sort());
    expect(ids.map((id) => screen.getByTestId(id).textContent)).toEqual(ids.map(() => '1'));
  });
});

/** Three children that keep a count, and the mounts they report: one set for each test. */
function counting() {
  const mounts: string[] = [];
  const Kept = ({ id }: { id: string }) => {
    const [presses, setPresses] = React.useState(0);
    React.useEffect(() => {
      mounts.push(id);
    }, [id]);
    return (
      <Text testID={id} onPress={() => setPresses(presses + 1)}>
        {presses}
      </Text>
    );
  };
  const ids = ['in-view', 'in-content', 'bare'];
  const body = [
    <View key="view">
      <Kept id="in-view" />
    </View>,
    <DialogContent key="content">
      <Kept id="in-content" />
    </DialogContent>,
    <Kept key="bare" id="bare" />,
  ];
  return { mounts, ids, body };
}

describe('Dialog placement switched on and off (native)', () => {
  it('keeps what each child holds when the window takes the placement off and on', () => {
    const { mounts, ids, body } = counting();
    const UnderPhone = () => {
      const { width } = useWindowDimensions();
      return (
        <Dialog open showCloseButton={false} placement={width >= 900 ? undefined : placeByWidth()}>
          {body}
        </Dialog>
      );
    };
    setWindow(1280, 800);
    render(<UnderPhone />);
    for (const id of ids) fireEvent.click(screen.getByTestId(id));
    setWindow(390, 800);
    setWindow(1280, 800);
    expect(mounts.sort()).toEqual([...ids].sort());
    expect(ids.map((id) => screen.getByTestId(id).textContent)).toEqual(ids.map(() => '1'));
  });

  it('leaves the children of a dialog with no placement as written, so a footer fold arriving remounts them', () => {
    const { mounts, body } = counting();
    setWindow(390, 800);
    const drawn = (placement: ReturnType<typeof placeByWidth> | undefined) => (
      <Dialog open showCloseButton={false} placement={placement}>
        {body}
      </Dialog>
    );
    const view = render(drawn(undefined));
    view.rerender(drawn(placeByWidth({ footerHidden: false })));
    expect(mounts.filter((id) => id === 'bare')).toHaveLength(2);
  });

  it('opens a fragment: its footer folds and a row in its View stays', () => {
    setWindow(390, 800);
    render(
      <Dialog open showCloseButton={false} placement={placeByWidth({ footerHidden: true })}>
        <>
          <View>
            <Text>row words</Text>
            <DialogActions testID="in-box">
              <View />
            </DialogActions>
          </View>
          <DialogActions testID="grouped">
            <View />
          </DialogActions>
        </>
      </Dialog>,
    );
    expect([styleOf('in-box').display, styleOf('grouped').display]).toEqual(['flex', 'none']);
  });
});
