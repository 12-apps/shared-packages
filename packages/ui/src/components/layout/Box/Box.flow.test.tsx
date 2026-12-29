import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BOX_BASE_KEYS, type BoxBaseProps } from './Box.base';
import { flowSx } from './box-flow';
import { Text } from '../../typography/Text/Text';
import { Stack } from '../Stack/Stack';

/** `flow`, web half: the box in the line, on its own line, or not drawn. The native half is `Box.flow.native.test.tsx`. */

const display = (): string => getComputedStyle(screen.getByTestId('box')).display;
/** Every CSS rule emotion wrote: jsdom computes no container query, so a rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
/** The rules of the box's own class, in the order written. */
const ownCss = (id = 'box'): string => {
  const name = [...screen.getByTestId(id).classList].at(-1) ?? '';
  const css = allCss();
  return css.slice(css.indexOf(`.${name}{`));
};

const CASES: ReadonlyArray<[string, BoxBaseProps, string]> = [
  ['inline alone', { flow: 'inline' }, 'inline'],
  ['inline with a flex prop', { flow: 'inline', direction: 'row', gap: 1 }, 'inline-flex'],
  ['inline with columns', { flow: 'inline', columns: 2 }, 'inline-grid'],
  ['block alone', { flow: 'block' }, 'block'],
  ['block with a flex prop', { flow: 'block', align: 'center' }, 'flex'],
  ['block with columns', { flow: 'block', columns: 2 }, 'grid'],
  ['none alone', { flow: 'none' }, 'contents'],
  ['none with a flex prop', { flow: 'none', gap: 1 }, 'contents'],
  ['none with columns', { flow: 'none', columns: 2 }, 'contents'],
];

describe('Box (web): flow', () => {
  it('is one of the box\'s own props, never an attribute of the element', () => {
    render(<Box flow="inline" dataTestId="box" />);
    expect(BOX_BASE_KEYS).toContain('flow');
    expect(screen.getByTestId('box').hasAttribute('flow')).toBe(false);
  });

  it.each(CASES)('%s', (_name, props, expected) => {
    expect(flowSx(props)).toEqual({ display: expected });
    render(<Box component="span" {...props} dataTestId="box" />);
    expect(display()).toBe(expected);
  });

  it('keeps the flex layout inside an inline box', () => {
    render(<Box flow="inline" direction="row" align="center" gap={1} dataTestId="box" />);
    const style = getComputedStyle(screen.getByTestId('box'));
    expect([style.flexDirection, style.alignItems, style.gap]).toEqual(['row', 'center', '8px']);
  });

  it('is a Stack\'s too', () => {
    render(<Stack flow="inline" direction="row" dataTestId="box" />);
    expect(display()).toBe('inline-flex');
  });

  it('gives way to the caller\'s own sx', () => {
    render(<Box flow="inline" sx={{ display: 'table' }} dataTestId="box" />);
    expect(display()).toBe('table');
  });

  it.each([
    ['hidden', { width: 600, hidden: true }],
    ['show', { width: 600, show: true }],
  ] as const)('gives way to `below` %s, written after it', (_name, below) => {
    render(<Box flow="none" below={below} dataTestId="box" />);
    const css = ownCss();
    expect(css).toMatch(/@container[^{]*\{[^}]*display:none/u);
    expect(css.indexOf('display:contents')).toBeGreaterThan(-1);
    expect(css.indexOf('display:contents')).toBeLessThan(css.indexOf('display:none'));
  });

  it.each([
    ['inline', 'inline-grid'],
    ['block', 'grid'],
    [undefined, 'grid'],
  ] as const)('%s with columns in `below` alone is there the grid its own columns make', (flow, grid) => {
    render(<Box flow={flow} below={{ width: 600, columns: 2 }} dataTestId="box" />);
    expect(ownCss()).toMatch(new RegExp(`@container[^{]*\\{[^}]*display:${grid};`, 'u'));
  });

  it('none is no container either, so a `below` inside measures the one around', () => {
    render(<Box flow="none" container="pane" dataTestId="box" />);
    expect(ownCss().split('}')[0]).toMatch(/^[^}]*display:contents;?$/u);
    render(<Box flow="block" container="pane" dataTestId="block" />);
    expect(ownCss('block').split('}')[0]).toContain('container-type:inline-size');
  });

  it('none is no grid in `below` either', () => {
    render(<Box flow="none" below={{ width: 600, columns: 2 }} dataTestId="box" />);
    expect(ownCss()).toMatch(/@container[^{]*\{[^}]*grid-template-columns/u);
    expect(ownCss()).not.toMatch(/@container[^{]*\{[^}]*display/u);
  });

  it.each([
    ['bg', { bg: 'inverse' as const }],
    ['a style', { style: { backgroundColor: 'black' } }],
  ])('none paints no ground, so its %s leaves the words the ink of the ground around', (_name, ground) => {
    render(
      <>
        <Text color="warning" dataTestId="bare">Late</Text>
        <Box flow="none" {...ground}><Text color="warning" dataTestId="unboxed">Late</Text></Box>
        <Box bg="inverse"><Text color="warning" dataTestId="filled">Late</Text></Box>
      </>,
    );
    const ink = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
    expect(ink('unboxed')).toBe(ink('bare'));
    expect(ink('filled')).not.toBe(ink('bare'));
  });

  it('writes nothing for a box without it', () => {
    render(<><Box dataTestId="box" /><Box flow={undefined} plain={undefined} dataTestId="unset" /></>);
    expect(screen.getByTestId('unset').className).toBe(screen.getByTestId('box').className);
    expect(ownCss()).not.toMatch(/^[^}]*display/u);
  });

  it('is written the same by the server', () => {
    const box = <Box component="span" flow="inline" direction="row" dataTestId="box" />;
    const markup = renderToStaticMarkup(box);
    render(box);
    expect(markup).toBe(screen.getByTestId('box').outerHTML);
  });
});
