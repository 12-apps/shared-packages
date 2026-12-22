import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxElement } from './box-element';
import type { BoxProps } from './Box.types';
import { Stack } from '../Stack/Stack';
import type { StackProps } from '../Stack/Stack.types';

/**
 * `component` on the web `Box` and `Stack` (FUT-7891). The type half is what
 * `pnpm check-types` compiles: every `@ts-expect-error` below fails it if the
 * call it marks starts to compile.
 */

const ELEMENTS = [
  'div',
  'span',
  'p',
  'section',
  'article',
  'aside',
  'header',
  'footer',
  'main',
  'nav',
  'figure',
  'figcaption',
  'address',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'small',
  's',
  'mark',
  'code',
  'pre',
  'kbd',
  'output',
  'blockquote',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'label',
  'time',
  'fieldset',
  'legend',
  'details',
  'summary',
  'table',
  'caption',
  'colgroup',
  'col',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
] as const satisfies readonly BoxElement[];

/** Each element with its own attribute and its own ref: compiled, never rendered. */
export function typed(): React.ReactElement {
  return (
    <>
      <Box component="div" ref={React.createRef<HTMLDivElement>()} title="t" />
      <Stack component="div" ref={React.createRef<HTMLDivElement>()} title="t" />
      <Box component="span" ref={React.createRef<HTMLSpanElement>()} title="t" />
      <Stack component="span" ref={React.createRef<HTMLSpanElement>()} title="t" />
      <Box component="p" ref={React.createRef<HTMLParagraphElement>()} title="t" />
      <Stack component="p" ref={React.createRef<HTMLParagraphElement>()} title="t" />
      <Box component="section" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="section" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="article" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="article" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="aside" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="aside" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="header" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="header" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="footer" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="footer" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="main" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="main" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="nav" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="nav" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="figure" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="figure" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="figcaption" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="figcaption" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="address" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="address" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="h1" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Stack component="h1" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Box component="h2" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Stack component="h2" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Box component="h3" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Stack component="h3" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Box component="h4" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Stack component="h4" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Box component="h5" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Stack component="h5" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Box component="h6" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Stack component="h6" ref={React.createRef<HTMLHeadingElement>()} title="t" />
      <Box component="strong" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="strong" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="b" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="b" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="em" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="em" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="small" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="small" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="s" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="s" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="mark" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="mark" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="code" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="code" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="pre" ref={React.createRef<HTMLPreElement>()} title="t" />
      <Stack component="pre" ref={React.createRef<HTMLPreElement>()} title="t" />
      <Box component="kbd" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="kbd" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="output" ref={React.createRef<HTMLOutputElement>()} htmlFor="x" />
      <Stack component="output" ref={React.createRef<HTMLOutputElement>()} htmlFor="x" />
      <Box component="blockquote" ref={React.createRef<HTMLQuoteElement>()} cite="c" />
      <Stack component="blockquote" ref={React.createRef<HTMLQuoteElement>()} cite="c" />
      <Box component="ul" ref={React.createRef<HTMLUListElement>()} title="t" />
      <Stack component="ul" ref={React.createRef<HTMLUListElement>()} title="t" />
      <Box component="ol" ref={React.createRef<HTMLOListElement>()} start={3} reversed />
      <Stack component="ol" ref={React.createRef<HTMLOListElement>()} start={3} reversed />
      <Box component="li" ref={React.createRef<HTMLLIElement>()} value={3} />
      <Stack component="li" ref={React.createRef<HTMLLIElement>()} value={3} />
      <Box component="dl" ref={React.createRef<HTMLDListElement>()} title="t" />
      <Stack component="dl" ref={React.createRef<HTMLDListElement>()} title="t" />
      <Box component="dt" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="dt" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="dd" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="dd" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="label" ref={React.createRef<HTMLLabelElement>()} htmlFor="x" />
      <Stack component="label" ref={React.createRef<HTMLLabelElement>()} htmlFor="x" />
      <Box component="time" ref={React.createRef<HTMLTimeElement>()} dateTime="2026-01-01" />
      <Stack component="time" ref={React.createRef<HTMLTimeElement>()} dateTime="2026-01-01" />
      <Box component="fieldset" ref={React.createRef<HTMLFieldSetElement>()} disabled />
      <Stack component="fieldset" ref={React.createRef<HTMLFieldSetElement>()} disabled />
      <Box component="legend" ref={React.createRef<HTMLLegendElement>()} title="t" />
      <Stack component="legend" ref={React.createRef<HTMLLegendElement>()} title="t" />
      <Box component="details" ref={React.createRef<HTMLDetailsElement>()} open />
      <Stack component="details" ref={React.createRef<HTMLDetailsElement>()} open />
      <Box component="summary" ref={React.createRef<HTMLElement>()} title="t" />
      <Stack component="summary" ref={React.createRef<HTMLElement>()} title="t" />
      <Box component="table" ref={React.createRef<HTMLTableElement>()} title="t" />
      <Stack component="table" ref={React.createRef<HTMLTableElement>()} title="t" />
      <Box component="caption" ref={React.createRef<HTMLTableCaptionElement>()} title="t" />
      <Stack component="caption" ref={React.createRef<HTMLTableCaptionElement>()} title="t" />
      <Box component="colgroup" ref={React.createRef<HTMLTableColElement>()} span={2} />
      <Stack component="colgroup" ref={React.createRef<HTMLTableColElement>()} span={2} />
      <Box component="col" ref={React.createRef<HTMLTableColElement>()} span={2} />
      <Stack component="col" ref={React.createRef<HTMLTableColElement>()} span={2} />
      <Box component="thead" ref={React.createRef<HTMLTableSectionElement>()} title="t" />
      <Stack component="thead" ref={React.createRef<HTMLTableSectionElement>()} title="t" />
      <Box component="tbody" ref={React.createRef<HTMLTableSectionElement>()} title="t" />
      <Stack component="tbody" ref={React.createRef<HTMLTableSectionElement>()} title="t" />
      <Box component="tfoot" ref={React.createRef<HTMLTableSectionElement>()} title="t" />
      <Stack component="tfoot" ref={React.createRef<HTMLTableSectionElement>()} title="t" />
      <Box component="tr" ref={React.createRef<HTMLTableRowElement>()} title="t" />
      <Stack component="tr" ref={React.createRef<HTMLTableRowElement>()} title="t" />
      <Box component="td" ref={React.createRef<HTMLTableCellElement>()} colSpan={2} rowSpan={2} />
      <Stack component="td" ref={React.createRef<HTMLTableCellElement>()} colSpan={2} rowSpan={2} />
      <Box component="th" ref={React.createRef<HTMLTableCellElement>()} scope="col" colSpan={2} />
      <Stack component="th" ref={React.createRef<HTMLTableCellElement>()} scope="col" colSpan={2} />
    </>
  );
}

