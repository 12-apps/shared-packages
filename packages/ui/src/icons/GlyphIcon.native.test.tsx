import { expect, it } from 'vitest';

import { GlyphIcon } from './GlyphIcon.native';
import { Icon } from './Icon.native';

it('is Icon itself on a device, so the two never draw apart', () => {
  expect(GlyphIcon).toBe(Icon);
});
