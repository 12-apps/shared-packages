import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Platform, Pressable, Text, View } from 'react-native';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { Box } from './Box.native';
import { ContainerScope } from './box-container.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { Text as Words } from '../../typography/Text/Text.native';
import { Stack } from '../Stack/Stack.native';

/** `hover`, `divided`, `share` and `hideWhenEmpty`, native half. The web half is `Box.group.test.tsx`. */

const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
const Nothing = (): null => null;
const Item = ({ id }: { id: string }): React.JSX.Element => <Text testID={id}>{id}</Text>;

/** The drawn children of the box in order: a child by its test id, a rule (which has none) as `|`. */
const line = (id = 'box'): string =>
  Array.from(screen.getByTestId(id).children)
    .filter((node) => getComputedStyle(node).display !== 'none')
    .map((node) => node.getAttribute('data-testid') ?? '|')
    .join(' ');
const rules = (id = 'box'): CSSStyleDeclaration[] =>
  Array.from(screen.getByTestId(id).children).filter((node) => !node.hasAttribute('data-testid')).map((node) => getComputedStyle(node));

/** jsdom has no `PointerEvent`: without one, `pointerType` never reaches the handler. React hears an enter as an over from outside, a leave as an out. */
const point = (type: 'pointerover' | 'pointerout', pointerType: string): void => {
  const event = Object.assign(new MouseEvent(type, { bubbles: true, relatedTarget: document.body }), { pointerType });
  fireEvent(screen.getByTestId('box'), event);
};

/** A React Native whose views do not say what stands beside them. */
const withoutTree = (): void => {
  const none = { get: () => undefined, configurable: true };
  for (const name of ['parentElement', 'childElementCount', 'previousElementSibling', 'nextElementSibling']) {
    const owner = name === 'parentElement' ? Node.prototype : Element.prototype;
    const own = Object.getOwnPropertyDescriptor(owner, name) ?? {};
    Object.defineProperty(owner, name, none);
    onTestFinished(() => void Object.defineProperty(owner, name, own));
  }
};

describe('Box (native): hover', () => {
  const Word = ({ id }: { id: string }): React.JSX.Element => <Words testID={id} color="primary" ink="onFill">{id}</Words>;
  const box = <Box bg="paper" bordered borderColor="divider" hover={{ bg: 'primary', borderColor: 'primary' }} dataTestId="box"><Word id="a" /></Box>;

  it('is drawn while a mouse is over the box, and no longer', () => {
    // A brand that takes white words: on the default one the ink is dark on the fill and on the page alike.
    render(
      <UiProvider theme={createUiTheme({ palette: { primary: '#1d4ed8' } })}>
        {box}<Box bg="primary" bordered borderColor="primary" dataTestId="lit"><Word id="b" /></Box>
      </UiProvider>,
    );
    const before = styleOf('box').backgroundColor;
    const word = styleOf('a').color;
    point('pointerover', 'mouse');
    expect(styleOf('box').backgroundColor).toBe(styleOf('lit').backgroundColor);
    expect(styleOf('box').borderTopColor).toBe(styleOf('lit').borderTopColor);
    expect(styleOf('a').color).toBe(styleOf('b').color);
    expect(styleOf('a').color).not.toBe(word);
    point('pointerout', 'mouse');
    expect(styleOf('box').backgroundColor).toBe(before);
  });

  it('a pen turns it on, as a mouse does', () => {
    render(box);
    const before = styleOf('box').backgroundColor;
    point('pointerover', 'pen');
    expect(styleOf('box').backgroundColor).not.toBe(before);
    point('pointerout', 'pen');
    expect(styleOf('box').backgroundColor).toBe(before);
  });

  it('a touch never turns it on', () => {
    render(box);
    const before = styleOf('box').backgroundColor;
    point('pointerover', 'touch');
    expect(styleOf('box').backgroundColor).toBe(before);
  });

  it('leaves the caller\'s own handlers called', () => {
    const enter = vi.fn();
    const leave = vi.fn();
    render(<Box hover={{ bg: 'hover' }} onPointerEnter={enter} onPointerLeave={leave} dataTestId="box" />);
    point('pointerover', 'mouse');
    point('pointerout', 'mouse');
    expect([enter.mock.calls.length, leave.mock.calls.length]).toEqual([1, 1]);
  });
});