/** Each element refusing an attribute that is another's. */
export function refused(): React.ReactElement {
  return (
    <>
      {/* @ts-expect-error a `div` has no such attribute */}
      <Box component="div" htmlFor="x" />
      {/* @ts-expect-error a `div` has no such attribute */}
      <Stack component="div" htmlFor="x" />
      {/* @ts-expect-error a `span` has no such attribute */}
      <Box component="span" colSpan={2} />
      {/* @ts-expect-error a `span` has no such attribute */}
      <Stack component="span" colSpan={2} />
      {/* @ts-expect-error a `p` has no such attribute */}
      <Box component="p" htmlFor="x" />
      {/* @ts-expect-error a `p` has no such attribute */}
      <Stack component="p" htmlFor="x" />
      {/* @ts-expect-error a `section` has no such attribute */}
      <Box component="section" open />
      {/* @ts-expect-error a `section` has no such attribute */}
      <Stack component="section" open />
      {/* @ts-expect-error a `article` has no such attribute */}
      <Box component="article" dateTime="x" />
      {/* @ts-expect-error a `article` has no such attribute */}
      <Stack component="article" dateTime="x" />
      {/* @ts-expect-error a `aside` has no such attribute */}
      <Box component="aside" scope="col" />
      {/* @ts-expect-error a `aside` has no such attribute */}
      <Stack component="aside" scope="col" />
      {/* @ts-expect-error a `header` has no such attribute */}
      <Box component="header" htmlFor="x" />
      {/* @ts-expect-error a `header` has no such attribute */}
      <Stack component="header" htmlFor="x" />
      {/* @ts-expect-error a `footer` has no such attribute */}
      <Box component="footer" colSpan={2} />
      {/* @ts-expect-error a `footer` has no such attribute */}
      <Stack component="footer" colSpan={2} />
      {/* @ts-expect-error a `main` has no such attribute */}
      <Box component="main" open />
      {/* @ts-expect-error a `main` has no such attribute */}
      <Stack component="main" open />
      {/* @ts-expect-error a `nav` has no such attribute */}
      <Box component="nav" dateTime="x" />
      {/* @ts-expect-error a `nav` has no such attribute */}
      <Stack component="nav" dateTime="x" />
      {/* @ts-expect-error a `figure` has no such attribute */}
      <Box component="figure" htmlFor="x" />
      {/* @ts-expect-error a `figure` has no such attribute */}
      <Stack component="figure" htmlFor="x" />
      {/* @ts-expect-error a `figcaption` has no such attribute */}
      <Box component="figcaption" scope="col" />
      {/* @ts-expect-error a `figcaption` has no such attribute */}
      <Stack component="figcaption" scope="col" />
      {/* @ts-expect-error a `address` has no such attribute */}
      <Box component="address" htmlFor="x" />
      {/* @ts-expect-error a `address` has no such attribute */}
      <Stack component="address" htmlFor="x" />
      {/* @ts-expect-error a `h1` has no such attribute */}
      <Box component="h1" htmlFor="x" />
      {/* @ts-expect-error a `h1` has no such attribute */}
      <Stack component="h1" htmlFor="x" />
      {/* @ts-expect-error a `h2` has no such attribute */}
      <Box component="h2" htmlFor="x" />
      {/* @ts-expect-error a `h2` has no such attribute */}
      <Stack component="h2" htmlFor="x" />
      {/* @ts-expect-error a `h3` has no such attribute */}
      <Box component="h3" htmlFor="x" />
      {/* @ts-expect-error a `h3` has no such attribute */}
      <Stack component="h3" htmlFor="x" />
      {/* @ts-expect-error a `h4` has no such attribute */}
      <Box component="h4" htmlFor="x" />
      {/* @ts-expect-error a `h4` has no such attribute */}
      <Stack component="h4" htmlFor="x" />
      {/* @ts-expect-error a `h5` has no such attribute */}
      <Box component="h5" htmlFor="x" />
      {/* @ts-expect-error a `h5` has no such attribute */}
      <Stack component="h5" htmlFor="x" />
      {/* @ts-expect-error a `h6` has no such attribute */}
      <Box component="h6" htmlFor="x" />
      {/* @ts-expect-error a `h6` has no such attribute */}
      <Stack component="h6" htmlFor="x" />
      {/* @ts-expect-error a `strong` has no such attribute */}
      <Box component="strong" colSpan={2} />
      {/* @ts-expect-error a `strong` has no such attribute */}
      <Stack component="strong" colSpan={2} />
      {/* @ts-expect-error a `b` has no such attribute */}
      <Box component="b" open />
      {/* @ts-expect-error a `b` has no such attribute */}
      <Stack component="b" open />
      {/* @ts-expect-error a `em` has no such attribute */}
      <Box component="em" htmlFor="x" />
      {/* @ts-expect-error a `em` has no such attribute */}
      <Stack component="em" htmlFor="x" />
      {/* @ts-expect-error a `small` has no such attribute */}
      <Box component="small" dateTime="x" />
      {/* @ts-expect-error a `small` has no such attribute */}
      <Stack component="small" dateTime="x" />
      {/* @ts-expect-error a `s` has no such attribute */}
      <Box component="s" scope="col" />
      {/* @ts-expect-error a `s` has no such attribute */}
      <Stack component="s" scope="col" />
      {/* @ts-expect-error a `mark` has no such attribute */}
      <Box component="mark" htmlFor="x" />
      {/* @ts-expect-error a `mark` has no such attribute */}
      <Stack component="mark" htmlFor="x" />
      {/* @ts-expect-error a `code` has no such attribute */}
      <Box component="code" colSpan={2} />
      {/* @ts-expect-error a `code` has no such attribute */}
      <Stack component="code" colSpan={2} />
      {/* @ts-expect-error a `pre` has no such attribute */}
      <Box component="pre" open />
      {/* @ts-expect-error a `pre` has no such attribute */}
      <Stack component="pre" open />
      {/* @ts-expect-error a `kbd` has no such attribute */}
      <Box component="kbd" htmlFor="x" />
      {/* @ts-expect-error a `kbd` has no such attribute */}
      <Stack component="kbd" htmlFor="x" />
      {/* @ts-expect-error a `output` has no such attribute */}
      <Box component="output" dateTime="x" />
      {/* @ts-expect-error a `output` has no such attribute */}
      <Stack component="output" dateTime="x" />
      {/* @ts-expect-error a `blockquote` has no such attribute */}
      <Box component="blockquote" htmlFor="x" />
      {/* @ts-expect-error a `blockquote` has no such attribute */}
      <Stack component="blockquote" htmlFor="x" />
      {/* @ts-expect-error a `ul` has no such attribute */}
      <Box component="ul" colSpan={2} />
      {/* @ts-expect-error a `ul` has no such attribute */}
      <Stack component="ul" colSpan={2} />
      {/* @ts-expect-error a `ol` has no such attribute */}
      <Box component="ol" htmlFor="x" />
      {/* @ts-expect-error a `ol` has no such attribute */}
      <Stack component="ol" htmlFor="x" />
      {/* @ts-expect-error a `li` has no such attribute */}
      <Box component="li" htmlFor="x" />
      {/* @ts-expect-error a `li` has no such attribute */}
      <Stack component="li" htmlFor="x" />
      {/* @ts-expect-error a `dl` has no such attribute */}
      <Box component="dl" open />
      {/* @ts-expect-error a `dl` has no such attribute */}
      <Stack component="dl" open />
      {/* @ts-expect-error a `dt` has no such attribute */}
      <Box component="dt" htmlFor="x" />
      {/* @ts-expect-error a `dt` has no such attribute */}
      <Stack component="dt" htmlFor="x" />
      {/* @ts-expect-error a `dd` has no such attribute */}
      <Box component="dd" scope="col" />
      {/* @ts-expect-error a `dd` has no such attribute */}
      <Stack component="dd" scope="col" />
      {/* @ts-expect-error a `label` has no such attribute */}
      <Box component="label" colSpan={2} />
      {/* @ts-expect-error a `label` has no such attribute */}
      <Stack component="label" colSpan={2} />
      {/* @ts-expect-error a `time` has no such attribute */}
      <Box component="time" htmlFor="x" />
      {/* @ts-expect-error a `time` has no such attribute */}
      <Stack component="time" htmlFor="x" />
      {/* @ts-expect-error a `fieldset` has no such attribute */}
      <Box component="fieldset" open />
      {/* @ts-expect-error a `fieldset` has no such attribute */}
      <Stack component="fieldset" open />
      {/* @ts-expect-error a `legend` has no such attribute */}
      <Box component="legend" htmlFor="x" />
      {/* @ts-expect-error a `legend` has no such attribute */}
      <Stack component="legend" htmlFor="x" />
      {/* @ts-expect-error a `details` has no such attribute */}
      <Box component="details" htmlFor="x" />
      {/* @ts-expect-error a `details` has no such attribute */}
      <Stack component="details" htmlFor="x" />
      {/* @ts-expect-error a `summary` has no such attribute */}
      <Box component="summary" open />
      {/* @ts-expect-error a `summary` has no such attribute */}
      <Stack component="summary" open />
      {/* @ts-expect-error a `table` has no such attribute */}
      <Box component="table" colSpan={2} />
      {/* @ts-expect-error a `table` has no such attribute */}
      <Stack component="table" colSpan={2} />
      {/* @ts-expect-error a `caption` has no such attribute */}
      <Box component="caption" colSpan={2} />
      {/* @ts-expect-error a `caption` has no such attribute */}
      <Stack component="caption" colSpan={2} />
      {/* @ts-expect-error a `colgroup` has no such attribute */}
      <Box component="colgroup" colSpan={2} />
      {/* @ts-expect-error a `colgroup` has no such attribute */}
      <Stack component="colgroup" colSpan={2} />
      {/* @ts-expect-error a `col` has no such attribute */}
      <Box component="col" scope="col" />
      {/* @ts-expect-error a `col` has no such attribute */}
      <Stack component="col" scope="col" />
      {/* @ts-expect-error a `thead` has no such attribute */}
      <Box component="thead" colSpan={2} />
      {/* @ts-expect-error a `thead` has no such attribute */}
      <Stack component="thead" colSpan={2} />
      {/* @ts-expect-error a `tbody` has no such attribute */}
      <Box component="tbody" open />
      {/* @ts-expect-error a `tbody` has no such attribute */}
      <Stack component="tbody" open />
      {/* @ts-expect-error a `tfoot` has no such attribute */}
      <Box component="tfoot" scope="col" />
      {/* @ts-expect-error a `tfoot` has no such attribute */}
      <Stack component="tfoot" scope="col" />
      {/* @ts-expect-error a `tr` has no such attribute */}
      <Box component="tr" colSpan={2} />
      {/* @ts-expect-error a `tr` has no such attribute */}
      <Stack component="tr" colSpan={2} />
      {/* @ts-expect-error a `td` has no such attribute */}
      <Box component="td" htmlFor="x" />
      {/* @ts-expect-error a `td` has no such attribute */}
      <Stack component="td" htmlFor="x" />
      {/* @ts-expect-error a `th` has no such attribute */}
      <Box component="th" htmlFor="x" />
      {/* @ts-expect-error a `th` has no such attribute */}
      <Stack component="th" htmlFor="x" />
    </>
  );
}

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

