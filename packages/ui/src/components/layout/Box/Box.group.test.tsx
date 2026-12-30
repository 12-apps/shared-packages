import { createTheme, ThemeProvider } from '@mui/material/styles';
import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';
import { Text } from '../../typography/Text/Text';
import { Stack } from '../Stack/Stack';

/** `hover`, `divided`, `share` and `hideWhenEmpty`, web half. The native half is `Box.group.native.test.tsx`; the server's markup, `Box.group.server.test.tsx`. */

const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
const Nothing = (): null => null;
const Item = ({ id }: { id: string }): React.JSX.Element => <span data-testid={id}>{id}</span>;
/** The box's own rules as written: jsdom computes no container query and no logical edge. */
const ownCss = (): string => {
  const name = [...screen.getByTestId('box').classList].at(-1) ?? '';
  const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
  return css.slice(css.indexOf(`.${name}`));
};
/** jsdom has no `PointerEvent`: without one, `pointerType` never reaches the handler. React hears an enter as an over from outside, a leave as an out. */
const point = (type: 'pointerover' | 'pointerout', pointerType: string, id = 'box'): void => {
  const event = Object.assign(new MouseEvent(type, { bubbles: true, relatedTarget: document.body }), { pointerType });
  fireEvent(screen.getByTestId(id), event);
};
const ruled = (): string[] => ['a', 'b', 'c'].filter((id) => screen.queryByTestId(id) && styleOf(id).borderTopStyle === 'solid');

const THEMES = [['light', createTheme()], ['dark', createTheme({ palette: { mode: 'dark' } })]] as const;

describe('Box (web): the four props', () => {
  it('are the box\'s own, never attributes of the element', () => {
    render(<Box hover={{ bg: 'hover' }} divided share="equal" hideWhenEmpty dataTestId="box"><Item id="a" /></Box>);
    expect(BOX_BASE_KEYS).toEqual(expect.arrayContaining(['hover', 'divided', 'share', 'hideWhenEmpty']));
    expect(['hover', 'divided', 'share', 'hidewhenempty'].filter((name) => screen.getByTestId('box').hasAttribute(name))).toEqual([]);
  });

});