describe('Box (native): divided', () => {
  it.each([['Box', Box], ['Stack', Stack]] as const)('%s: a rule between two children, none at the ends', (_name, Tag) => {
    render(<Tag divided direction="column" dataTestId="box"><Item id="a" /><><Item id="b" /><Item id="c" /></></Tag>);
    expect(line()).toBe('a | b | c');
    expect(rules()[0]?.height).toBe('1px');
  });

  it.each(['light', 'dark'] as const)('the rule is the divider of the theme, %s', (mode) => {
    const theme = createUiTheme({ mode });
    render(<UiProvider theme={theme}><Box divided dataTestId="box"><Item id="a" /><Item id="b" /></Box><View testID="ink" style={{ backgroundColor: theme.palette.divider }} /></UiProvider>);
    expect(rules()[0]?.backgroundColor).toBe(styleOf('ink').backgroundColor);
  });

  it.each([['nothing but look', {}], ['a view of its own', { dataTestId: 'none' }]])('a `flow="none"` child with %s is one with no box: nothing is ruled in it, and the child after it is', (_name, props) => {
    render(<Box divided dataTestId="box"><Item id="a" /><Box flow="none" {...props}><Item id="b" /><Item id="d" /></Box><Item id="c" /></Box>);
    expect(line()).toBe('dataTestId' in props ? 'a none | c' : 'a b d | c');
  });

  it('turning it on and off, and `share`, keeps the children mounted', () => {
    const list = (on: boolean): React.JSX.Element => <Box divided={on} share={on ? 'equal' : undefined} dataTestId="box"><Item id="a" /><Item id="b" /></Box>;
    const { rerender } = render(list(false));
    const child = screen.getByTestId('b');
    expect(screen.getByTestId('box').childElementCount).toBe(2);
    rerender(list(true));
    expect([line(), screen.getByTestId('b') === child]).toEqual(['a | b', true]);
    rerender(list(false));
    expect([line(), screen.getByTestId('b') === child]).toEqual(['a b', true]);
  });

  it('a child that draws nothing gets no rule, wherever it is', () => {
    render(
      <Box divided direction="column" dataTestId="box">
        <Nothing /><Item id="a" /><Nothing /><Nothing /><Item id="b" />{false}
        <Box hideWhenEmpty dataTestId="empty" /><Item id="c" /><Nothing />
      </Box>,
    );
    expect(line()).toBe('a | b | c');
  });

  it('nothing drawn before the first child leaves no rule there, however many they are', () => {
    render(<Box divided dataTestId="box"><Nothing /><Nothing /><Nothing /><Item id="a" /><Item id="b" /></Box>);
    expect(line()).toBe('a | b');
  });

  it('an empty box that does not hide is a child like any other', () => {
    render(<Box divided dataTestId="box"><Item id="a" /><Box dataTestId="spacer" /></Box>);
    expect(line()).toBe('a | spacer');
  });

  it('is between the children where a view cannot be asked what is beside it', () => {
    withoutTree();
    render(<Box divided dataTestId="box"><Box hideWhenEmpty dataTestId="empty" /><Item id="a" /><Item id="b" /></Box>);
    expect(line()).toBe('a | b');
  });

  it('a child that starts drawing gets its rule', () => {
    const list = (on: boolean): React.JSX.Element => <Box divided direction="column" dataTestId="box"><Item id="a" />{on ? <Item id="b" /> : <Nothing />}</Box>;
    const { rerender } = render(list(false));
    expect(line()).toBe('a');
    rerender(list(true));
    expect(line()).toBe('a | b');
  });

  it.each([
    ['column', 'height', 'margin-bottom'],
    ['column-reverse', 'height', 'margin-top'],
    ['row', 'width', 'margin-right'],
    ['row-reverse', 'width', 'margin-left'],
  ] as const)('%s: the rule touches the child after it', (direction, size, side) => {
    render(<Box divided direction={direction} gap={2} dataTestId="box"><Item id="a" /><Item id="b" /></Box>);
    const [rule] = rules();
    expect(rule?.getPropertyValue(size)).toBe('1px');
    expect(rule?.getPropertyValue(side)).toBe('-16px');
  });

  it.each([['column', 'margin-bottom', '-8px'], ['row', 'margin-right', '-24px']] as const)('%s: takes back the gap of its own direction', (direction, side, gap) => {
    render(<Box divided direction={direction} gap={2} rowGap={1} columnGap={3} dataTestId="box"><Item id="a" /><Item id="b" /></Box>);
    expect(rules()[0]?.getPropertyValue(side)).toBe(gap);
  });

  it('turns with the direction `below` gives, and leaves out a child `below` hides', () => {
    render(
      <ContainerScope name="list" width={300}>
        <Box divided direction="row" below={{ width: 600, direction: 'column' }} dataTestId="box">
          <Item id="a" /><Box below={{ width: 600, hidden: true }} dataTestId="gone" /><Item id="b" />
        </Box>
      </ContainerScope>,
    );
    expect(line()).toBe('a | b');
    expect(rules()[0]?.height).toBe('1px');
  });
});

