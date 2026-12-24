/** The hairline of an Alert on a filled Box (FUT-8028), the same for the web and the native build: no fainter there than the role as typed. */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { alpha, blend, decomposeColor, recomposeColor } from '../../../../tokens/color';
import { tintOf } from '../../../../tokens/declared-role';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { SEMANTIC_SURFACE } from '../Alert.metrics';

type Any = React.ComponentType<Record<string, unknown>>;
export interface AlertEdgeParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Box: Any;
  Alert: Any;
  /** The prop a test id is given through. */
  id: string;
}

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const BOXES = ['inverse', 'inverse-opaque', 'primary', 'success', 'warning', 'danger'] as const;
const VARIANTS = ['info', 'success', 'warning', 'danger'] as const;

/** `color` with its opacity off, and the see-through one as it shows over `ground`. */
const hueOf = (color: string): string => recomposeColor({ type: 'rgb', values: decomposeColor(color).values.slice(0, 3) });
const over = (color: string, ground: string): string => blend(ground, hueOf(color), decomposeColor(color).values[3] ?? 1);

export function describeAlertEdge(name: string, { Provider, Box, Alert, id }: AlertEdgeParts): void {
  afterEach(cleanup);

  describe.each(THEMES)(`an Alert's edge on a filled Box (${name}), %s`, (_theme, options) => {
    const theme = createUiTheme(options);
    it.each(BOXES)('%s', (bg) => {
      render(<Provider theme={theme}><Box bg={bg} {...{ [id]: 'box' }}>{VARIANTS.map((variant) => <Alert key={variant} variant={variant} {...{ [id]: variant }}>a</Alert>)}</Box></Provider>);
      const ground = getComputedStyle(screen.getByTestId('box')).backgroundColor;
      const { nonText } = theme.contrast;
      for (const variant of VARIANTS) {
        const { borderTopColor, backgroundColor } = getComputedStyle(screen.getByTestId(variant));
        const typed = alpha(tintOf(theme.palette[variant]), SEMANTIC_SURFACE.borderAlpha);
        // Laid on the Box itself, and on the tint the alert paints under its own edge.
        for (const under of [ground, backgroundColor]) {
          const [was, now] = [typed, borderTopColor].map((edge) => exactSeen(over(edge, under), ground)) as [number, number];
          expect(Math.min(nonText, was) - now, `${variant}: ${typed} -> ${borderTopColor} over ${under} on ${ground}`).toBeLessThan(0.02);
        }
      }
    });
  });
}
