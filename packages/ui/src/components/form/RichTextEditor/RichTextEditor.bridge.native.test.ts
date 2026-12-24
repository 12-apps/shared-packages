/**
 * The message contract between the native RichTextEditor and its editing
 * page: what the host injects reaches the page's `receive` as the same
 * message, and only page messages the contract names are read back.
 */
import { describe, expect, it, vi } from 'vitest';

import type { HostMessage } from './RichTextEditor.bridge.native';
import { PAGE_GLOBAL, RICH_TEXT_FORMATS, hostScript, parsePageMessage } from './RichTextEditor.bridge.native';

const runInPage = (script: string, page: Record<string, unknown>): unknown =>
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- the script is what the web view would run
  new Function('window', `return ${script.replace(/; true;$/, '')}`)(page);

describe('Given a host message', () => {
  it.each<HostMessage>([
    { type: 'setValue', value: '<p>"quoted" \'single\' </script> \\ \u2028</p>' },
    { type: 'format', format: 'codeBlock' },
    { type: 'link', url: 'https://a.b/?q=1&r=2' },
    { type: 'setLimit' },
    { type: 'focus' },
  ])('then the injected script hands the page the same message: %j', (message) => {
    const receive = vi.fn();

    runInPage(hostScript(message), { [PAGE_GLOBAL]: { receive } });

    expect(receive).toHaveBeenCalledTimes(1);
    expect(JSON.parse(receive.mock.calls[0]?.[0] as string)).toEqual(message);
  });

  it('then a script sent before the page exists does nothing and ends true', () => {
    const script = hostScript({ type: 'blur' });

    expect(() => runInPage(script, {})).not.toThrow();
    expect(script.endsWith('true;')).toBe(true);
  });
});

describe('Given a page message string', () => {
  it.each([
    [{ type: 'ready' }],
    [{ type: 'change', value: '<p>a</p>', length: 1 }],
    [{ type: 'selection', active: ['bold', 'quote'], collapsed: true }],
    [{ type: 'height', height: 120, caretBottom: null }],
    [{ type: 'height', height: 120, caretBottom: 40 }],
    [{ type: 'length', length: 12 }],
    [{ type: 'limit' }],
    [{ type: 'focus' }],
    [{ type: 'blur' }],
  ])('then %j is read', (message) => {
    expect(parsePageMessage(JSON.stringify(message))).toEqual(message);
  });

  it.each([
    ['not json'],
    ['null'],
    ['[]'],
    [JSON.stringify({ value: 'x' })],
    [JSON.stringify({ type: 'explode' })],
    [JSON.stringify({ type: 'change', value: 1, length: 1 })],
    [JSON.stringify({ type: 'change', value: 'x', length: Number.NaN })],
    [JSON.stringify({ type: 'selection', active: ['blink'], collapsed: true })],
    [JSON.stringify({ type: 'selection', active: 'bold', collapsed: true })],
    [JSON.stringify({ type: 'selection', active: [], collapsed: 'no' })],
    [JSON.stringify({ type: 'height', height: '1', caretBottom: null })],
    [JSON.stringify({ type: 'height', height: 1 })],
    [JSON.stringify({ type: 'length', length: '3' })],
    ...['constructor', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', '__proto__'].map((type) => [JSON.stringify({ type })]),
  ])('then %s is refused', (raw) => {
    expect(() => parsePageMessage(raw)).not.toThrow();
    expect(parsePageMessage(raw)).toBeNull();
  });

  it('then the formats are the ten toolbar keys', () => {
    expect(RICH_TEXT_FORMATS).toHaveLength(10);
  });
});
