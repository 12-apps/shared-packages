import MuiBox from '@mui/material/Box/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect } from 'storybook/test';

import { BoxButton } from './BoxButton';
import { BoxForm } from './BoxForm';
import { BoxImage } from './BoxImage';
import { BoxInput } from './BoxInput';
import { BoxLink } from './BoxLink';

const meta: Meta = {
  title: 'Layout/ElementBoxes/Tests',
  parameters: { layout: 'centered' },
  tags: ['test'],
};

export default meta;
type Story = StoryObj<typeof meta>;

const noop = (): void => {};
const Mui = MuiBox as unknown as React.ComponentType<Record<string, unknown>>;
const SX = { border: 0, p: 1.5, bgcolor: 'transparent', font: 'inherit', color: 'primary.main', borderRadius: 2 };
/** `[name, the new form, the same element on MUI's Box]`, each drawn bare and with an `sx`. */
const PAIRS: [string, (look: object) => React.ReactElement, (look: object) => React.ReactElement][] = [
  ['button', (look) => <BoxButton type="button" {...look}>Save</BoxButton>, (look) => <Mui component="button" type="button" {...look}>Save</Mui>],
  ['button off', (look) => <BoxButton disabled {...look}>Save</BoxButton>, (look) => <Mui component="button" disabled {...look}>Save</Mui>],
  ['form', (look) => <BoxForm noValidate {...look}>Fields</BoxForm>, (look) => <Mui component="form" noValidate {...look}>Fields</Mui>],
  ['img', (look) => <BoxImage alt="A pizza" {...look} />, (look) => <Mui component="img" alt="A pizza" {...look} />],
  ['a', (look) => <BoxLink href="/help" {...look}>Help</BoxLink>, (look) => <Mui component="a" href="/help" {...look}>Help</Mui>],
  ['a going nowhere', (look) => <BoxLink href={undefined} {...look}>Help</BoxLink>, (look) => <Mui component="a" {...look}>Help</Mui>],
  ...(['text', 'color', 'range', 'file', 'radio'] as const).map((type): (typeof PAIRS)[number] => [
    type,
    (look) => <BoxInput type={type} aria-label={type} onChange={noop} {...look} />,
    (look) => <Mui component="input" type={type} aria-label={type} onChange={noop} {...look} />,
  ]),
];

const computed = (el: Element): Record<string, string> => {
  const style = getComputedStyle(el);
  return Object.fromEntries(Array.from(style, (name) => [name, style.getPropertyValue(name)]));
};

/** The element without emotion's hash: the layout `Box` hands MUI its `sx` as a list, so the same CSS has another name. */
const markup = (el: Element): string => el.outerHTML.replaceAll(/css-[a-z0-9]+/g, () => 'css');

/** The declarations of the rule each of the element's classes names. */
const written = (el: Element): string[] =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && Array.from(el.classList, (name) => `.${name}`).includes(rule.selectorText))
    .map((rule) => rule.style.cssText);

/** In a real browser: each element box and MUI's `Box` as that element have the same tag, attributes, written CSS and every computed style. */
export const EveryElementIsTheMuiBox: Story = {
  render: () => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, width: 'min(600px, calc(100vw - 32px))' }}>
      {PAIRS.flatMap(([name, own, mui]) =>
        [{}, { sx: SX }].flatMap((look, index) => [
          <div key={`${name}-${index}-own`} data-side="own" style={{ overflow: 'hidden' }}>{own(look)}</div>,
          <div key={`${name}-${index}-mui`} data-side="mui" style={{ overflow: 'hidden' }}>{mui(look)}</div>,
        ]),
      )}
    </div>
  ),
  play: async ({ canvasElement }) => {
    const side = (name: string): Element[] => Array.from(canvasElement.querySelectorAll(`[data-side="${name}"] > *`));
    const own = side('own');
    const mui = side('mui');
    await expect(own).toHaveLength(PAIRS.length * 2);
    await expect(written(own[1]!).join()).toContain('border-radius: 8px');
    for (const [index, el] of own.entries()) {
      const twin = mui[index]!;
      await expect(markup(el)).toBe(markup(twin));
      await expect(written(el)).toEqual(written(twin));
      await expect(computed(el)).toEqual(computed(twin));
    }
  },
};
