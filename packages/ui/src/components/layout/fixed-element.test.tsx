import MuiBox from '@mui/material/Box/index.js';
import MuiStack from '@mui/material/Stack/index.js';
import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import { BoxButton } from './BoxButton';
import { BoxForm } from './BoxForm';
import { BoxImage } from './BoxImage';
import { BoxInput } from './BoxInput';
import { BoxLink } from './BoxLink';
import { Stack } from './Stack';

/** The tag, the attributes and every computed style of the one element drawn. */
function drawn(node: React.ReactElement): object {
  const { container, unmount } = render(node);
  const el = container.firstElementChild as HTMLElement;
  const attributes = Object.fromEntries(
    Array.from(el.attributes, ({ name, value }) => [name, value] as const).filter(([name]) => name !== 'class'),
  );
  const computed = getComputedStyle(el);
  const css = Object.fromEntries(Array.from(computed, (name) => [name, computed.getPropertyValue(name)]));
  const result = { tag: el.tagName, attributes, css, children: el.innerHTML };
  unmount();
  return result;
}

const noop = (): void => {};
/** A host's `Box` drawn as an element, as the screens write it today. */
const Ui = Box as unknown as React.ComponentType<Record<string, unknown>>;
const UiStack = Stack as unknown as React.ComponentType<Record<string, unknown>>;
const Mui = MuiBox as unknown as React.ComponentType<Record<string, unknown>>;

const LOOK = { sx: { border: 0, p: 1, bgcolor: 'transparent', font: 'inherit', cursor: 'pointer', borderRadius: 2 } } as const;
const LAYOUT = { p: 2, gap: 1, direction: 'row', align: 'center', bg: 'paper', bordered: true, radius: 'md' } as const;

const BUTTON = {
  type: 'button', disabled: true, 'aria-expanded': true, 'aria-pressed': false, 'aria-label': 'Close', 'aria-haspopup': 'menu',
  title: 'Close', tabIndex: -1, id: 'b', 'data-testid': 'b', role: 'tab', onClick: noop,
} as const;
const FORM = { noValidate: true, onSubmit: noop, id: 'f', 'aria-label': 'Address', 'data-testid': 'f' } as const;
const INPUTS = [
  { type: 'text', value: 'a', onChange: noop, inputMode: 'numeric', maxLength: 4, placeholder: 'CEP', autoComplete: 'postal-code' },
  { type: 'file', accept: 'image/*', multiple: true, onChange: noop, 'aria-label': 'Photo' },
  { type: 'color', value: '#ff0000', onChange: noop },
  { type: 'range', min: 0, max: 10, step: 2, defaultValue: 4 },
  { type: 'radio', name: 'size', checked: true, onChange: noop },
] as const;
const LINK = { href: '/help', target: '_blank', rel: 'noopener', title: 'Help', 'aria-label': 'Help', 'data-testid': 'l', onClick: noop } as const;
const IMAGE = { src: '/a.png', alt: 'A pizza', loading: 'lazy', draggable: false, onError: noop } as const;

