import { describe, expect, it } from 'vitest';

import * as root from '../index';
import * as runWire from '../run-wire';

/** The narrow entry a screen reads a run's progress with. */
describe('the run-wire entry', () => {
  it('holds the decoder and the channel domain, and nothing of the engine', () => {
    expect(Object.keys(runWire).sort()).toEqual(['RESEARCH_RUN_REALTIME_DOMAIN', 'decodeResearchRunWireEvent']);
  });

  it('is the same decoder and the same domain the root exports', () => {
    expect(runWire.decodeResearchRunWireEvent).toBe(root.decodeResearchRunWireEvent);
    expect(runWire.RESEARCH_RUN_REALTIME_DOMAIN).toBe(root.RESEARCH_RUN_REALTIME_DOMAIN);
  });

  it('decodes a finished run and refuses a message with another shape', () => {
    const data = { runId: 'run-1', requestId: 'req-1', status: 'COMPLETED' };
    expect(runWire.decodeResearchRunWireEvent({ type: 'research-run.finished', data })).toEqual({
      type: 'research-run.finished',
      data,
    });
    expect(runWire.decodeResearchRunWireEvent({ type: 'research-run.finished', data: { runId: 'run-1' } })).toBeNull();
    expect(runWire.decodeResearchRunWireEvent({ type: 'order.paid', data })).toBeNull();
  });
});
