import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { describe, expect, it } from 'vitest';

import * as shared from './FormHold';
import { FormHoldProvider, useFormBusy, useFormHold } from './index.native';

const Uploader = ({ id = 'photo', held }: { id?: string; held: boolean }): null => {
  useFormHold(id, held);
  return null;
};
const Busy = ({ id = 'busy' }: { id?: string }): React.JSX.Element => <Text testID={id}>{String(useFormBusy())}</Text>;
const busy = (id = 'busy'): string | null => screen.getByTestId(id).textContent;

describe('FormHold (native entry)', () => {
  it('holds the form, releases it, and a second release changes nothing', () => {
    const form = (held: boolean): React.JSX.Element => <FormHoldProvider><Uploader held={held} /><Busy /></FormHoldProvider>;
    const { rerender } = render(form(true));
    expect(busy()).toBe('true');
    rerender(form(false));
    expect(busy()).toBe('false');
    rerender(form(false));
    expect(busy()).toBe('false');
    rerender(form(true));
    expect(busy()).toBe('true');
  });

  it('releases a hold whose field unmounts', () => {
    const { rerender } = render(<FormHoldProvider><Busy /><Uploader held /></FormHoldProvider>);
    expect(busy()).toBe('true');
    rerender(<FormHoldProvider><Busy /></FormHoldProvider>);
    expect(busy()).toBe('false');
  });

  it('stays held until the last of two holds is released', () => {
    const form = (first: boolean, second: boolean): React.JSX.Element => (
      <FormHoldProvider><Uploader id="a" held={first} /><Uploader id="b" held={second} /><Busy /></FormHoldProvider>
    );
    const { rerender } = render(form(true, true));
    rerender(form(false, true));
    expect(busy()).toBe('true');
    rerender(form(false, false));
    expect(busy()).toBe('false');
  });

  it('keeps an isolated scope\'s hold inside it, and passes any other up', () => {
    const form = (isolate: boolean): React.JSX.Element => (
      <FormHoldProvider>
        <Busy id="outer" />
        <FormHoldProvider isolate={isolate}><Uploader held /><Busy id="inner" /></FormHoldProvider>
      </FormHoldProvider>
    );
    const { rerender } = render(form(true));
    expect([busy('outer'), busy('inner')]).toEqual(['false', 'true']);
    rerender(form(false));
    expect(busy('outer')).toBe('true');
  });

  it('is never busy outside a provider', () => {
    render(<><Uploader held /><Busy /></>);
    expect(busy()).toBe('false');
  });

  // Two copies of the file would make two contexts, and a hold taken through one would not reach the other.
  it('shares one context with the pieces that import the file itself', () => {
    const Held = (): null => {
      shared.useFormHold('photo', true);
      return null;
    };
    render(<FormHoldProvider><Held /><Busy /></FormHoldProvider>);
    expect(busy()).toBe('true');
  });
});
