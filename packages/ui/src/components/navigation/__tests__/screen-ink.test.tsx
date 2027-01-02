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
import { pageIn, type State } from '../../../test-utils/__tests__/painted-words';
import { createUiTheme } from '../../../tokens/theme';
import { Stepper } from '../../data-display/Stepper/Stepper';
import { Accordion, AccordionSummary } from '../../layout/Accordion/Accordion';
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