/** What a host reads back off the component is what it was before `component` was typed. */
export const readBack: [
  Same<React.ComponentProps<typeof Box>['radius'], BoxProps['radius']>,
  Same<React.ComponentProps<typeof Box>['component'], BoxProps['component']>,
  Same<React.ComponentProps<typeof Stack>['radius'], StackProps['radius']>,
  Same<Parameters<typeof Box>[0]['radius'], BoxProps['radius']>,
] = [true, true, true, true];

/**
 * The forms that compiled before still do, a deprecated `component` among them.
 * (`BoxProps` types its own `ref` as `unknown`, so a spread of it names the ref
 * after, and a slot drops it: both as before `component` was typed.)
 */
export function unchanged(props: BoxProps, stack: StackProps, tag: React.ElementType): React.ReactElement {
  const slot: React.ComponentType<Omit<BoxProps, 'ref'>> = Box;
  const stackSlot: React.ComponentType<Omit<StackProps, 'ref'>> = Stack;
  const ref = React.createRef<HTMLDivElement>();
  const { ref: _box, ...box } = props;
  const { ref: _stack, ...column } = stack;
  return (
    <>
      <Box component="button" onClick={() => undefined} />
      <Box component="form" onSubmit={(event) => event.preventDefault()} />
      <Box component={tag} />
      <Stack component="button" />
      <Stack component={tag} />
      <Box component="li" ref={ref} />
      <Box {...props} ref={ref} />
      <Stack {...stack} ref={ref} />
      <Box {...box} radius="1.5x" />
      <Stack {...column} radius="50%" />
      {React.createElement(slot, box)}
      {React.createElement(stackSlot, column)}
      {React.createElement(Box, { ...box, ref })}
    </>
  );
}

