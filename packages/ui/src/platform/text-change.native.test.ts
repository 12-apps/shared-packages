import type { TextInputChangeEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { textChangeHandler, toTextChangeEvent, type TextChangeEvent } from './text-change.native';

const yes = (): boolean => true;
const no = (): boolean => false;

/**
 * React Native's own shape, methods on the prototype as its `SyntheticEvent`
 * keeps them: each one answers by writing on the event it is called on.
 * `target` is a host instance with NO `value`: react-native-web's target is the
 * real `<input>`, which has one and would hide the bug.
 */
class DeviceEvent {
  isDefaultPrevented = no;
  isPropagationStopped = no;
  isPersistent = no;
  target = { _nativeTag: 7 };
  nativeEvent: { text: string; eventCount: number; target: number } | null;

  constructor(text: string) {
    this.nativeEvent = { text, eventCount: 1, target: 7 };
  }

  preventDefault(): void {
    this.isDefaultPrevented = yes;
  }

  stopPropagation(): void {
    this.isPropagationStopped = yes;
  }

  persist(): void {
    this.isPersistent = yes;
  }
}

const deviceEvent = (text: string): TextInputChangeEvent => new DeviceEvent(text) as unknown as TextInputChangeEvent;

/** Runs a handler as React Native's renderer does: the event goes back to the pool unless IT was persisted. */
function dispatch(event: DeviceEvent, onChange: (event: TextChangeEvent) => void): void {
  textChangeHandler(onChange)?.(event as unknown as TextInputChangeEvent);
  if (!event.isPersistent()) event.nativeEvent = null;
}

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

  it('prevents the default of the original event', () => {
    const original = deviceEvent('oi');
    const event = toTextChangeEvent(original);
    event.preventDefault();
    expect(original.isDefaultPrevented()).toBe(true);
    expect(event.isDefaultPrevented()).toBe(true);
  });

  it('answers what was already decided on the original event', () => {
    const original = deviceEvent('oi');
    original.preventDefault();
    original.stopPropagation();
    const event = toTextChangeEvent(original);
    expect(event.isDefaultPrevented()).toBe(true);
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

  it('keeps a persisted event readable after React Native releases it', () => {
    const kept: TextChangeEvent[] = [];
    dispatch(new DeviceEvent('Ana'), (event) => {
      event.persist();
      kept.push(event);
    });
    expect(kept[0]?.nativeEvent?.text).toBe('Ana');
    expect(kept[0]?.target.value).toBe('Ana');
  });

  it('lets an event nobody persisted go back to the pool', () => {
    const kept: TextChangeEvent[] = [];
    dispatch(new DeviceEvent('Ana'), (event) => kept.push(event));
    expect(kept[0]?.nativeEvent).toBeNull();
    expect(kept[0]?.target.value).toBe('Ana');
  });

  it('is undefined with no caller', () => {
    expect(textChangeHandler(undefined)).toBeUndefined();
  });
});
