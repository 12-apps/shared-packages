/**
 * What a ref is told, read off the hook: react-native-web drops the cleanup a ref returns, so a control
 * drawn here cannot show whether it still runs. React Native's own `Pressable` runs it.
 */
import { renderHook } from '@testing-library/react';
import * as React from 'react';
import { View } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { useKeptNode } from './control-press';
import { usePressTrigger } from './press-trigger.native';

/** A ref as React 19 writes it, and what it was told, in order. */
function watching() {
  const told: string[] = [];
  const ref = (node: string | null): (() => void) => {
    told.push(String(node));
    return () => told.push(`stop ${node}`);
  };
  return { told, ref };
}

/** Puts the node in and takes it out, as React does with the answer a ref gave. */
function mountAndUnmount(ref: React.RefCallback<string>): void {
  const cleanup = ref('node');
  if (typeof cleanup === 'function') cleanup();
  else ref(null);
}

function triggerRef(own: React.Ref<string>): React.RefCallback<string> {
  const options = { open: false, active: true, onToggle: vi.fn(), testID: 'tip', namesChild: true, hugs: false, wholeBox: false };
  const { result } = renderHook(() => usePressTrigger({ ...options, child: <View ref={own as unknown as React.Ref<View>} /> }));
  const { children } = result.current.element.props as { children: React.ReactElement<{ ref: React.RefCallback<string> }> };
  return children.props.ref;
}

function keptRef(own: React.Ref<string>): React.RefCallback<string> {
  return renderHook(() => useKeptNode(React.useRef<string>(null), own)).result.current;
}

describe.each([
  ['a trigger puts on its child', triggerRef],
  ['a Switch puts on its track', keptRef],
])('the ref that %s (native)', (_where, refOf) => {
  it('runs the cleanup the ref of the host returned, and never gives it null', () => {
    const { told, ref } = watching();
    mountAndUnmount(refOf(ref));
    expect(told).toEqual(['node', 'stop node']);
  });

  it('gives null to one that returned none', () => {
    const own = vi.fn((_node: string | null): void => undefined);
    mountAndUnmount(refOf(own));
    expect(own.mock.calls).toEqual([['node'], [null]]);
  });

  it('empties an object ref', () => {
    const own = React.createRef<string>();
    const ref = refOf(own);
    expect(ref('node')).toBeUndefined();
    expect(own.current).toBe('node');
    ref(null);
    expect(own.current).toBeNull();
  });
});

describe('useKeptNode (native)', () => {
  it('lets go of the node it kept when the cleanup runs', () => {
    const kept: React.RefObject<string | null> = { current: null };
    const { result } = renderHook(() => useKeptNode(kept, watching().ref));
    const cleanup = result.current('node');
    expect(kept.current).toBe('node');
    (cleanup as () => void)();
    expect(kept.current).toBeNull();
  });
});
