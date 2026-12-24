/** A device's see-through terrain map on a gradient Card that answers the pointer: its marks show as they did on the stops as typed (FUT-8028). */
import { act, cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { EN_US_MAP_PREVIEW_COPY } from '../../../../en-US.data-display';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { alpha } from '../../../../tokens/color';
import { tintOf } from '../../../../tokens/declared-role';
import { inkOn } from '../../../../tokens/hold-contrast';
import { MAP_SURFACE } from '../../../../tokens/ink.core';
import { surfaceAround } from '../../../../tokens/page-around';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { Card } from '../../../layout/Card/Card.native';
import { binding, THEMES } from '../../../layout/Card/__tests__/own-ground-marks.suite';
import { NavigationProvider } from '../../../navigation/Link/navigation-context';
import { surfaceGround } from '../mapGround';
import { MapPreview } from '../MapPreview.native';
import { TILES } from '../MapPreview.metrics';

/** The two stops of a gradient. */
const layerOf = (svg: Element): string[] =>
  [...svg.querySelectorAll('stop')].map((stop) =>
    alpha(stop.getAttribute('stop-color') ?? '', Number(stop.getAttribute('stop-opacity'))),
  );
/** What is seen on each ground through `layers`, each a pair of stops, the lowest first. */
const through = (ground: string, layers: readonly (readonly string[])[]): string[] =>
  layers.reduce<string[]>(
    (grounds, stops) => grounds.flatMap((under) => stops.map((stop) => inkOn(stop, under))),
    [ground],
  );

const MARKS: [string, (ui: UiTheme) => string][] = [
  ["a tile's line", (ui) => alpha(ui.palette.divider, TILES.borderOpacity[ui.mode])],
  ["a tile's name", (ui) => alpha(ui.palette.text.secondary, TILES.labelOpacity)],
  ['the centre pin', (ui) => tintOf(ui.palette.danger)],
  ['a place pin', (ui) => tintOf(ui.palette.primary)],
];

describe("a device's terrain map on moved stops", () => {
  afterEach(cleanup);

  it.each(THEMES.flatMap(([theme, options]) => MARKS.map(([mark, ink]) => [theme, mark, ink, options] as const)))(
    '%s: %s',
    async (_theme, _mark, ink, options) => {
      const ui = createUiTheme(options);
      const seen: { around: ReturnType<typeof surfaceAround>; terrain: string[] }[] = [];
      const Probe = (): React.ReactNode => {
        const theme = useUiTheme();
        seen.push({
          around: surfaceAround(theme),
          terrain: surfaceGround('terrain', theme, MAP_SURFACE).map(({ color, opacity }) => alpha(color, opacity)),
        });
        return (
          <MapPreview center={{ lat: 1, lng: 2 }} mapType="terrain" height="400px" copy={EN_US_MAP_PREVIEW_COPY} />
        );
      };
      const { container: drawn } = render(
        <NavigationProvider binding={binding}>
          <UiProvider theme={ui}>
            <Card variant="gradient" interactive onClick={() => undefined}>
              <Probe />
            </Card>
          </UiProvider>
        </NavigationProvider>,
      );
      await act(async () => {});
      const { around, terrain } = seen.at(-1)!;
      // The map's paper, then the terrain.
      const [container = [], surface = []] = [...drawn.querySelectorAll('svg')]
        .map(layerOf)
        .filter((stops) => stops.length === 2 && !stops.includes(around!.grounds[0]!));

      expect([container.length, surface.length]).toEqual([2, 2]);
      const fallAt = (at: number): number => {
        const typed = through(around!.typedOn[at]!, [container, terrain]);
        const now = through(around!.grounds[at]!, [container, surface]);
        return Math.max(
          ...typed.map(
            (ground, i) => Math.min(ui.contrast.nonText, exactSeen(ink(ui), ground)) - exactSeen(ink(ui), now[i]!),
          ),
        );
      };
      expect(Math.max(...around!.grounds.map((_, at) => fallAt(at)))).toBeLessThanOrEqual(0.02);
    },
  );
});