/** An inline callback beside a `component` keeps its parameter's type, a union of elements included. */
export function inline(wide: boolean): React.ReactElement {
  return (
    <>
      <Box component={wide ? 'div' : 'section'} onClick={(event) => event.currentTarget.scrollIntoView()} />
      <Box component={wide ? 'ul' : 'ol'} onClick={(event) => event.currentTarget.scrollIntoView()} />
      <Stack component={wide ? 'div' : 'section'} onClick={(event) => event.currentTarget.scrollIntoView()} />
      <Stack component={wide ? 'ul' : 'ol'} onKeyDown={(event) => event.key} />
      <Box component={wide ? 'ul' : 'ol'} ref={(node) => node?.scrollIntoView()} />
      <Stack component={wide ? 'ul' : 'ol'} ref={(node) => node?.scrollIntoView()} />
      <Box
        component="li"
        ref={(node) => {
          if (node) node.scrollIntoView();
        }}
      />
      <Box
        component="div"
        ref={(node) => {
          void node;
        }}
      />
      <Stack
        component="li"
        ref={(node) => {
          void node;
        }}
      />
      <Stack
        component="div"
        ref={(node) => {
          void node;
        }}
      />
    </>
  );
}

/** Events and `sx` are typed by the element; a corner has its own spellings. */
export function contextual(): React.ReactElement {
  return (
    <>
      <Box
        component="li"
        radius="rem(12)"
        sx={(theme) => ({ color: theme.palette.primary.main })}
        onClick={(event) => {
          const own: HTMLLIElement = event.currentTarget;
          return own;
        }}
      />
      <Box component="h2" radius="50%" />
      <Stack component="ul" radius="0.75x" direction="row" />
      <Box radius="2.5x" />
      {/* @ts-expect-error a list item's ref is no `span` ref */}
      <Box component="li" ref={React.createRef<HTMLSpanElement>()} />
      {/* @ts-expect-error no such corner */}
      <Box radius="round" />
      {/* @ts-expect-error no such corner */}
      <Stack radius="12px" />
    </>
  );
}

