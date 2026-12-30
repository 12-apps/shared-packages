import { createTheme, ThemeProvider } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS } from './Box.base';
import { Text } from '../../typography/Text/Text';
import { Stack } from '../Stack/Stack';

/** `hover`, `divided`, `share` and `hideWhenEmpty`, web half. The native half is `Box.group.native.test.tsx`. */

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

  it('are in the markup a server sends', () => {
    const html = renderToStaticMarkup(<Box hover={{ bg: 'hover' }} divided share="equal" hideWhenEmpty direction="column"><Item id="a" /></Box>);
    expect(html).toContain('data-hides-empty=""');
    expect(html).toContain('<span data-testid="a">');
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
