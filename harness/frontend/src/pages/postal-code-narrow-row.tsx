import { useState, type ChangeEvent, type JSX, type ReactNode } from 'react';

import { FormControl, FormLabel } from '@12-apps/ui/form/Form';
import { Input } from '@12-apps/ui/form/Input/outlined';

/** The narrow column the label-above layout is checked in (FUT-7554). */
const NARROW_PX = 240;

/** The code beside a plain field whose label sits above its box, each in a 240 px column. */
export function NarrowRow({ children }: { readonly children: ReactNode }): JSX.Element {
  const [neighbour, setNeighbour] = useState('');
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }} data-testid="postal-code-narrow-row">
      <div style={{ width: NARROW_PX }}>{children}</div>
      <div style={{ width: NARROW_PX }}>
        <FormControl fullWidth>
          <FormLabel htmlFor="place-neighbour">Recipient</FormLabel>
          <Input
            id="place-neighbour"
            value={neighbour}
            onChange={(event: ChangeEvent<HTMLInputElement>) => setNeighbour(event.target.value)}
            data-testid="place-neighbour"
          />
        </FormControl>
      </div>
    </div>
  );
}