describe('Box (native): share', () => {
  it('equal gives every child the same basis and lets it shrink, over its own', () => {
    render(<Box direction="row" share="equal" dataTestId="box"><Box grow={3} dataTestId="a" /><View testID="b" style={{ flexGrow: 2 }} /><Text testID="c">c</Text></Box>);
    for (const id of ['a', 'b', 'c']) {
      const { flexGrow, flexShrink, flexBasis, minWidth } = styleOf(id);
      expect([flexGrow, flexShrink, flexBasis, minWidth]).toEqual(['1', '1', '0%', '0px']);
    }
  });

  it.each([['equal', '0%'], ['natural', 'auto']] as const)('%s wins over a child\'s own `flex`', (share, basis) => {
    render(<Box direction="row" share={share}><Box flex={3} dataTestId="a" /><View testID="b" style={{ flex: 2 }} /></Box>);
    for (const id of ['a', 'b']) expect([styleOf(id).flexGrow, styleOf(id).flexShrink, styleOf(id).flexBasis]).toEqual(['1', '1', basis]);
  });

  it('natural starts from each child\'s own width', () => {
    render(<Box direction="row" share="natural" dataTestId="box"><Box dataTestId="a" /></Box>);
    const { flexGrow, flexShrink, flexBasis } = styleOf('a');
    expect([flexGrow, flexShrink, flexBasis]).toEqual(['1', '1', 'auto']);
  });

  it.each(['column', 'row'] as const)('equal in a %s: a child has no least size but its own', (direction) => {
    render(<Box direction={direction} share="equal"><Box dataTestId="a" /><Box minHeight={44} dataTestId="b" /></Box>);
    expect([styleOf('a').minWidth, styleOf('a').minHeight, styleOf('b').minHeight]).toEqual(['0px', '0px', '44px']);
  });

  it('does not reach the children of a `flow="none"` child, which keeps no view for it', () => {
    render(<Box direction="row" share="equal" dataTestId="box"><Box flow="none"><Box dataTestId="a" /></Box><Box dataTestId="b" /></Box>);
    expect([line(), styleOf('a').flexGrow === '1', styleOf('b').flexGrow]).toEqual(['a b', false, '1']);
  });

  it('keeps the style function of a pressable', () => {
    render(<Box direction="row" share="equal"><Pressable testID="a" style={() => ({ opacity: 0.5 })} /></Box>);
    expect([styleOf('a').opacity, styleOf('a').flexGrow]).toEqual(['0.5', '1']);
  });
});

