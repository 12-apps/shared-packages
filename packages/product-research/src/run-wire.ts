/**
 * `@12-apps/product-research/run-wire` — reading a run's progress off a
 * realtime channel, and nothing else of the engine.
 *
 * A screen decodes the events its host's channel delivers. The root entry
 * holds the whole engine beside this decoder (the store connectors, the
 * ranking, the import), which a phone's bundle would carry for one function.
 * The root keeps exporting the same names.
 */
export { decodeResearchRunWireEvent, RESEARCH_RUN_REALTIME_DOMAIN } from './pipeline/progress-wire';
export type { ResearchRunWireEvent } from './pipeline/progress-wire';
