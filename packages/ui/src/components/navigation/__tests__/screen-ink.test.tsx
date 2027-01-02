/**
 * A COLOUR A SCREEN WRITES ROUND A NAVIGATION PART STILL PAINTS IT (FUT-8234).
 *
 * The screen's rules stand before the library's in the page, so the library's ink may weigh no more than it did when MUI's rules
 * painted the part. The rules here have the least weight that won then. `Tabs` has its own file.
 */
import Box from '@mui/material/Box/index.js';
import { cleanup, render } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { webShell } from '../../../test-utils/__tests__/contrast-shell';
import { pageIn, readingsUnder, type State } from '../../../test-utils/__tests__/painted-words';
import { createUiTheme } from '../../../tokens/theme';
import { Stepper } from '../../data-display/Stepper/Stepper';
import { Accordion, AccordionSummary } from '../../layout/Accordion/Accordion';
import { Box as FilledBox } from '../../layout/Box/Box';
import { Breadcrumbs } from '../Breadcrumbs/Breadcrumbs';
import { Pagination } from '../Pagination/Pagination';
import type { PaginationVariant } from '../Pagination/Pagination.base';

const WRITTEN = 'rgb(1, 2, 3)';
const STATES: [string, State[]][] = [
  ['at rest', []],
  ['under a pointer', ['hover']],
  ['under a press', ['hover', 'active', 'held']],
  ['under a finger', ['active', 'held']],
  ['under the focus', ['focus-visible']],
];

const RULE = { color: WRITTEN, backgroundColor: WRITTEN, outline: `3px solid ${WRITTEN}`, boxShadow: `0 0 9px ${WRITTEN}` };

/** What `target` is painted in `states`, in a part that writes `selector` in the screen's colour. */
const painted = (part: React.ReactElement, selector: string, target: string, states: State[], property = 'color'): string | undefined => {
  render(webShell.wrap(createUiTheme(), <Box sx={{ [`& ${selector}`]: RULE }}>{part}</Box>));
  return pageIn(states).stated(document.querySelector(target) as Element, property);
};

afterEach(cleanup);

describe.each(['default', 'rounded', 'minimal', 'dots'] as const)('a %s list of pages', (variant: PaginationVariant) => {
  const ITEM = '.MuiPaginationItem-root';
  const list = <Pagination pageSizeLabel="Per page" page={2} count={3} onChange={() => undefined} variant={variant} />;
  const idle = variant === 'default' || variant === 'rounded' ? ITEM : ITEM.repeat(4);

  it.each(STATES)('has its numbers in the colour the screen writes, %s', (_, states) => {
    expect(painted(list, idle, `${ITEM}:not(.Mui-selected)`, states)).toBe(WRITTEN);
  });

  it.each(STATES)('has its current page in the colour and on the ground the screen writes, %s', (_, states) => {
    const current = `${ITEM.repeat(4)}.Mui-selected`;
    expect(painted(list, current, `${ITEM}.Mui-selected`, states)).toBe(WRITTEN);
    cleanup();
    expect(painted(list, current, `${ITEM}.Mui-selected`, states, 'background-color')).toBe(WRITTEN);
  });

  it.each(['backgroundColor', 'boxShadow'])('has the current page in the %s the screen writes for its focus', (property) => {
    const name = property === 'boxShadow' ? 'box-shadow' : 'background-color';
    expect(painted(list, `${ITEM}.Mui-selected.Mui-focusVisible`, `${ITEM}.Mui-selected`, ['focus-visible'], name)).toBe(RULE[property as keyof typeof RULE]);
  });

  it('wears the focus ring the screen writes', () => {
    expect(painted(list, `${ITEM}:focus-visible`, `${ITEM}:not(.Mui-selected)`, ['focus-visible'], 'outline')).toBe(RULE.outline);
  });
});

/** The press ripple as MUI lays it in `part`, which mounts it only when it is pressed. */
const rippleIn = (part: Element): Element[] => {
  const root = part.appendChild(document.createElement('span'));
  root.className = 'MuiTouchRipple-root';
  const wave = root.appendChild(document.createElement('span'));
  wave.className = 'MuiTouchRipple-ripple';
  return [root, wave];
};

describe.each(['default', 'rounded'] as const)('the current page of a %s list a screen paints', (variant) => {
  it.each([['a mouse', ['hover', 'active', 'held']], ['a finger', ['active', 'held']]] as [string, State[]][])('is held by %s with a ring in its own word, and nothing under it', (_, states) => {
    const list = <Pagination pageSizeLabel="Per page" page={2} count={3} onChange={() => undefined} variant={variant} />;
    render(webShell.wrap(createUiTheme(), <Box sx={{ '& .MuiPaginationItem-root.Mui-selected': RULE }}>{list}</Box>));
    const [root, wave] = rippleIn(document.querySelector('.Mui-selected') as Element) as [Element, Element];
    const pressed = pageIn(states);
    expect(pressed.stated(root, 'box-shadow')).toMatch(/^inset 0 0 0 \S+ currentcolor$/iu);
    expect(pressed.stated(wave, 'color')).toBe('transparent');
  });
});

describe('the current page of a minimal list', () => {
  it('is in the colour the screen writes for its hover', () => {
    const list = <Pagination pageSizeLabel="Per page" page={2} count={3} onChange={() => undefined} variant="minimal" />;
    const current = '.MuiPaginationItem-root.Mui-selected';
    expect(painted(list, `${current}:hover`, current, ['hover'])).toBe(WRITTEN);
  });
});

