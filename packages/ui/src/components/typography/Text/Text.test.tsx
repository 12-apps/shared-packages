import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text';

/** The shared contract's test-id spellings reach the DOM as `data-testid` and nothing else. */
describe('Text (web)', () => {
  it('honours testID, dataTestId and data-testid', () => {
    render(
      <>
        <Text testID="a">a</Text>
        <Text dataTestId="b">b</Text>
        <Text {...{ 'data-testid': 'c' }}>c</Text>
      </>,
    );
    for (const id of ['a', 'b', 'c']) {
      const el = screen.getByTestId(id);
      expect(el).not.toHaveAttribute('testID');
      expect(el).not.toHaveAttribute('dataTestId');
    }
  });

  it('paints the body scale from the shared metrics', () => {
    render(
      <>
        <Text size="xs" dataTestId="xs">x</Text>
        <Text size="xl" dataTestId="xl">x</Text>
        <Text variant="heading" dataTestId="h">x</Text>
      </>,
    );
    expect(screen.getByTestId('xs')).toHaveStyle({ fontSize: '0.75rem' });
    expect(screen.getByTestId('xl')).toHaveStyle({ fontSize: '1.25rem' });
    expect(screen.getByTestId('h')).toHaveStyle({ fontWeight: '600' });
  });

  it('renders the element `as` asks for', () => {
    render(<Text as="p" dataTestId="p">x</Text>);
    expect(screen.getByTestId('p').tagName).toBe('P');
  });

  it('aligns its lines with `align`, in CSS\'s own start/center/end', () => {
    render(
      <>
        <Text align="start" dataTestId="start">x</Text>
        <Text align="center" dataTestId="center">x</Text>
        <Text align="end" dataTestId="end">x</Text>
      </>,
    );
    expect(screen.getByTestId('start')).toHaveStyle({ textAlign: 'start' });
    expect(screen.getByTestId('center')).toHaveStyle({ textAlign: 'center', display: 'block' });
    expect(screen.getByTestId('end')).toHaveStyle({ textAlign: 'end' });
    // A prop, not an attribute: MUI's Typography never sees it.
    expect(screen.getByTestId('center')).not.toHaveAttribute('align');
  });

  it('fades a caption unless told not to, and never sees fade as an attribute', () => {
    render(
      <>
        <Text variant="caption" dataTestId="faded">x</Text>
        <Text variant="caption" fade={false} dataTestId="full">x</Text>
      </>,
    );
    expect(screen.getByTestId('faded')).toHaveStyle({ opacity: '0.8' });
    expect(screen.getByTestId('full')).toHaveStyle({ opacity: '1' });
    expect(screen.getByTestId('full')).not.toHaveAttribute('fade');
  });
});