describe('Box (native): hideWhenEmpty', () => {
  it.each([
    ['no children', null],
    ['nothing but false and empty fragments', [false, <React.Fragment key="f" />]],
    ['a component that renders nothing', <Nothing key="n" />],
  ])('is out of the layout with %s', (_name, children) => {
    render(<Box hideWhenEmpty p={2} dataTestId="box">{children}</Box>);
    expect(styleOf('box').display).toBe('none');
  });

  it('is out of the layout where a view cannot be asked what is in it', () => {
    withoutTree();
    render(<Box hideWhenEmpty dataTestId="box">{null}</Box>);
    expect(styleOf('box').display).toBe('none');
  });

  it('with a child, is still hidden where `below` hides it', () => {
    render(<ContainerScope name="list" width={300}><Box hideWhenEmpty below={{ width: 600, hidden: true }} dataTestId="box"><Item id="a" /></Box></ContainerScope>);
    expect(styleOf('box').display).toBe('none');
  });

  it('is drawn with a child, and again when one arrives', () => {
    const { rerender } = render(<Box hideWhenEmpty dataTestId="box"><Nothing /></Box>);
    rerender(<Box hideWhenEmpty dataTestId="box"><Item id="a" /></Box>);
    expect(styleOf('box').display).not.toBe('none');
  });

  it('holds in a grid, whose cells are the box\'s own', () => {
    const grid = (on: boolean): React.JSX.Element => <Box hideWhenEmpty columns={2} dataTestId="box"><Nothing />{on ? <Item id="a" /> : <Nothing />}</Box>;
    const { rerender } = render(grid(false));
    expect(styleOf('box').display).toBe('none');
    rerender(grid(true));
    expect(styleOf('box').display).not.toBe('none');
  });

  it('holds in a scroller too', () => {
    render(<Box hideWhenEmpty scroll dataTestId="box"><Nothing /></Box>);
    expect(styleOf('box').display).toBe('none');
  });
});

