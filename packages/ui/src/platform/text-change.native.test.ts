import type { TextInputChangeEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { textChangeHandler, toTextChangeEvent } from './text-change.native';

/**
 * React Native's own shape, methods on the prototype as its `SyntheticEvent`
 * keeps them. `target` is a host instance with NO `value`: react-native-web's
 * target is the real `<input>`, which has one and would hide the bug.
 */
class DeviceEvent {
  stopped = false;
  target = { _nativeTag: 7 };
  nativeEvent: { text: string; eventCount: number; target: number };

  constructor(text: string) {
    this.nativeEvent = { text, eventCount: 1, target: 7 };
  }

  preventDefault(): void {}

  stopPropagation(): void {
    this.stopped = true;
  }

  isPropagationStopped(): boolean {
    return this.stopped;
  }
}

const deviceEvent = (text: string): TextInputChangeEvent => new DeviceEvent(text) as unknown as TextInputChangeEvent;

describe('toTextChangeEvent', () => {
  it('answers the text both ways for an event whose target has no value', () => {
    const event = toTextChangeEvent(deviceEvent('Mesa 4'));
    expect(event.target.value).toBe('Mesa 4');
    expect(event.nativeEvent.text).toBe('Mesa 4');
  });

  it('answers an emptied field with an empty string', () => {
    expect(toTextChangeEvent(deviceEvent('')).target.value).toBe('');
  });

  it('leaves the original event as React Native made it', () => {
    const original = deviceEvent('oi');
    toTextChangeEvent(original);
    expect(original.target).toEqual({ _nativeTag: 7 });
  });

  it('stops the original event, which is the one React asks', () => {
    const original = deviceEvent('oi');
    const event = toTextChangeEvent(original);
    event.stopPropagation();
    expect(original.isPropagationStopped()).toBe(true);
    expect(event.isPropagationStopped()).toBe(true);
  });
});

describe('textChangeHandler', () => {
  it('calls the caller once, with the web-shaped event', () => {
    const onChange = vi.fn();
    textChangeHandler(onChange)?.(deviceEvent('Ana'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0].target.value).toBe('Ana');
  });

  it('is undefined with no caller', () => {
    expect(textChangeHandler(undefined)).toBeUndefined();
  });
});
