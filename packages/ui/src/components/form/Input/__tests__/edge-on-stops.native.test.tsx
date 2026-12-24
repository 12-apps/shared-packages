/** A field's edge on the stops of a gradient Card that answers the pointer, hovered ones included (FUT-8028). */
import { act, cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { UiProvider } from '../../../../provider/UiProvider.native';
import { useUiTheme } from '../../../../provider/use-ui-theme.native';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { surfaceAround } from '../../../../tokens/page-around';
import { createUiTheme } from '../../../../tokens/theme';
import { Card } from '../../../layout/Card/Card.native';
import { binding, THEMES } from '../../../layout/Card/__tests__/own-ground-marks.suite';
import { NavigationProvider } from '../../../navigation/Link/navigation-context';
import { Select } from '../../Select/Select.native';
import { Input } from '../Input.native';

const FIELDS = {
  'an Input': <Input dataTestId="field" placeholder="nome" />,
  'a glass Input': <Input dataTestId="field" variant="glass" placeholder="nome" />,
  'an underlined Input': <Input dataTestId="field" variant="underline" placeholder="nome" />,
  'a Select': <Select dataTestId="field" value={1} options={[{ value: 1, label: '1' }]} />,
};

describe("a native field's edge on a gradient Card", () => {
  afterEach(cleanup);

  it.each(
    THEMES.flatMap(([theme, options]) =>
      Object.entries(FIELDS).map(([field, drawn]) => [theme, field, drawn, options] as const),
    ),
  )('%s: %s', async (_theme, _field, drawn, options) => {
    const ui = createUiTheme(options);
    const seen: (readonly string[])[] = [];
    const Probe = (): React.ReactNode => {
      seen.push(surfaceAround(useUiTheme())?.grounds ?? []);
      return drawn;
    };
    const { container } = render(
      <NavigationProvider binding={binding}>
        <UiProvider theme={ui}>
          <Card variant="gradient" interactive onClick={() => undefined}>
            <Probe />
          </Card>
        </UiProvider>
      </NavigationProvider>,
    );
    await act(async () => {});
    const stops = seen.at(-1) ?? [];
    const edges = [...container.querySelectorAll('*')]
      .map((node) => getComputedStyle(node))
      .filter(({ borderBottomWidth }) => parseFloat(borderBottomWidth) > 0)
      .map(({ borderBottomColor }) => borderBottomColor);
    expect(stops.length).toBeGreaterThan(0);
    expect(edges.length).toBeGreaterThan(0);
    expect(Math.min(...edges.flatMap((edge) => stops.map((stop) => exactSeen(edge, stop))))).toBeGreaterThanOrEqual(
      ui.contrast.nonText,
    );
  });
});