describe('Box (native): the four props together', () => {
  /** What is drawn in the box, or `gone` for a box out of the layout. */
  const seen = (id = 'box'): string => (styleOf(id).display === 'none' ? 'gone' : line(id));

  it.each([['Box', Box], ['Stack', Stack]] as const)('%s, divided and hideWhenEmpty: a box whose children all draw nothing is gone, whatever stands beside them', (_name, Tag) => {
    render(<><Tag divided hideWhenEmpty dataTestId="box"><Nothing /><Nothing /></Tag><Tag divided hideWhenEmpty dataTestId="one"><Nothing /></Tag></>);
    expect([seen(), seen('one')]).toEqual(['gone', 'gone']);
  });

  it('divided and hideWhenEmpty: no rule after the last child, nor before the first', () => {
    render(<Box divided hideWhenEmpty dataTestId="box"><Nothing /><Item id="a" /><Item id="b" /><Nothing /></Box>);
    expect(seen()).toBe('a | b');
  });

  it('divided and hideWhenEmpty: follow a child that stops drawing and comes back', () => {
    const list = (a: boolean, b: boolean): React.JSX.Element => (
      <Box divided hideWhenEmpty dataTestId="box">{a ? <Item id="a" /> : <Nothing />}{b ? <Item id="b" /> : <Nothing />}</Box>
    );
    const { rerender } = render(list(true, true));
    const drawn = [[true, false], [false, false], [false, true], [true, true], [false, false], [true, true]].map(([a = false, b = false]) => {
      rerender(list(a, b));
      return seen();
    });
    expect(drawn).toEqual(['a', 'gone', 'b', 'a | b', 'gone', 'a | b']);
  });

  it('divided and hideWhenEmpty, one in the other: a box emptied by its components has no rule, and gets it back', () => {
    const lists = (on: boolean): React.JSX.Element => (
      <Box divided hideWhenEmpty dataTestId="box">
        <Item id="a" />
        <Box divided hideWhenEmpty dataTestId="inner">{on ? <Item id="b" /> : <Nothing />}<Nothing /></Box>
        <Item id="c" />
      </Box>
    );
    const { rerender } = render(lists(false));
    expect([seen(), seen('inner')]).toEqual(['a | c', 'gone']);
    rerender(lists(true));
    expect([seen(), seen('inner')]).toEqual(['a | inner | c', 'b']);
    rerender(lists(false));
    expect([seen(), seen('inner')]).toEqual(['a | c', 'gone']);
  });

  it.each([['last', [0, 1, 9]], ['first', [9, 0, 1]], ['middle', [0, 9, 1]]] as const)('divided: a box emptied by its components has no rule as the %s child', (_place, order) => {
    const children = { 0: <Item key="a" id="a" />, 1: <Item key="b" id="b" />, 9: <Box key="inner" hideWhenEmpty dataTestId="inner"><Nothing /></Box> };
    render(<Box divided dataTestId="box">{order.map((at) => children[at])}</Box>);
    expect([line(), styleOf('inner').display]).toEqual(['a | b', 'none']);
  });

  it.each([
    ['scrolls', { scroll: true }],
    ['scrolls and measures its content', { scroll: true, columns: 2 }],
    ['is a grid', { columns: 2 }],
  ] as const)('divided: nor has one that %s, and it gets its rule back', (_name, props) => {
    const list = (on: boolean): React.JSX.Element => (
      <Box divided dataTestId="box"><Item id="a" /><Box hideWhenEmpty {...props} dataTestId="inner">{on ? <Item id="b" /> : <Nothing />}</Box><Item id="c" /></Box>
    );
    const { rerender } = render(list(false));
    expect(line()).toBe('a | c');
    rerender(list(true));
    expect(line()).toBe('a | inner | c');
    rerender(list(false));
    expect(line()).toBe('a | c');
  });

  it('divided: an emptied box is no child before another', () => {
    render(<Box divided dataTestId="box"><Nothing /><Box hideWhenEmpty dataTestId="inner"><Nothing /></Box><Item id="a" /></Box>);
    expect(line()).toBe('a');
  });

  it('divided: a box that no longer hides when empty is a child again', () => {
    const list = (hides: boolean): React.JSX.Element => <Box divided dataTestId="box"><Item id="a" /><Box hideWhenEmpty={hides} dataTestId="inner"><Nothing /></Box></Box>;
    const { rerender } = render(list(true));
    expect(line()).toBe('a');
    rerender(list(false));
    expect(line()).toBe('a | inner');
  });

  it('a box that holds only an emptied one is drawn, as on the web', () => {
    render(<Box divided hideWhenEmpty dataTestId="box"><Box hideWhenEmpty dataTestId="inner"><Nothing /></Box></Box>);
    expect([styleOf('box').display, styleOf('inner').display]).toEqual(['flex', 'none']);
  });

  it('the ring of a box is no child of it', () => {
    const halo = { color: 'primary', ring: () => <View testID="ring" /> } as const;
    render(<><Box divided hideWhenEmpty halo={halo} dataTestId="box"><Nothing /></Box><Box divided halo={halo} dataTestId="one"><Item id="a" /><Nothing /></Box></>);
    expect([seen(), seen('one')]).toEqual(['gone', 'a ring']);
  });

  it('nor is the ring of `doneRing`, which comes once the device has said it moves', async () => {
    const asked = vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    onTestFinished(() => asked.mockRestore());
    const boxes = (): React.JSX.Element => <><Box divided hideWhenEmpty doneRing dataTestId="box"><Nothing /></Box><Box divided doneRing dataTestId="one"><Item id="a" /><Nothing /></Box></>;
    const { rerender } = render(boxes());
    await act(async () => {});
    rerender(boxes());
    expect(screen.getByTestId('box-done-ring').parentElement).toBe(screen.getByTestId('box'));
    expect([seen(), seen('one')]).toEqual(['gone', 'a one-done-ring']);
  });

  it.each(['equal', 'natural'] as const)('divided and share %s: the children share the room, the rules keep their size', (share) => {
    render(<Box direction="row" divided share={share} dataTestId="box"><Box dataTestId="a" /><Box dataTestId="b" /></Box>);
    expect(line()).toBe('a | b');
    expect([styleOf('a').flexGrow, styleOf('b').flexGrow, rules()[0]?.flexShrink, rules()[0]?.width]).toEqual(['1', '1', '0', '1px']);
  });

  it.each(['equal', 'natural'] as const)('share %s and hideWhenEmpty: gone when empty, shared when not', (share) => {
    const box = (on: boolean): React.JSX.Element => <Box direction="row" share={share} hideWhenEmpty dataTestId="box">{on ? <Box dataTestId="a" /> : <Nothing />}</Box>;
    const { rerender } = render(box(false));
    expect(seen()).toBe('gone');
    rerender(box(true));
    expect([seen(), styleOf('a').flexGrow]).toEqual(['a', '1']);
  });

  it.each([
    ['divided', { divided: true }, 'a | b'],
    ['share', { share: 'equal' }, 'a b'],
    ['hideWhenEmpty', { hideWhenEmpty: true }, 'a b'],
    ['the other three', { divided: true, share: 'equal', hideWhenEmpty: true }, 'a | b'],
  ] as const)('hover and %s: the ground changes, the children stay', (_name, props, children) => {
    render(<Box bg="paper" hover={{ bg: 'primary' }} {...props} dataTestId="box"><Item id="a" /><Nothing /><Item id="b" /></Box>);
    const before = styleOf('box').backgroundColor;
    expect(seen()).toBe(children);
    point('pointerover', 'mouse');
    expect(styleOf('box').backgroundColor).not.toBe(before);
    expect(seen()).toBe(children);
    point('pointerout', 'mouse');
    expect([styleOf('box').backgroundColor, seen()]).toEqual([before, children]);
  });

  it('all four on a box with nothing drawn: gone, under the pointer too', () => {
    render(<Box hover={{ bg: 'primary' }} divided share="equal" hideWhenEmpty dataTestId="box"><Nothing /><Nothing /></Box>);
    point('pointerover', 'mouse');
    expect(seen()).toBe('gone');
  });
});