describe('a header of an Accordion', () => {
  const panel = (
    <Accordion>
      <AccordionSummary>Header</AccordionSummary>
    </Accordion>
  );

  it.each(STATES)('is in the colour the screen writes, %s', (_, states) => {
    expect(painted(panel, '.MuiAccordionSummary-root', '.MuiAccordionSummary-root', states)).toBe(WRITTEN);
  });

  it('has its icon in the colour the screen writes, under the focus', () => {
    const icon = '.MuiAccordionSummary-expandIconWrapper';
    expect(painted(panel, icon.repeat(2), icon, ['focus-visible'])).toBe(WRITTEN);
  });

  it('has the icon of an open one in the colour the screen writes, under the focus', () => {
    const open = (
      <Accordion defaultExpanded>
        <AccordionSummary>Header</AccordionSummary>
      </Accordion>
    );
    const icon = '.MuiAccordionSummary-expandIconWrapper';
    expect(painted(open, `${icon.repeat(2)}.Mui-expanded`, `${icon}.Mui-expanded`, ['focus-visible'])).toBe(WRITTEN);
  });
});

const HEADER = '.MuiAccordionSummary-root';
const ICON = '.MuiAccordionSummary-expandIconWrapper';
const PANELS = (['default', 'glass', 'bordered', 'separated'] as const).flatMap((variant) => [false, true].map((open) => ({ variant, open })));

describe.each([['a pointer', ['hover']], ['a press', ['hover', 'active', 'held']]] as [string, State[]][])('the icon of a header under the focus and %s', (_, more) => {
  it.each(PANELS)('goes with the word the screen writes, on the fill of a Box ($variant, open: $open)', ({ variant, open }) => {
    const panel = (
      <FilledBox bg="danger">
        <Accordion variant={variant} defaultExpanded={open}>
          <AccordionSummary>Header</AccordionSummary>
        </Accordion>
      </FilledBox>
    );
    render(webShell.wrap(createUiTheme(), <Box sx={{ [`& ${HEADER.repeat(4)}`]: { color: '#212121', backgroundColor: '#ffffff' } }}>{panel}</Box>));
    const glyph = document.querySelector(ICON) as Element;
    const [reading] = readingsUnder(glyph, { ground: '#ffffff', ink: '#212121' }, pageIn(['focus-visible', ...more]));
    expect(reading?.ratio).toBeGreaterThanOrEqual(3);
  });

  it.each(['default', 'glass', 'bordered', 'separated'] as const)('is the mark of an open one, in a closed one too (%s)', (variant) => {
    const panel = (
      <Accordion variant={variant}>
        <AccordionSummary>Header</AccordionSummary>
      </Accordion>
    );
    render(webShell.wrap(createUiTheme(), panel));
    const glyph = document.querySelector(ICON) as Element;
    const inks = [['hover'], ['focus-visible', ...more], ['focus-visible']].map((states) => pageIn(states as State[]).stated(glyph, 'color'));
    expect([inks[1] === inks[0], inks[1] === inks[2]]).toEqual([true, false]);
  });
});

describe('the icon of a header under the focus and a pointer at once', () => {
  const both: State[] = ['focus-visible', 'hover'];

  it('is held on the ground of the focus, which is the one painted then', () => {
    const inkIn = (open: boolean, states: State[]): string | undefined => {
      cleanup();
      const panel = (
        <Accordion defaultExpanded={open}>
          <AccordionSummary>Header</AccordionSummary>
        </Accordion>
      );
      render(webShell.wrap(createUiTheme(), <FilledBox tint={{ color: 'primary', alpha: 0.12 }}>{panel}</FilledBox>));
      return pageIn(states).stated(document.querySelector(ICON) as Element, 'color');
    };
    const held = inkIn(true, ['focus-visible']);
    expect([inkIn(false, both), inkIn(false, ['hover']) === held]).toEqual([held, false]);
  });

  it('is in the colour the screen writes for a header under a pointer', () => {
    const panel = (
      <Accordion>
        <AccordionSummary>Header</AccordionSummary>
      </Accordion>
    );
    expect(painted(panel, `${HEADER}:hover ${ICON}`, ICON, both)).toBe(WRITTEN);
  });
});

describe('a link of a trail', () => {
  const trail = <Breadcrumbs copy={{ showMore: 'More', moreItems: 'More items' }} items={[{ label: 'Home', href: '#home' }, { label: 'Here', active: true }]} />;

  it.each(STATES)('is in the colour the screen writes, %s', (_, states) => {
    // The hover changed the colour before, so a rule for the link at rest loses to it under a pointer.
    expect(painted(trail, states.includes('hover') ? 'a[href]' : 'a', 'a[href]', states)).toBe(WRITTEN);
  });
});

describe('a caption of a step', () => {
  const steps = <Stepper steps={[{ id: 'a', label: 'Now', description: 'today' }]} activeId="a" completed={new Set()} onStepChange={() => undefined} />;

  it('is in the colour the screen writes', () => {
    expect(painted(steps, '.stepper-caption', '.stepper-caption', [])).toBe(WRITTEN);
  });

  it('is in the quiet ink of the theme where the screen writes none', () => {
    expect(painted(steps, '.nothing', '.stepper-caption', [])).toBe(createUiTheme().palette.text.secondary);
  });
});
