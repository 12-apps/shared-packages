import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Box } from './Box';
import { applyBelow, belowApplies, belowList, containerIdent, withContainer, NO_CONTAINER } from './box-below';
import { columnTracks, nativeGridCells, resolveBoxGrid, trackFloor, trackShare, tracksCss } from './box-grid';
import type { BoxBaseProps } from './Box.base';
import { resolveBoxLayout } from './box-layout';
import { resolveFieldEdge } from '../../../tokens/field-edge.core';
import { createUiTheme } from '../../../tokens/theme';
import { statedMark } from '../../../tokens/words-on-fill';

/**
 * The web half of the grid, container, ring, border width, overflow axis and
 * cursor props (FUT-7042): what the shared resolvers hand back, and what
 * emotion paints from them. The native half is `Box.layout-props.native.test.tsx`.
 */

const ui = createUiTheme();
const lengthOf = (px: number): string => `${px / 16}rem`;

/** Every CSS rule emotion wrote, as one string: jsdom computes no container queries, so the rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');

describe('box-grid (shared)', () => {
  it('reads a count as that many equal columns that never widen for content', () => {
    expect(columnTracks(2)).toEqual([{ min: 0, max: '1fr' }, { min: 0, max: '1fr' }]);
    expect(tracksCss(columnTracks(2), lengthOf)).toBe('minmax(0, 1fr) minmax(0, 1fr)');
    expect(columnTracks(0)).toHaveLength(1);
    expect(columnTracks(Number.NaN)).toHaveLength(1);
    expect(columnTracks([])).toHaveLength(1);
  });

  it('writes design px through the length the renderer gives, and keeps the CSS words', () => {
    expect(tracksCss([{ min: 'min-content', max: 104 }, 'auto', '2fr', 120], lengthOf)).toBe('minmax(min-content, 6.5rem) auto 2fr 7.5rem');
  });

  it('is no grid without columns or rows', () => {
    expect(resolveBoxGrid({})).toBeNull();
    expect(resolveBoxGrid({ autoRows: 104 })).toBeNull();
    expect(resolveBoxGrid({ rows: ['auto'] })).toEqual({ columns: [{ min: 0, max: '1fr' }], rows: ['auto'] });
  });

  it('gives native each column its fr share and each row its px floor', () => {
    expect(trackShare('2fr')).toBe(2);
    expect(trackShare({ min: 0, max: '3fr' })).toBe(3);
    expect(trackShare(120)).toBe(1);
    expect(trackShare('0fr')).toBe(1);
    expect(trackFloor({ min: 118, max: 'auto' })).toBe(118);
    expect(trackFloor({ min: 'min-content', max: 104 })).toBeUndefined();
    expect(trackFloor(undefined)).toBeUndefined();
  });

  it('lays native cells out as Columns does, only once the width is measured', () => {
    const grid = { columns: columnTracks(2), autoRows: { min: 84, max: 'auto' as const } };
    expect(nativeGridCells(grid, null, 8)).toBeNull();
    const cells = nativeGridCells(grid, 408, 8);
    expect(cells).toHaveLength(2);
    expect(cells?.[0]).toMatchObject({ flexGrow: 1, flexShrink: 0, minWidth: 0, minHeight: 84 });
  });
});

describe('box-below (shared)', () => {
  const entry = { width: 900, container: 'board', wrap: true };

  it('holds only under its width, once its container is measured', () => {
    expect(belowApplies(entry, NO_CONTAINER)).toBe(false);
    expect(belowApplies(entry, withContainer(NO_CONTAINER, 'board', 899))).toBe(true);
    expect(belowApplies(entry, withContainer(NO_CONTAINER, 'board', 900))).toBe(false);
    expect(belowApplies(entry, withContainer(NO_CONTAINER, 'other', 300))).toBe(false);
    expect(belowApplies({ width: 700 }, withContainer(NO_CONTAINER, 'other', 300))).toBe(true);
  });

  it('writes every entry that holds over the props, the later one last, and says when one hides the box', () => {
    const widths = withContainer(NO_CONTAINER, 'board', 650);
    const below = [{ width: 900, wrap: true }, { width: 700, columns: 1 }, { width: 1600, hidden: true, container: 'tv' }];
    expect(belowList(below)).toHaveLength(3);
    expect(belowList(undefined)).toEqual([]);
    expect(applyBelow({ columns: 2, below }, widths)).toEqual({ props: { columns: 1, wrap: true, below }, hidden: false });
    expect(applyBelow({ below: { width: 1600, hidden: true } }, widths).hidden).toBe(true);
  });

  it('holds a phoneOrTouch entry on every native screen, measured or not', () => {
    expect(belowApplies({ phoneOrTouch: true, hidden: true }, NO_CONTAINER)).toBe(true);
    expect(belowApplies({ phoneOrTouch: true }, withContainer(NO_CONTAINER, 'board', 1920))).toBe(true);
    expect(applyBelow({ below: { phoneOrTouch: true, hidden: true } }, NO_CONTAINER).hidden).toBe(true);
  });
});

describe('containerIdent (web)', () => {
  it('writes any name as one valid identifier, and two names never as the same one', () => {
    expect(containerIdent('board')).toBe('box-board');
    expect(containerIdent('none')).toBe('box-none');
    expect(containerIdent('2col')).toBe('box-2col');
    expect(containerIdent('order list')).toBe('box-order_20_list');
    expect(containerIdent('a_b')).not.toBe(containerIdent('a b'));
    for (const name of ['order list', 'a/b', 'café', '2col']) expect(containerIdent(name)).toMatch(/^box-[A-Za-z0-9_-]+$/u);
  });

  it('names the box and queries it with the same identifier', () => {
    render(
      <Box container="order list" dataTestId="outer">
        <Box below={{ width: 700, container: 'order list', hidden: true }} dataTestId="inner" />
      </Box>,
    );
    expect(screen.getByTestId('outer')).toHaveStyle({ containerName: 'box-order_20_list' });
    expect(allCss()).toMatch(/@container box-order_20_list \(width < 43\.75rem\)\{\.[\w-]+\{display:none;\}\}/u);
  });
});

describe('Box (web): grid, container, ring, border width, overflow axes, cursor', () => {
  it('becomes a grid, not a flex column, with the gaps in px and the tracks in rem', () => {
    render(<Box columns={2} autoRows={{ min: 'min-content', max: 104 }} rowGap={2} columnGap={2.75} dataTestId="grid" />);
    const grid = screen.getByTestId('grid');
    expect(grid).toHaveStyle({ display: 'grid', rowGap: '16px', columnGap: '22px', alignContent: 'start' });
    expect(grid.style.flexDirection).toBe('');
    expect(allCss()).toMatch(/grid-template-columns:minmax\(0, 1fr\) minmax\(0, 1fr\);grid-auto-rows:minmax\(min-content, 6\.5rem\)/u);
  });

  it('writes the row template as given', () => {
    render(<Box columns={['1fr', 120]} rows={[{ min: 'min-content', max: '1fr' }, 'auto']} dataTestId="rows" />);
    expect(allCss()).toContain('grid-template-columns:1fr 7.5rem;grid-template-rows:minmax(min-content, 1fr) auto');
  });

  it('names an inline-size container and queries it under each entry\'s width, in rem', () => {
    render(
      <Box container="board" dataTestId="screen">
        <Box direction="row" below={[{ width: 900, container: 'board', wrap: true }, { width: 1600, hidden: true }]} dataTestId="header" />
      </Box>,
    );
    expect(screen.getByTestId('screen')).toHaveStyle({ containerType: 'inline-size', containerName: 'box-board' });
    const css = allCss();
    expect(css).toMatch(/@container box-board \(width < 56\.25rem\)\{\.[\w-]+\{[^}]*;flex-wrap:wrap;\}\}/u);
    expect(css).toMatch(/@container \(width < 100rem\)\{\.[\w-]+\{display:none;\}\}/u);
  });

  it('switches a grid to one column under its line', () => {
    render(<Box columns={2} below={{ width: 700, columns: 1 }} dataTestId="narrow" />);
    expect(allCss()).toMatch(/@container \(width < 43\.75rem\)\{\.[\w-]+\{grid-template-columns:minmax\(0, 1fr\);\}\}/u);
  });

  it('draws a ring outside the box in px, in primary unless it names a colour', () => {
    render(<Box outline={{ width: 2 }} dataTestId="ring" />);
    expect(screen.getByTestId('ring')).toHaveStyle({ outlineWidth: '2px', outlineStyle: 'solid', outlineOffset: '0px' });
    expect(resolveBoxLayout({ outline: { width: 3, color: 'text', offset: 2 } }, ui)).toEqual({
      outlineWidth: 3,
      outlineStyle: 'solid',
      outlineColor: ui.palette.text.primary,
      outlineOffset: 2,
    });
  });

  it('draws the focus ring under :focus-visible only', () => {
    render(<Box component="button" focusRing={{ width: 3 }} dataTestId="focus" />);
    const button = screen.getByTestId('focus');
    expect(button.style.outlineWidth).toBe('');
    expect(allCss()).toMatch(/:focus-visible\{outline-width:3px;outline-style:solid;outline-color:[^;]+;outline-offset:0px;\}/u);
  });

  it('draws a border 1 to 4 px thick, on one edge or all, in the body ink', () => {
    render(<Box bordered="left" borderWidth={4} borderColor="primary" dataTestId="left" />);
    expect(screen.getByTestId('left')).toHaveStyle({ borderLeftWidth: '4px', borderTopWidth: '0px', borderStyle: 'solid' });
    expect(resolveBoxLayout({ bordered: true, borderWidth: 3, borderColor: 'text' }, ui)).toEqual({
      borderWidth: 3,
      borderStyle: 'solid',
      borderColor: ui.palette.text.primary,
    });
  });

  it('draws the border dashed when asked, and solid by default', () => {
    render(<Box bordered borderColor="divider" borderStyle="dashed" radius={6} dataTestId="paper" />);
    expect(screen.getByTestId('paper')).toHaveStyle({ borderTopWidth: '1px', borderStyle: 'dashed' });
    expect(resolveBoxLayout({ bordered: true, borderStyle: 'dashed' }, ui)).toEqual({
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: ui.palette.divider,
    });
    expect(resolveBoxLayout({ bordered: 'top', borderStyle: 'solid' }, ui)).toMatchObject({ borderStyle: 'solid', borderTopWidth: 1 });
    expect(resolveBoxLayout({ borderStyle: 'dashed' }, ui)).toEqual({});
  });

  it('draws opacity, and scale as a transform about its origin', () => {
    render(<Box opacity={0.4} scale={0.5} transformOrigin="top left" dataTestId="shrunk" />);
    expect(screen.getByTestId('shrunk')).toHaveStyle({ opacity: '0.4', transform: 'scale(0.5)', transformOrigin: 'top left' });
    expect(resolveBoxLayout({ opacity: 0.4, scale: 0.5, transformOrigin: 'top left' }, ui)).toEqual({ opacity: 0.4, scale: 0.5, transformOrigin: 'top left' });
    expect(resolveBoxLayout({ opacity: 3, scale: 0 }, ui)).toEqual({ opacity: 1 });
    expect(resolveBoxLayout({ opacity: -1, scale: Number.NaN }, ui)).toEqual({ opacity: 0 });
  });

  it('clips one axis at a time and sets the pointer', () => {
    render(<Box overflowX="hidden" cursor="pointer" dataTestId="axis" />);
    expect(screen.getByTestId('axis')).toHaveStyle({ overflowX: 'hidden', cursor: 'pointer' });
    expect(screen.getByTestId('axis').style.overflowY).toBe('');
  });

  it('writes an axis after the whole overflow, and a later entry over both', () => {
    const both = { overflowY: 'hidden', overflowX: 'hidden', overflow: 'hidden' } as const;
    expect(Object.keys(resolveBoxLayout(both, ui))).toEqual(['overflow', 'overflowX', 'overflowY']);
    render(<Box {...both} scroll dataTestId="both" />);
    expect(screen.getByTestId('both')).toHaveStyle({ overflowX: 'hidden', overflowY: 'auto' });
  });

  it('writes none of it when no new prop is set', () => {
    expect(resolveBoxLayout({ p: 1, gap: 1 }, ui)).toEqual(resolveBoxLayout({ p: 1, gap: 1 }, createUiTheme()));
    expect(resolveBoxLayout({ bordered: true }, ui)).toEqual({ borderWidth: 1, borderStyle: 'solid', borderColor: ui.palette.divider });
    expect(createTheme().typography.pxToRem(900)).toBe('56.25rem');
  });
});

describe('Box (web): inverse ground, wide and side borders, alignSelf, auto margins, rows below (FUT-7083)', () => {
  it('switches the row template under its line, in rem, as the stacked board needs', () => {
    const stacked = [{ min: 0, max: '1.55fr' }, { min: 0, max: '1fr' }] as const;
    const board: BoxBaseProps = { columns: 2, below: { width: 600, rows: stacked } };
    expect(applyBelow(board, withContainer(NO_CONTAINER, 'tv', 599)).props.rows).toEqual(stacked);
    render(<Box columns={2} rows={['auto']} below={{ width: 600, container: 'tv', columns: 1, rows: stacked }} dataTestId="board" />);
    expect(allCss()).toMatch(
      /@container box-tv \(width < 37\.5rem\)\{\.[\w-]+\{grid-template-columns:minmax\(0, 1fr\);grid-template-rows:minmax\(0, 1\.55fr\) minmax\(0, 1fr\);\}\}/u,
    );
  });

  it('writes a phoneOrTouch entry as the md-down-or-coarse-pointer media query, not a container query', () => {
    render(<Box below={{ phoneOrTouch: true, hidden: true }} dataTestId="separator" />);
    expect(allCss()).toMatch(/@media \(max-width:899\.95px\), ?\(pointer: coarse\)\{\.[\w-]+\{display:none;\}\}/u);
  });

  it('paints the action grounds as the theme gives them', () => {
    render(<Box bg="selected" dataTestId="chosen" />);
    expect(screen.getByTestId('chosen')).toHaveStyle({ backgroundColor: ui.palette.action.selected });
    expect(resolveBoxLayout({ bg: 'selected' }, ui)).toEqual({ backgroundColor: ui.palette.action.selected });
    expect(resolveBoxLayout({ bg: 'hover' }, ui)).toEqual({ backgroundColor: ui.palette.action.hover });
    const dark = createUiTheme({ mode: 'dark' });
    expect(resolveBoxLayout({ bg: 'hover' }, dark)).toEqual({ backgroundColor: dark.palette.action.hover });
  });

  it('paints the inverse ground in the body ink', () => {
    render(<Box bg="inverse" dataTestId="band" />);
    expect(screen.getByTestId('band')).toHaveStyle({ backgroundColor: ui.palette.text.primary });
    expect(resolveBoxLayout({ bg: 'inverse' }, ui)).toEqual({ backgroundColor: ui.palette.text.primary });
  });

  it('draws a border 5, 6 or 8 px thick, and a side stripe in a palette step', () => {
    render(<Box bordered="left" borderWidth={8} borderColor="danger" dataTestId="late" />);
    expect(screen.getByTestId('late')).toHaveStyle({ borderLeftWidth: '8px', borderTopWidth: '0px', borderLeftColor: ui.palette.danger.main });
    // The step named, held at the theme's number for a mark.
    expect(resolveBoxLayout({ bordered: 'left', borderWidth: 6, borderColor: 'info', borderStep: 'light' }, ui)).toMatchObject({
      borderLeftWidth: 6,
      borderColor: statedMark(ui, ui.palette.info.light),
    });
    expect(resolveBoxLayout({ bordered: true, borderWidth: 5, borderColor: 'danger', borderStep: 'dark' }, ui)).toMatchObject({
      borderWidth: 5,
      borderColor: statedMark(ui, ui.palette.danger.dark),
    });
    // A step names a palette colour's shade: the divider and the body ink have none.
    expect(resolveBoxLayout({ bordered: true, borderColor: 'divider', borderStep: 'light' }, ui)).toMatchObject({ borderColor: ui.palette.divider });
  });

  it('draws a transparent border that holds its width', () => {
    render(<Box bordered borderWidth={5} borderColor="transparent" dataTestId="row" />);
    const { borderTopWidth, borderTopStyle, borderColor } = getComputedStyle(screen.getByTestId('row'));
    expect([borderTopWidth, borderTopStyle, borderColor]).toEqual(['5px', 'solid', 'transparent']);
    expect(resolveBoxLayout({ bordered: true, borderWidth: 5, borderColor: 'transparent' }, ui)).toEqual({
      borderWidth: 5,
      borderStyle: 'solid',
      borderColor: 'transparent',
    });
  });

  it('draws the field edge, the divider walked to 3:1 on paper', () => {
    const edge = resolveFieldEdge(ui.palette.divider, ui.palette.background.paper);
    expect(edge).not.toBe(ui.palette.divider);
    expect(resolveBoxLayout({ bordered: true, borderColor: 'field' }, ui)).toEqual({ borderWidth: 1, borderStyle: 'solid', borderColor: edge });
    render(<Box bordered borderColor="field" dataTestId="chip" />);
    expect(getComputedStyle(screen.getByTestId('chip')).borderTopStyle).toBe('solid');
  });

  it('draws a grayscale box through a CSS filter, and none unless asked', () => {
    render(<Box grayscale bg="paper" dataTestId="offline" />);
    expect(screen.getByTestId('offline')).toHaveStyle({ filter: 'grayscale(1)' });
    expect(resolveBoxLayout({ grayscale: true }, ui)).toEqual({ filter: 'grayscale(1)' });
    expect(resolveBoxLayout({ grayscale: false }, ui)).toEqual({});
  });

  it('aligns itself across its parent, and pushes away with an auto margin', () => {
    render(<Box alignSelf="start" mt="auto" ml={2} dataTestId="footer" />);
    expect(screen.getByTestId('footer')).toHaveStyle({ alignSelf: 'flex-start', marginTop: 'auto', marginLeft: '16px' });
    expect(resolveBoxLayout({ alignSelf: 'stretch', mx: 'auto', mb: 'auto' }, ui)).toEqual({
      alignSelf: 'stretch',
      marginLeft: 'auto',
      marginRight: 'auto',
      marginBottom: 'auto',
    });
  });

  // Round 1 UI B1: an auto margin takes free room only in a flex parent, so the column that holds it is a flex column.
  it('pushes a box to the bottom of a flex column with mt auto', () => {
    render(
      <Box direction="column" height={200} dataTestId="column">
        <Box mt="auto" dataTestId="foot" />
      </Box>,
    );
    expect(screen.getByTestId('column')).toHaveStyle({ display: 'flex', flexDirection: 'column' });
    expect(screen.getByTestId('foot')).toHaveStyle({ marginTop: 'auto' });
  });
});

describe('Box (web): a width floor at the content (FUT-7256)', () => {
  it('resolves min-content as written, where a number stays design px', () => {
    expect(resolveBoxLayout({ minWidth: 'min-content' }, ui)).toEqual({ minWidth: 'min-content' });
    expect(resolveBoxLayout({ minWidth: 64 }, ui)).toEqual({ minWidth: 64 });
  });

  it('writes min-width: min-content on the element, beside a percentage cap', () => {
    render(<Box minWidth="min-content" maxWidth="100%" shrink={1} dataTestId="label" />);
    const className = screen.getByTestId('label').className.split(' ').find((name) => allCss().includes(`.${name}{`)) ?? '';
    const rule = new RegExp(`\\.${className}\\{[^}]*\\}`, 'u').exec(allCss())?.[0] ?? '';
    expect(rule).toContain('min-width:min-content');
    expect(rule).toContain('max-width:100%');
    expect(rule).toContain('flex-shrink:1');
  });

  it('keeps the numeric floor in rem, untouched by the new spelling', () => {
    render(<Box minWidth={0} dataTestId="cell" />);
    expect(screen.getByTestId('cell')).toHaveStyle({ minWidth: '0rem' });
  });
});

describe('Box (web): bleed (FUT-9273)', () => {
  it('keeps bleed for itself: no bleed attribute on the element and no unknown-prop warning', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      render(<Box bleed="end" dataTestId="kept" />);
      expect(screen.getByTestId('kept').hasAttribute('bleed')).toBe(false);
      expect(error).not.toHaveBeenCalled();
    } finally {
      error.mockRestore();
    }
  });
});