describe('an element Box (web) is the Box it stands for', () => {
  it.each([['no look', {}], ['sx', LOOK]])('BoxButton draws what the MUI Box draws as a button: %s', (_name, look) => {
    expect(drawn(<BoxButton {...BUTTON} {...look}>x</BoxButton>)).toEqual(drawn(<Mui component="button" {...BUTTON} {...look}>x</Mui>));
  });

  it.each([['no look', {}], ['sx', LOOK]])('BoxForm draws what the MUI Box draws as a form: %s', (_name, look) => {
    expect(drawn(<BoxForm {...FORM} {...look}>x</BoxForm>)).toEqual(drawn(<Mui component="form" {...FORM} {...look}>x</Mui>));
  });

  it.each(INPUTS)('BoxInput draws what the MUI Box draws as an input: $type', (attributes) => {
    expect(drawn(<BoxInput {...attributes} {...LOOK} />)).toEqual(drawn(<Mui component="input" {...attributes} {...LOOK} />));
    expect(drawn(<BoxInput {...attributes} />)).toEqual(drawn(<Mui component="input" {...attributes} />));
  });

  it.each([['no look', {}], ['sx', LOOK]])('BoxImage draws what the MUI Box draws as an img: %s', (_name, look) => {
    expect(drawn(<BoxImage {...IMAGE} {...look} />)).toEqual(drawn(<Mui component="img" {...IMAGE} {...look} />));
  });

  it.each([['no look', {}], ['sx', LOOK]])('BoxLink draws what the MUI Box draws as an a: %s', (_name, look) => {
    expect(drawn(<BoxLink {...LINK} {...look}>x</BoxLink>)).toEqual(drawn(<Mui component="a" {...LINK} {...look}>x</Mui>));
  });

  it('lays out by the neutral props exactly as the layout Box and Stack do', () => {
    expect(drawn(<BoxButton {...LAYOUT}>x</BoxButton>)).toEqual(drawn(<Ui component="button" {...LAYOUT}>x</Ui>));
    expect(drawn(<BoxForm {...LAYOUT}>x</BoxForm>)).toEqual(drawn(<Ui component="form" {...LAYOUT}>x</Ui>));
    expect(drawn(<BoxInput {...LAYOUT} />)).toEqual(drawn(<Ui component="input" {...LAYOUT} />));
    expect(drawn(<BoxImage {...LAYOUT} src="/a.png" alt="" />)).toEqual(drawn(<Ui component="img" {...LAYOUT} src="/a.png" alt="" />));
    expect(drawn(<BoxLink {...LAYOUT} href="/x">x</BoxLink>)).toEqual(drawn(<Ui component="a" {...LAYOUT} href="/x">x</Ui>));
    expect(drawn(<BoxForm gap={2}>x</BoxForm>)).toEqual(drawn(<UiStack component="form" gap={2}>x</UiStack>));
  });

  it.each(['1.5x', '50%', 'rem(12)'] as const)('takes the corner %s as the layout Box does', (radius) => {
    const boxed = (component: string): object => drawn(<Ui component={component} radius={radius} />);
    expect(drawn(<BoxButton radius={radius} />)).toEqual(boxed('button'));
    expect(drawn(<BoxForm radius={radius} />)).toEqual(boxed('form'));
    expect(drawn(<BoxInput radius={radius} />)).toEqual(boxed('input'));
    expect(drawn(<BoxImage radius={radius} />)).toEqual(boxed('img'));
    expect(drawn(<BoxLink href={undefined} radius={radius} />)).toEqual(boxed('a'));
    expect((drawn(<BoxButton radius={radius} />) as { css: Record<string, string> }).css['border-radius']).toBeTruthy();
  });

  it('spaces the fields of a form as the MUI Stack does with the same spacing', () => {
    const box = drawn(<BoxForm gap={2} />) as { css: Record<string, string> };
    const stack = drawn(<MuiStack component="form" spacing={2} useFlexGap />) as { css: Record<string, string> };
    expect(box.css).toEqual(stack.css);
  });

  it("takes every height cap the MUI Box takes, and the layout Box's own", () => {
    expect(drawn(<BoxButton maxHeight="50vh" />)).toEqual(drawn(<Mui component="button" maxHeight="50vh" />));
    expect(drawn(<BoxForm maxHeight={200} />)).toEqual(drawn(<Mui component="form" maxHeight={200} />));
    expect(drawn(<BoxInput maxHeight={{ viewportMinus: 96 }} />)).toEqual(drawn(<Ui component="input" maxHeight={{ viewportMinus: 96 }} />));
    expect(drawn(<BoxImage maxHeight={{ xs: 100 }} />)).toEqual(drawn(<Mui component="img" maxHeight={{ xs: 100 }} />));
    expect((drawn(<BoxButton maxHeight="50vh" />) as { css: Record<string, string> }).css['max-height']).toBe('50vh');
  });

  it('lets no spread change the element', () => {
    const smuggled = { component: 'div' } as object;
    const tags = [<BoxButton {...smuggled} />, <BoxForm {...smuggled} />, <BoxInput {...smuggled} />, <BoxImage {...smuggled} />].map(
      (node) => (drawn(node) as { tag: string }).tag,
    );
    expect(tags).toEqual(['BUTTON', 'FORM', 'INPUT', 'IMG']);
  });
});
