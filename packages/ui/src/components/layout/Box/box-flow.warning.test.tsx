import { render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { flowMistake, nativeFlowLoss, type FlowUse } from './box-flow.warning';

/** What development says of a `flow` that would lose a role, and of a `plain` with nothing to remove. */

describe('flowMistake', () => {
  it.each([
    ['another element', { flow: 'none', component: 'ul' }],
    ['a role', { flow: 'none', role: 'group' }],
    ['a name', { flow: 'none', 'aria-label': 'Totals' }],
    ['a name from another element', { flow: 'none', 'aria-labelledby': 'title' }],
    ['a place in the tab order', { flow: 'none', tabIndex: 0 }],
    ['the focus', { flow: 'none', focusable: true }],
  ])('refuses flow="none" on %s', (_name, use) => {
    expect(flowMistake(use)).toContain('flow="none"');
  });

  it.each([undefined, 'div', 'span'])('takes flow="none" on %s', (component) => {
    expect(flowMistake({ flow: 'none', component })).toBeNull();
  });

  it('takes the other flows on any element', () => {
    expect(flowMistake({ flow: 'inline', component: 'ul', role: 'list' })).toBeNull();
    expect(flowMistake({ flow: 'block', component: 'nav', 'aria-label': 'Pages' })).toBeNull();
  });

  it('takes plain on a list or a fieldset alone', () => {
    for (const component of ['ul', 'ol', 'dl', 'fieldset']) expect(flowMistake({ plain: true, component })).toBeNull();
    expect(flowMistake({ plain: true })).toContain('`plain`');
    expect(flowMistake({ plain: true, component: 'nav' })).toContain('`plain`');
    expect(flowMistake({ plain: false, component: 'nav' })).toBeNull();
  });
});

describe('nativeFlowLoss', () => {
  it.each(['testID', 'dataTestId', 'id', 'role', 'aria-label', 'aria-labelledby', 'aria-live', 'focusable', 'tabIndex', 'onLayout', 'onAccessibilityTap'])('names %s, which needs a view', (key) => {
    expect(nativeFlowLoss({ flow: 'none', [key]: 'given' })).toContain(`\`${key}\``);
  });

  it('says nothing of what still works, nor of a box that is drawn', () => {
    expect(nativeFlowLoss({ flow: 'none', inert: true, below: {}, style: {}, 'aria-hidden': true, pointerEvents: 'none', onTouchStart: () => undefined, p: 2, role: undefined } as FlowUse)).toBeNull();
    expect(nativeFlowLoss({ flow: 'inline', role: 'group' })).toBeNull();
    expect(nativeFlowLoss({ role: 'group' })).toBeNull();
  });
});

describe('Box: the warning', () => {
  const warn = vi.spyOn(console, 'warn');
  beforeEach(() => {
    vi.resetModules();
    warn.mockReset().mockImplementation(() => undefined);
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  it('is said once, however many boxes make the mistake', async () => {
    const { Box } = await import('./Box');
    render(<><Box flow="none" role="group" /><Box flow="none" role="group" /></>);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain('flow="none"');
  });

  it('names the prop on native, or says the mistake', async () => {
    const { warnOfNativeFlow } = await import('./box-flow.warning');
    warnOfNativeFlow({ flow: 'none', role: 'group' });
    warnOfNativeFlow({ flow: 'none', role: 'group' });
    warnOfNativeFlow({ flow: 'none', component: 'ul' });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[0]?.[0]).toContain('`role`');
    expect(warn.mock.calls[1]?.[0]).toContain('flow="none"');
  });

  it('is never said for a box used as meant', async () => {
    const { Box } = await import('./Box');
    render(<Box flow="none"><Box component="ul" plain /><Box component="span" flow="inline" /></Box>);
    expect(warn).not.toHaveBeenCalled();
  });

  it('is never said in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const { Box } = await import('./Box');
    render(<Box flow="none" role="group" />);
    expect(warn).not.toHaveBeenCalled();
  });
});