/** Children that draw or not by their own state: the boxes above them do not render. */
const switches = new Map<string, (on: boolean) => void>();
const Own = ({ id, on: first = false }: { id: string; on?: boolean }): React.JSX.Element | null => {
  const [on, setOn] = React.useState(first);
  switches.set(id, setOn);
  return on ? <Item id={id} /> : null;
};

/**
 * A device: no observer of the tree, only the layout events of views that are
 * laid out. jsdom lays nothing out, so each view that listens is told once.
 */
function asDevice(): void {
  const os: string = Platform.OS;
  Object.assign(Platform, { OS: 'ios' });
  vi.stubGlobal('MutationObserver', undefined);
  onTestFinished(() => {
    Object.assign(Platform, { OS: os });
    vi.unstubAllGlobals();
  });
}
function inNothing(view: Element | null): boolean {
  return view !== null && (getComputedStyle(view).display === 'none' || inNothing(view.parentElement));
}
const layOut = (views: Iterable<Element> = document.querySelectorAll('*')): void => {
  for (const view of views) {
    const heard = (view as { __reactLayoutHandler?: (event: object) => void }).__reactLayoutHandler;
    if (heard && !inNothing(view)) heard({ nativeEvent: { layout: { x: 0, y: 0, width: 1, height: 1 } } });
  }
};

/** Lets the platform say what moved, and the frame that follows come. */
const told = async (): Promise<void> => {
  await act(async () => {
    layOut();
    await new Promise(requestAnimationFrame);
  });
};

/** Turns a child by its own state, and lets the platform say so. */
const turn = async (id: string, on: boolean): Promise<void> => {
  await act(async () => switches.get(id)?.(on));
  if (Platform.OS !== 'web') await told();
};
/** Whether the box takes no room: not laid out, or out of the flow and unseen. */
const takesNoRoom = (id: string): boolean => styleOf(id).display === 'none' || (styleOf(id).position === 'absolute' && styleOf(id).opacity === '0');

/** Whether a view of the box's own is laid out with no size, to be moved by what stands before it. */
const isStill = (node: Element): boolean => !node.hasAttribute('data-testid') && getComputedStyle(node).width === '0px' && getComputedStyle(node).height === '0px';
/** {@link line} without the views that draw nothing. */
const inFlow = (): string =>
  Array.from(screen.getByTestId('box').children)
    .filter((node) => getComputedStyle(node).display !== 'none' && getComputedStyle(node).position !== 'absolute' && !isStill(node))
    .map((node) => node.getAttribute('data-testid') ?? '|')
    .join(' ');