describe('Box and Stack `component` (web)', () => {
  /** Where a table part is valid HTML: each of the two is drawn in a parent of its own. */
  const PARENTS: Partial<Record<BoxElement, string>> = {
    caption: 'table', colgroup: 'table', col: 'colgroup', thead: 'table', tbody: 'table', tfoot: 'table', tr: 'tbody', td: 'tr', th: 'tr',
  };
  const host = (element: BoxElement): HTMLElement => document.body.appendChild(document.createElement(PARENTS[element] ?? 'div'));

  it.each(ELEMENTS)('draws a %s', (element) => {
    const box = render(<Box component={element} />, { container: host(element) });
    const stack = render(<Stack component={element} />, { container: host(element) });
    for (const { container } of [box, stack]) {
      expect(container.firstElementChild?.tagName).toBe(element.toUpperCase());
      container.remove();
    }
  });

  it('passes the element its own attributes and ref', () => {
    const ref = React.createRef<HTMLLabelElement>();
    render(<Box component="label" htmlFor="field" ref={ref} dataTestId="label" />);
    expect(screen.getByTestId('label')).toHaveAttribute('for', 'field');
    expect(ref.current).toBe(screen.getByTestId('label'));
  });

  it('keeps drawing a deprecated value', () => {
    render(<Box component="button" dataTestId="button" />);
    expect(screen.getByTestId('button').tagName).toBe('BUTTON');
  });
});
