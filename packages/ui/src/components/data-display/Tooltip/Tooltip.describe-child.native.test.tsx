/** `describeChild` on a device: taken, and nothing drawn or read differently. */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Tooltip } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Button } from '../../form/Button/index.native';
import { PortalHost } from '../../utility/Portal/PortalHost.native';

afterEach(cleanup);

/** What the tooltip draws around a button, with the generated ids left out. */
const drawn = (describeChild?: boolean): string => {
  const { container, unmount } = render(
    <UiProvider>
      <PortalHost>
        <Tooltip title="Entrega em até 40 minutos" describeChild={describeChild} dataTestId="tip">
          <Button onClick={() => undefined}>Pedir agora</Button>
        </Tooltip>
      </PortalHost>
    </UiProvider>,
  );
  const html = container.innerHTML;
  unmount();
  return html;
};

describe('Tooltip (native): describeChild', () => {
  it('draws the same child with it and without it', () => {
    const plain = drawn();
    expect(plain).toContain('Pedir agora');
    expect(drawn(true)).toBe(plain);
  });
});
