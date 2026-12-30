import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Pressable, Text, View } from 'react-native';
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

  it('natural starts from each child\'s own width', () => {
    render(<Box direction="row" share="natural" dataTestId="box"><Box dataTestId="a" /></Box>);
    const { flexGrow, flexShrink, flexBasis } = styleOf('a');
    expect([flexGrow, flexShrink, flexBasis]).toEqual(['1', '1', 'auto']);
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

  it('holds in a scroller too', () => {
    render(<Box hideWhenEmpty scroll dataTestId="box"><Nothing /></Box>);
    expect(styleOf('box').display).toBe('none');
  });
});

describe('Box (native): without the four props', () => {
  it('the children are the box\'s own, with nothing beside them', () => {
    render(<Box direction="row" gap={1} dataTestId="box"><Item id="a" /><Item id="b" /></Box>);
    expect(screen.getByTestId('box').childElementCount).toBe(2);
  });
});