describe.each(THEMES)('Box (web): hover, %s', (_mode, theme) => {
  it('is the ground, the edge and the ink of a box that has them for good', () => {
    render(
      <ThemeProvider theme={theme}>
        <Box tint={{ color: 'primary', alpha: 0.1 }} bordered hover={{ bg: 'primary', borderColor: 'primary' }} dataTestId="box"><Text testID="a" color="primary" ink="onFill">One</Text></Box>
        <Box bordered bg="primary" borderColor="primary" dataTestId="lit"><Text testID="b" color="primary" ink="onFill">One</Text></Box>
      </ThemeProvider>,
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
});

describe('Box (web): hover', () => {
  it('a pen turns it on, as a mouse does', () => {
    render(<Box bg="paper" hover={{ bg: 'primary' }} dataTestId="box" />);
    const before = styleOf('box').backgroundColor;
    point('pointerover', 'pen');
    expect(styleOf('box').backgroundColor).not.toBe(before);
    point('pointerout', 'pen');
    expect(styleOf('box').backgroundColor).toBe(before);
  });

  it('a touch tap never turns it on', () => {
    render(<Box bg="paper" hover={{ bg: 'primary' }} dataTestId="box" />);
    const before = styleOf('box').backgroundColor;
    point('pointerover', 'touch');
    expect(styleOf('box').backgroundColor).toBe(before);
  });

  it('changes only what it names', () => {
    render(<Box bg="paper" bordered borderColor="primary" hover={{ bg: undefined, borderColor: 'divider' }} dataTestId="box" />);
    const before = styleOf('box').backgroundColor;
    const edge = styleOf('box').borderTopColor;
    point('pointerover', 'mouse');
    expect(styleOf('box').backgroundColor).toBe(before);
    expect(styleOf('box').borderTopColor).not.toBe(edge);
    point('pointerout', 'mouse');
    expect(styleOf('box').borderTopColor).toBe(edge);
  });

  it('keeps the edge and the wash of the box where it names a ground, or an edge, alone', () => {
    render(
      <>
        <Box bg="paper" bordered borderColor="primary" hover={{ bg: 'hover' }} dataTestId="box" />
        <Box tint={{ color: 'primary', alpha: 0.1 }} bordered hover={{ borderColor: 'primary' }} dataTestId="washed" />
      </>,
    );
    const edge = styleOf('box').borderTopColor;
    const wash = styleOf('washed').backgroundColor;
    point('pointerover', 'mouse');
    point('pointerover', 'mouse', 'washed');
    expect(styleOf('box').borderTopColor).toBe(edge);
    expect(styleOf('washed').backgroundColor).toBe(wash);
  });

  it('is over with the prop, though the pointer never left', () => {
    const box = (on: boolean): React.JSX.Element => <Box bg="paper" hover={on ? { bg: 'primary' } : undefined} dataTestId="box" />;
    const { rerender } = render(box(true));
    const before = styleOf('box').backgroundColor;
    point('pointerover', 'mouse');
    rerender(box(false));
    rerender(box(true));
    expect(styleOf('box').backgroundColor).toBe(before);
  });

  it('leaves the caller\'s own handlers called', () => {
    const enter = vi.fn();
    const leave = vi.fn();
    render(<Box bg="paper" hover={{ bg: 'primary' }} onPointerEnter={enter} onPointerLeave={leave} dataTestId="box" />);
    const before = styleOf('box').backgroundColor;
    point('pointerover', 'mouse');
    expect(styleOf('box').backgroundColor).not.toBe(before);
    point('pointerout', 'mouse');
    expect([enter.mock.calls.length, leave.mock.calls.length]).toEqual([1, 1]);
  });
});

describe('Box (web): divided', () => {
  it.each([['Box', Box], ['Stack', Stack]] as const)('%s: a rule before each child but the first', (_name, Tag) => {
    render(<Tag divided direction="column"><Item id="a" /><Item id="b" /><Item id="c" /></Tag>);
    expect(ruled()).toEqual(['b', 'c']);
  });

  it.each([
    ['column', 'border-top'], ['column-reverse', 'border-bottom'], ['row', 'border-inline-start'], ['row-reverse', 'border-inline-end'],
  ] as const)('%s: on the edge that faces the child before', (direction, side) => {
    render(<Box divided direction={direction} dataTestId="box"><Item id="a" /></Box>);
    expect(ownCss()).toContain(`{${side}:1px solid`);
  });

  it('is a column where no direction is given', () => {
    render(<Box divided dataTestId="box"><Item id="a" /></Box>);
    expect(ownCss()).toContain('{border-top:1px solid');
  });

  it('an empty image is a child like any other', () => {
    render(<Box divided><img alt="" data-testid="a" /><img alt="" data-testid="b" /></Box>);
    expect(ruled()).toEqual(['b']);
  });

  it('a child that draws nothing gets no rule, and is no child before another', () => {
    render(<Box divided direction="column"><Nothing /><Box hideWhenEmpty /><Item id="a" /><Nothing /><Item id="b" /></Box>);
    expect(ruled()).toEqual(['b']);
  });

  it('an emptied box in the middle takes no rule from the child after it', () => {
    render(<Box divided direction="column"><Item id="a" /><Box hideWhenEmpty dataTestId="b"><Nothing /></Box><Item id="c" /></Box>);
    expect(ruled()).toEqual(['c']);
  });

  it.each(THEMES)('the rule is the divider of the theme, %s', (_mode, theme) => {
    render(<ThemeProvider theme={theme}><Box divided direction="column"><Item id="a" /><Item id="b" /></Box><i data-testid="ink" style={{ color: theme.palette.divider }} /></ThemeProvider>);
    expect(styleOf('b').borderTopColor).toBe(styleOf('ink').color);
  });

  it('a `flow="none"` child is one with no box: nothing is ruled in it, and the child after it is', () => {
    render(<Box divided direction="column"><Item id="a" /><Box flow="none"><Item id="b" /><Item id="d" /></Box><Item id="c" /></Box>);
    expect(ruled()).toEqual(['c']);
    expect(styleOf('d').borderTopStyle).not.toBe('solid');
  });

  it('turning it on, and `share`, keeps the children mounted', () => {
    const { rerender } = render(<Box><Item id="a" /><Item id="b" /></Box>);
    const child = screen.getByTestId('b');
    rerender(<Box divided share="equal"><Item id="a" /><Item id="b" /></Box>);
    expect(screen.getByTestId('b')).toBe(child);
  });

  it('turns with `below`: the new edge ruled, the old one cleared', () => {
    render(<Box divided direction="row" below={{ width: 604, direction: 'column' }} dataTestId="box"><Item id="a" /></Box>);
    expect(ownCss()).toMatch(/@(?:container|media)[^{]*\{[^{]*\{border-inline-start:0;border-top:1px solid/);
  });
});

describe('Box (web): share', () => {
  it.each([['equal', 'flex:1 1 0%;min-width:0'], ['natural', 'flex:1 1 auto']] as const)('%s: every child', (share, asked) => {
    render(<Box direction="row" share={share} dataTestId="box"><Item id="a" /><Item id="b" /></Box>);
    const { flexGrow, flexShrink, flexBasis } = styleOf('b');
    expect(`flex:${flexGrow} ${flexShrink} ${flexBasis}`).toBe(asked.split(';')[0]);
    expect(ownCss()).toContain(`;${asked};}`);
  });

  it.each([
    ['a column', { direction: 'column' }],
    ['a row that `below` turns to a column', { direction: 'row', below: { width: 604, direction: 'column' } }],
    ['a column that `below` turns to a row', { direction: 'column', below: { width: 604, direction: 'row' } }],
  ] as const)('equal in %s: a child may be shorter than its content, and keeps a least height of its own', (_name, props) => {
    render(<Box {...props} share="equal" dataTestId="box"><Box minHeight={44} dataTestId="a" /></Box>);
    const name = [...screen.getByTestId('box').classList].at(-1) ?? '';
    expect(ownCss()).toContain(`:where(.${name})>*{min-height:0;}`);
  });

  it('natural sets no least size', () => {
    render(<Box direction="column" share="natural" dataTestId="box"><Item id="a" /></Box>);
    expect(ownCss()).not.toMatch(/>\*\{[^}]*min-(?:width|height)/);
  });

  it('does not reach the children of a `flow="none"` child', () => {
    render(<Box direction="row" share="equal"><Box flow="none"><Item id="a" /></Box><Item id="b" /></Box>);
    expect([styleOf('a').flexGrow, styleOf('b').flexGrow]).not.toEqual(['1', '1']);
    expect(styleOf('b').flexGrow).toBe('1');
  });

  it('names the box twice, so it wins over a child\'s own class wherever that is written (jsdom weighs no selector)', () => {
    render(<Box direction="row" share="equal" dataTestId="box"><Box grow={3} /></Box>);
    const name = [...screen.getByTestId('box').classList].at(-1) ?? '';
    expect(ownCss()).toContain(`.${name}.${name}>*{`);
  });
});

describe('Box (web): hideWhenEmpty', () => {
  it.each([['no children', null], ['false', false], ['a component that renders nothing', <Nothing key="n" />]])('is out of the layout with %s', (_name, children) => {
    render(<Box hideWhenEmpty direction="row" p={2} dataTestId="box">{children}</Box>);
    expect(styleOf('box').display).toBe('none');
  });

  it('is drawn with a child', () => {
    render(<Box hideWhenEmpty direction="row" dataTestId="box"><Item id="a" /></Box>);
    expect(styleOf('box').display).toBe('flex');
  });
});

describe('Box (web): the four props together', () => {
  const list = (a: boolean, b: boolean): React.JSX.Element => (
    <Box divided hideWhenEmpty direction="column" dataTestId="box">{a ? <Item id="a" /> : <Nothing />}{b ? <Item id="b" /> : <Nothing />}</Box>
  );
  const seen = (): string => (styleOf('box').display === 'none' ? 'gone' : `ruled: ${ruled().join()}`);

  it('divided and hideWhenEmpty: follow a child that stops drawing and comes back', () => {
    const { rerender } = render(list(false, false));
    const drawn = [[true, false], [false, true], [true, true], [false, false], [true, true]].map(([a = false, b = false]) => {
      rerender(list(a, b));
      return seen();
    });
    expect(drawn).toEqual(['ruled: ', 'ruled: ', 'ruled: b', 'gone', 'ruled: b']);
  });

  it('divided and hideWhenEmpty, one in the other: an emptied box is no child before another', () => {
    const lists = (on: boolean): React.JSX.Element => (
      <Box divided hideWhenEmpty direction="column" dataTestId="box">
        <Box divided hideWhenEmpty direction="column" dataTestId="inner">{on ? <Item id="c" /> : <Nothing />}<Nothing /></Box>
        <Item id="a" /><Item id="b" />
      </Box>
    );
    const { rerender } = render(lists(false));
    expect([styleOf('inner').display, seen()]).toEqual(['none', 'ruled: b']);
    rerender(lists(true));
    expect([styleOf('inner').display, seen()]).toEqual(['flex', 'ruled: a,b']);
  });

  it('a box that holds only an emptied one is drawn', () => {
    render(<Box divided hideWhenEmpty direction="column" dataTestId="box"><Box hideWhenEmpty dataTestId="inner"><Nothing /></Box></Box>);
    expect([styleOf('box').display, styleOf('inner').display]).toEqual(['flex', 'none']);
  });

  it('follow a child that changes by its own state, with no render of the box', () => {
    const switches = new Set<(on: boolean) => void>();
    const Own = (): React.JSX.Element | null => {
      const [on, setOn] = React.useState(false);
      switches.add(setOn);
      return on ? <><Item id="a" /><Item id="b" /></> : null;
    };
    render(<Box divided hideWhenEmpty direction="column" dataTestId="box"><Own /></Box>);
    const drawn = [seen()];
    for (const on of [true, false]) {
      act(() => switches.forEach((draw) => draw(on)));
      drawn.push(seen());
    }
    expect(drawn).toEqual(['gone', 'ruled: b', 'gone']);
  });

  it('the ring of a box is no child of it', () => {
    render(<Box divided hideWhenEmpty doneRing dataTestId="box"><Nothing /></Box>);
    expect(seen()).toBe('gone');
  });

  it.each(['equal', 'natural'] as const)('share %s with divided, and with hideWhenEmpty', (share) => {
    const { rerender } = render(<Box direction="column" divided share={share} dataTestId="box"><Item id="a" /><Item id="b" /></Box>);
    expect([seen(), styleOf('a').flexGrow, styleOf('b').flexGrow]).toEqual(['ruled: b', '1', '1']);
    rerender(<Box direction="column" share={share} hideWhenEmpty dataTestId="box"><Nothing /></Box>);
    expect(seen()).toBe('gone');
    rerender(<Box direction="column" share={share} hideWhenEmpty dataTestId="box"><Item id="a" /></Box>);
    expect([styleOf('box').display, styleOf('a').flexGrow]).toEqual(['flex', '1']);
  });

  it.each([
    ['divided', { divided: true }, 'ruled: b'],
    ['share', { share: 'equal' }, 'ruled: '],
    ['hideWhenEmpty', { hideWhenEmpty: true }, 'ruled: '],
    ['the other three', { divided: true, share: 'equal', hideWhenEmpty: true }, 'ruled: b'],
  ] as const)('hover and %s: the ground changes, the children stay', (_name, props, children) => {
    render(<Box bg="paper" direction="column" hover={{ bg: 'primary' }} {...props} dataTestId="box"><Item id="a" /><Nothing /><Item id="b" /></Box>);
    const before = styleOf('box').backgroundColor;
    expect(seen()).toBe(children);
    point('pointerover', 'mouse');
    expect(styleOf('box').backgroundColor).not.toBe(before);
    expect(seen()).toBe(children);
  });

  it('all four on a box with nothing drawn: gone, under the pointer too', () => {
    render(<Box hover={{ bg: 'primary' }} divided share="equal" hideWhenEmpty dataTestId="box"><Nothing /><Nothing /></Box>);
    point('pointerover', 'mouse');
    expect(seen()).toBe('gone');
  });
});
