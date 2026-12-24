import { screen } from '@testing-library/react';
import * as React from 'react';

import { describeFramedEdges, type FramedPart, type FramedParts } from './framed-edges.suite';
import { UiProvider } from '../../../../provider/UiProvider';
import type { UiTheme } from '../../../../tokens/theme';
import { Textarea } from '../../../form/Textarea';
import { Breadcrumbs } from '../../../navigation/Breadcrumbs';
import { Card } from '../Card';

/** The last `name` that emotion wrote for the element's own classes, for `suffix` (`''` or `':hover'`): jsdom hovers nothing. */
const written = (element: HTMLElement, suffix: string, name: string): string => {
  const css = Array.from(document.querySelectorAll('style'), (sheet) => sheet.textContent ?? '').join('\n');
  const rules = Array.from(element.classList).flatMap((own) => css.split(`.${own}${suffix}{`).slice(1).map((rest) => rest.split('}')[0])).join(';');
  return [...rules.matchAll(new RegExp(`(?:^|;)${name}:([^;]+)`, 'g'))].at(-1)?.[1] ?? '';
};
const crumbs = (name: string, suffix: string): FramedPart => ({
  name,
  ...(suffix ? { pointedAt: true } : {}),
  draw: <Breadcrumbs copy={{ showMore: 'c', moreItems: 'd' }} variant="glass" items={[{ label: 'a', href: '/a' }, { label: 'b' }]} dataTestId="bar" />,
  find: () => screen.getByTestId('bar'),
  read: (element) => ({ edge: written(element, '', 'border').replace('1px solid ', ''), fill: written(element, suffix, 'background') }),
  typed: { light: () => 'rgba(0, 0, 0, 0.1)', dark: () => 'rgba(255, 255, 255, 0.1)' },
});
const primary = (theme: UiTheme): string => theme.palette.primary.main;

describeFramedEdges({
  Provider: UiProvider as FramedParts['Provider'],
  Card: Card as unknown as FramedParts['Card'],
  parts: [
    crumbs('a glass breadcrumb bar', ''),
    crumbs('a glass breadcrumb bar, pointed at', ':hover'),
    {
      name: 'a text area, pointed at',
      pointedAt: true,
      draw: <Textarea aria-label="a" />,
      find: () => screen.getByRole('textbox'),
      read: (element) => ({ edge: written(element, ':hover', 'border-color'), fill: written(element, ':hover', 'background-color') }),
      typed: { light: primary, dark: primary },
    },
  ],
});
