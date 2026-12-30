import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text, View } from 'react-native';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { UiThemeContext } from '../../../provider/ui-theme-context';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { isAsTyped } from '../../../tokens/page-around';

/** What a Box adds to the tree for its ground (native): nothing where it states none (FUT-9368). */

interface Fiber {
  type: unknown;
  return: Fiber | null;
}

/** How many theme providers stand over the element, up to the root. */
function providersOver(id: string): number {
  const node = screen.getByTestId(id) as unknown as Record<string, Fiber>;
  const key = Object.keys(node).find((name) => name.startsWith('__reactFiber$')) as string;
  let count = 0;
  for (let at: Fiber | null = node[key] ?? null; at !== null; at = at.return) {
    // React 19 names the context itself, React 18 a provider that points at it.
    if (at.type === UiThemeContext || (at.type as { _context?: unknown } | null)?._context === UiThemeContext) count += 1;
  }
  return count;
}

const child = <Text testID="child">One</Text>;
const over = (box: React.ReactElement): number => {
  render(<React.Fragment><View testID="around" />{box}</React.Fragment>);
  return providersOver('child') - providersOver('around');
};

let mounts = 0;
/** Content with a state of its own: the number of the mount it was made at. */
function Kept() {
  const [mount] = React.useState(() => (mounts += 1));
  return <Text testID="kept">{mount}</Text>;
}
const keptAt = (): string | null => screen.getByTestId('kept').textContent;

describe('Box (native): a provider only for a ground', () => {
  it.each([
    ['nothing', {}],
    ['a layout', { p: 2, gap: 1, direction: 'row' }],
    ['an edge and a corner', { bordered: true, radius: 'md' }],
    ['a container and a below', { container: 'host', below: { width: 100, hidden: true } }],
  ] as [string, BoxProps][])('adds none for %s', (_name, props) => {
    expect(over(<Box {...props}>{child}</Box>)).toBe(0);
  });

  it('adds none however deep the Boxes nest', () => {
    expect(over(<Box><Box p={1}><Box gap={1}>{child}</Box></Box></Box>)).toBe(0);
  });

  it.each([
    ['a page', { bg: 'paper' }],
    ['a fill', { bg: 'primary' }],
    ['a wash', { tint: { color: 'text', alpha: 0.04 } }],
    ['a ground that is off now', { bg: undefined }],
  ] as [string, BoxProps][])('adds one for %s', (_name, props) => {
    expect(over(<Box {...props}>{child}</Box>)).toBe(1);
  });
});

describe('Box (native): content keeps its state while the ground changes', () => {
  const steps: [string, BoxProps, BoxProps][] = [
    ['off to a fill', { bg: undefined }, { bg: 'inverse' }],
    ['a fill to off', { bg: 'inverse' }, { bg: undefined }],
    ['a fill to no prop at all', { bg: 'inverse' }, {}],
    ['paper to a fill', { bg: 'paper' }, { bg: 'primary' }],
    ['no prop to a wash on the page', {}, { tint: { color: 'text', alpha: 0.04 } }],
    ['no prop to paper on the page', {}, { bg: 'paper' }],
    ['a wash to no prop', { tint: { color: 'text', alpha: 0.04 } }, {}],
  ];
  it.each(steps)('%s', (_name, from, to) => {
    const at = (props: BoxProps) => <React.Fragment><Box {...props}><Kept /></Box></React.Fragment>;
    const { rerender } = render(at(from));
    const first = keptAt();
    rerender(at(to));
    expect(keptAt()).toBe(first);
    rerender(at(to));
    expect(keptAt()).toBe(first);
  });

  it('inside a plain Box, and inside one with a wash, when the Box around turns to a fill', () => {
    const at = (bg: BoxProps['bg']) => (
      <React.Fragment><Box bg={bg}><Box p={1}><Box tint={{ color: 'text', alpha: 0.04 }}><Kept /></Box></Box></Box></React.Fragment>
    );
    const { rerender } = render(at(undefined));
    const first = keptAt();
    rerender(at('inverse'));
    expect(keptAt()).toBe(first);
  });
});

describe('Box (native): a ground still reaches the content', () => {
  const seen: Record<string, boolean> = {};
  const Probe = ({ at }: { at: string }) => {
    seen[at] = isAsTyped(useUiTheme());
    return null;
  };

  it('through plain Boxes, back on paper, and on a fill inside a fill', () => {
    render(
      <React.Fragment>
        <Box p={1}><Probe at="page" /></Box>
        <Box bg="inverse">
          <Box p={1}><Box><Probe at="plain" /></Box></Box>
          <Box bg="paper"><Box><Probe at="paper" /></Box></Box>
          <Box bg="primary"><Box><Probe at="nested" /></Box></Box>
        </Box>
      </React.Fragment>,
    );
    expect(seen).toEqual({ page: false, plain: true, paper: false, nested: true });
  });

  it('from a fill that arrives by a prop the Box did not have', () => {
    const at = (props: BoxProps) => <React.Fragment><Box {...props}><Probe at="late" /></Box></React.Fragment>;
    const { rerender } = render(at({}));
    expect(seen.late).toBe(false);
    rerender(at({ bg: 'primary' }));
    expect(seen.late).toBe(true);
    rerender(at({}));
    expect(seen.late).toBe(false);
  });
});
