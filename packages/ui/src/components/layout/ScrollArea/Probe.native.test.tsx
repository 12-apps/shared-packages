import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, View } from 'react-native';
// @ts-expect-error untyped
import Real from 'react-native-web/dist/vendor/react-native/Animated/AnimatedImplementation';
import { it, vi } from 'vitest';
import { ScrollArea } from './index.native';

const button = () => screen.queryByRole('button', { name: 'Topo' });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// The real timing, and React's own scheduler: no act, as in a browser.
it('real motion', async () => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  let log: string[] = []; let entered = 0; let t0 = 0;
  const say = (w: string) => log.push(`${(performance.now() - t0).toFixed(1)} ${w}`);
  vi.spyOn(Animated, 'timing').mockImplementation((value, config) => {
    const m = Real.timing(value, config);
    return { ...m, stop: () => { say(`stop ${config.toValue}`); m.stop(); }, start: (done) => {
      if (config.toValue === 1) entered = performance.now();
      say(`start ${config.toValue}`);
      m.start((r: { finished: boolean }) => { say(`end ${config.toValue} ${r.finished}`); done?.(r); });
    } };
  });
  render(<ScrollArea regionLabel="Itens" scrollToTopButton scrollToTopLabel="Topo"><View /></ScrollArea>);
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = false;
  await wait(30);
  const node = screen.getByRole('region', { name: 'Itens' });
  const to = (y: number) => { node.scrollTop = y; node.dispatchEvent(new Event('scroll')); };
  const out: string[] = [];
  for (const hold of [40, 120, 400, ...Array.from({ length: 150 }, (_, i) => 200 + (i % 30))]) {
    log = []; t0 = performance.now(); entered = 0;
    to(200);
    while (!entered) await wait(1);
    while (performance.now() - entered < hold - 4) await wait(1);
    while (performance.now() - entered < hold);
    const left = performance.now(); say('leave'); to(0);
    while (button()) await wait(2);
    const stay = performance.now() - left;
    if (hold < 200 || hold === 400 || stay < 150) out.push(`hold ${hold} stayed ${stay.toFixed(0)}  ${stay < 150 ? log.join(' | ') : ''}`);
    await wait(130);
  }
  console.log(out.join('\n'));
}, 200000);