describe.each([{ where: 'in a browser', platform: (): void => undefined }, { where: 'on a device', platform: asDevice }])('Box (native), $where: a child that changes by its own state', ({ platform }) => {
  it.each([
    ['a plain box', {}],
    ['a divided one', { divided: true }],
    ['a grid', { columns: 2 }],
    ['a scroller', { scroll: true }],
    ['a scroller that measures its content', { scroll: true, columns: 2 }],
  ] as const)('hideWhenEmpty on %s: shown when it draws, gone when it stops, and never mounted again', async (_box, props) => {
    platform();
    const mounted = vi.fn();
    const Counted = (): null => {
      React.useEffect(() => mounted(), []);
      return null;
    };
    render(<Box hideWhenEmpty p={2} {...props} dataTestId="box"><Counted /><Own id="a" /></Box>);
    expect(takesNoRoom('box')).toBe(true);
    await turn('a', true);
    expect([takesNoRoom('box'), styleOf('box').display]).toEqual([false, 'flex']);
    await turn('a', false);
    expect(takesNoRoom('box')).toBe(true);
    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it('divided: the rules follow a child in the middle, the first and the last', async () => {
    platform();
    render(<Box divided dataTestId="box"><Own id="a" on /><Own id="b" /><Own id="c" on /></Box>);
    const drawn = [inFlow()];
    for (const [id, on] of [['b', true], ['a', false], ['c', false], ['c', true]] as const) {
      await turn(id, on);
      drawn.push(inFlow());
    }
    expect(drawn).toEqual(['a | c', 'a | b | c', 'b | c', 'b', 'b | c']);
  });

  it('divided: the rule beside a box it fills or empties follows, though the parent does not render', async () => {
    platform();
    render(<Box divided dataTestId="box"><Item id="a" /><Box hideWhenEmpty dataTestId="inner"><Own id="b" /></Box><Item id="c" /></Box>);
    const drawn = [inFlow()];
    for (const on of [true, false]) {
      await turn('b', on);
      drawn.push(inFlow());
    }
    expect(drawn).toEqual(['a | c', 'a | inner | c', 'a | c']);
  });

  /** An empty box that goes on hiding or not, or is not there, by the state of what draws it. */
  const Inner = (): React.JSX.Element | null => {
    const [now, setNow] = React.useState<'hides' | 'stays' | 'none'>('hides');
    becomes.set('inner', setNow);
    return now === 'none' ? null : <Box hideWhenEmpty={now === 'hides'} dataTestId="inner"><Nothing /></Box>;
  };
  const becomes = new Map<string, (now: 'hides' | 'stays' | 'none') => void>();

  it('divided: a box that no longer hides when empty gets its rule, though the parent does not render', () => {
    platform();
    render(<Box divided dataTestId="box"><Item id="a" /><Inner /><Item id="c" /></Box>);
    const drawn = [inFlow()];
    for (const now of ['stays', 'hides'] as const) {
      act(() => becomes.get('inner')?.(now));
      drawn.push(inFlow());
    }
    expect(drawn).toEqual(['a | c', 'a | inner | c', 'a | c']);
  });

  it('divided: an emptied box that is taken away leaves no rule behind', () => {
    platform();
    render(<Box divided dataTestId="box"><Item id="a" /><Inner /><Item id="c" /></Box>);
    act(() => becomes.get('inner')?.('none'));
    expect(inFlow()).toBe('a | c');
  });
});

describe('Box (native): what listens to the children is let go', () => {
  const list = (): React.JSX.Element => <Box divided dataTestId="box"><Item id="a" /><Box hideWhenEmpty dataTestId="inner"><Own id="b" /></Box></Box>;

  it('one observer for each box that asks, however often it renders, and none after it', () => {
    const live = new Set<object>();
    vi.stubGlobal('MutationObserver', class {
      observe(): void {
        live.add(this);
      }
      disconnect(): void {
        live.delete(this);
      }
    });
    onTestFinished(() => void vi.unstubAllGlobals());
    const { rerender, unmount } = render(list());
    const counted = [live.size];
    rerender(list());
    rerender(list());
    counted.push(live.size);
    unmount();
    expect([...counted, live.size]).toEqual([2, 2, 0]);
  });

  it('a parent that rendered many times looks no more often than one that rendered once', async () => {
    asDevice();
    const { rerender } = render(list());
    const looked = vi.spyOn(Element.prototype, 'nextElementSibling', 'get');
    onTestFinished(() => looked.mockRestore());
    const looks = async (): Promise<number> => {
      await turn('b', true);
      await turn('b', false);
      const times = looked.mock.calls.length;
      looked.mockClear();
      return times;
    };
    const once = await looks();
    for (let time = 0; time < 5; time += 1) rerender(list());
    looked.mockClear();
    expect([once > 0, await looks()]).toEqual([true, once]);
  });
});

describe('Box (native), on a device: what a long divided list costs', () => {
  const list = (count: number): React.JSX.Element => <Box divided dataTestId="box"><Own id="first" on />{Array.from({ length: count }, (_, at) => <Item key={at} id={`i${at}`} />)}</Box>;
  /** Times a view was asked what stands before it, while the first of `count` children goes. */
  const reads = async (count: number): Promise<number> => {
    const { unmount } = render(list(count));
    await told();
    const asked = vi.spyOn(Element.prototype, 'previousElementSibling', 'get');
    await turn('first', false);
    const times = asked.mock.calls.length;
    asked.mockRestore();
    expect(inFlow().startsWith('i0 | i1 |')).toBe(true);
    unmount();
    return times;
  };

  it('the views it reads grow with the children, not with their square', async () => {
    asDevice();
    const [short, long] = [await reads(200), await reads(400)];
    expect(short).toBeGreaterThan(0);
    expect(long).toBeLessThan(short * 2.5);
    expect(long).toBeLessThan(400 * 10);
  });

  it('what moves later in the same frame is still heard', async () => {
    asDevice();
    render(<Box divided dataTestId="box"><Own id="a" on /><Own id="b" on /><Item id="c" /></Box>);
    await act(async () => {
      switches.get('a')?.(false);
      await Promise.resolve();
    });
    act(() => layOut());
    act(() => switches.get('b')?.(false));
    await told();
    expect(inFlow()).toBe('c');
  });

  it('a list taken away before the frame comes leaves none waiting', () => {
    asDevice();
    const waiting = new Set<number>();
    vi.stubGlobal('requestAnimationFrame', () => waiting.add(waiting.size + 1).size);
    vi.stubGlobal('cancelAnimationFrame', (frame: number) => waiting.delete(frame));
    const { unmount } = render(list(2));
    act(() => layOut());
    const before = waiting.size;
    unmount();
    expect([before, waiting.size]).toEqual([1, 0]);
  });
});

describe('Box (native): without the four props', () => {
  it('the children are the box\'s own, with nothing beside them', () => {
    render(<Box direction="row" gap={1} dataTestId="box"><Item id="a" /><Item id="b" /></Box>);
    expect(screen.getByTestId('box').childElementCount).toBe(2);
  });
});

describe('Box (native), on a device: the views it adds that draw nothing', () => {
  const own = (): CSSStyleDeclaration[] => Array.from(screen.getByTestId('box').children).filter((node) => !node.hasAttribute('data-testid')).map((node) => getComputedStyle(node));

  it.each([
    ['row', 'marginRight'],
    ['row-reverse', 'marginLeft'],
    ['column', 'marginBottom'],
    ['column-reverse', 'marginTop'],
  ] as const)('in a %s they are laid out with no size and no gap, so a child that comes or goes moves them', (direction, side) => {
    asDevice();
    render(<Box divided hideWhenEmpty direction={direction} gap={2} dataTestId="box"><Item id="a" /><Own id="b" /></Box>);
    act(() => layOut());
    expect(own().map((view) => [view.display, view.position, view.width, view.height, view[side]])).toEqual(Array(3).fill(['flex', 'relative', '0px', '0px', '-16px']));
  });

  it.each([
    ['the free space goes between the children', { justify: 'between' }],
    ['the children stand in a grid', { columns: 2 }],
  ] as const)('where %s they take no part: the last one spans the box', (_where, props) => {
    asDevice();
    render(<Box hideWhenEmpty direction="row" {...props} dataTestId="box"><Item id="a" /><Own id="b" /></Box>);
    act(() => layOut());
    const last = own().at(-1);
    expect([last?.position, last?.top, last?.bottom, last?.left, last?.right]).toEqual(['absolute', '0px', '0px', '0px', '0px']);
  });

  it('where the last one spans a box that keeps its size, a rule that moves says a child went', async () => {
    asDevice();
    render(<Box divided direction="row" justify="between" dataTestId="box"><Item id="a" /><Own id="b" on /><Item id="c" /></Box>);
    expect(inFlow()).toBe('a | b | c');
    await act(async () => switches.get('b')?.(false));
    const rules = Array.from(screen.getByTestId('box').children).filter((node) => !node.hasAttribute('data-testid')).slice(0, -1);
    act(() => layOut(rules));
    expect(inFlow()).toBe('a | c');
  });

  it.each([
    ['has no child at all', {}, null],
    ['its own `below` hides', { below: { phoneOrTouch: true, hidden: true } }, <Nothing key="nothing" />],
  ] as const)('a box that %s waits for none: it is not laid out', (_why, props, child) => {
    asDevice();
    render(<Box hideWhenEmpty {...props} dataTestId="box">{child}</Box>);
    expect(styleOf('box').display).toBe('none');
  });
});
