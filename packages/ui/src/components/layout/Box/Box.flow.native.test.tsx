import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { ContainerScope } from './box-container.native';
import { sharesLine } from './box-inline';
import type { InlineLevel } from '../../../platform/inline-level';
import { BoxButton } from '../BoxButton/BoxButton.native';
import { BoxForm } from '../BoxForm/BoxForm.native';
import { Button } from '../../form/Button/Button.native';
import { Stack } from '../Stack/Stack.native';

/** `flow` and `plain`, native half: no line of text and no browser look, so `inline` is a start and `none` is no view. */

const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
const child = <Text testID="child">One</Text>;

describe('Box (native): flow', () => {
  it('inline sits at the start of its line, and the box\'s own alignSelf wins', () => {
    render(<><Box flow="inline" dataTestId="box" /><Box flow="inline" alignSelf="end" dataTestId="own" /></>);
    expect(styleOf('box').alignSelf).toBe('flex-start');
    expect(styleOf('own').alignSelf).toBe('flex-end');
  });

  it('block and no flow draw the same view', () => {
    render(<><Box flow="block" p={1} dataTestId="box" /><Box p={1} dataTestId="unset" /></>);
    expect(styleOf('box').alignSelf).not.toBe('flex-start');
    expect(screen.getByTestId('box').className).toBe(screen.getByTestId('unset').className);
    expect(screen.getByTestId('box').getAttribute('style')).toBe(screen.getByTestId('unset').getAttribute('style'));
  });

  it('none draws the children and no view', () => {
    render(<Box dataTestId="parent"><Box flow="none" p={2} bg="paper">{child}</Box></Box>);
    expect(screen.getByTestId('child').parentElement).toBe(screen.getByTestId('parent'));
  });

  it('none in a grid gives each child a cell of its own', () => {
    render(
      <Box columns={2} dataTestId="grid">
        <Box flow="none"><Text testID="a">A</Text><Text testID="b">B</Text></Box>
        <Stack flow="none"><Text testID="c">C</Text></Stack>
      </Box>,
    );
    const cells = ['a', 'b', 'c'].map((id) => screen.getByTestId(id).parentElement);
    expect(new Set(cells).size).toBe(3);
    for (const cell of cells) expect(cell?.parentElement).toBe(cells[0]?.parentElement);
  });

  it('a grid keeps closed what would lose something: another component, a below, a divider', () => {
    const Own = ({ children }: { flow: 'none'; children: React.ReactNode }): React.ReactElement => <Text testID="own">{children}</Text>;
    render(
      <Box columns={2}>
        <Own flow="none">Own</Own>
        <Box flow="none" below={{ width: 600, hidden: true }}><Text testID="a">A</Text><Text testID="b">B</Text></Box>
        <Stack flow="none" divider={<Text testID="line">-</Text>}><Text>C</Text><Text>D</Text></Stack>
      </Box>,
    );
    expect(screen.getByTestId('own').textContent).toBe('Own');
    expect(screen.getByTestId('a').parentElement).toBe(screen.getByTestId('b').parentElement);
    expect(screen.getAllByTestId('line')).toHaveLength(1);
  });

  it('a form with no box in a grid still submits', () => {
    const onSubmit = vi.fn();
    render(<Box columns={2}><BoxForm flow="none" onSubmit={onSubmit}><BoxButton type="submit"><Text>Send</Text></BoxButton></BoxForm></Box>);
    fireEvent.click(screen.getByRole('button'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('none in a row leaves a full-width button the free room, as with no box round it', () => {
    const growth = (id: string): string => styleOf(id).flexGrow;
    render(
      <>
        <Box direction="row"><Text>Total</Text><Button fullWidth dataTestId="bare">Pay</Button></Box>
        <Box direction="row"><Text>Total</Text><Box flow="none"><Button fullWidth dataTestId="unboxed">Pay</Button></Box></Box>
        <Box direction="row"><Text>Total</Text><Box><Button fullWidth dataTestId="boxed">Pay</Button></Box></Box>
      </>,
    );
    expect(growth('unboxed')).toBe(growth('bare'));
    expect(growth('unboxed')).not.toBe(growth('boxed'));
  });

  it('none with a below hides and shows its children without mounting them again', () => {
    const mounts: string[] = [];
    function Counted(): React.ReactElement {
      React.useEffect(() => { mounts.push('mounted'); }, []);
      return <Text testID="child">One</Text>;
    }
    const at = (width: number): React.ReactElement => (
      <ContainerScope name="panel" width={width}>
        <Box flow="none" below={{ width: 600, hidden: true }}><Counted /></Box>
      </ContainerScope>
    );
    const holder = (): string => getComputedStyle(screen.getByTestId('child').parentElement as HTMLElement).display;
    const { rerender } = render(at(700));
    expect(holder()).toBe('contents');
    act(() => rerender(at(500)));
    expect(holder()).toBe('none');
    act(() => rerender(at(700)));
    expect(holder()).toBe('contents');
    expect(mounts).toEqual(['mounted']);
  });

  it('none is no container, so a `below` inside measures the one around', () => {
    render(
      <ContainerScope name="panel" width={500}>
        <Box flow="none" container="pane"><Box below={{ width: 600, hidden: true }} dataTestId="inner" /></Box>
      </ContainerScope>,
    );
    expect(getComputedStyle(screen.getByTestId('inner')).display).toBe('none');
  });
});

describe('Box (native): plain', () => {
  it('draws the same view as without it', () => {
    render(<><Box component="ul" plain p={1} dataTestId="box" /><Box component="ul" p={1} dataTestId="unset" /></>);
    const attributes = (id: string): string[] =>
      Array.from(screen.getByTestId(id).attributes, ({ name, value }) => `${name}=${value}`).filter((written) => !written.startsWith('data-testid'));
    expect(attributes('box')).toEqual(attributes('unset'));
  });
});

describe('how the web lays a box with flow out, as a native form reads it', () => {
  const answer = (component: unknown, props: BoxProps): unknown => {
    const { inlineLevel } = component as InlineLevel;
    return typeof inlineLevel === 'function' ? inlineLevel(props as Record<string, unknown>) : inlineLevel;
  };

  it.each([['Box', Box], ['Stack', Stack]])('%s', (_name, component) => {
    expect(answer(component, {})).toBe(false);
    expect(answer(component, { flow: 'inline' })).toBe(true);
    expect(answer(component, { flow: 'inline', direction: 'row' })).toBe(true);
    expect(answer(component, { flow: 'block' })).toBe(false);
    expect(answer(component, { flow: 'none', children: child })).toEqual({ holds: child });
  });

  it('a flow says it over what the element is by itself', () => {
    expect(sharesLine({ flow: 'block' }, true)).toBe(false);
    expect(sharesLine({}, true)).toBe(true);
  });
});
