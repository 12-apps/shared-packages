import { describe, expect, it } from 'vitest';

import * as web from './index';
import * as native from './index.native';

describe('the total-form entry', () => {
  it('has every name of the web one on a device', () => {
    expect(Object.keys(native).sort()).toEqual(Object.keys(web).sort());
    expect(Object.keys(native.Fields).sort()).toEqual(Object.keys(web.Fields).sort());
  });
});
