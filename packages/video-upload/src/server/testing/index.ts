/**
 * `@12-apps/video-upload/server/testing`: stand-ins for a host's own tests: a
 * transcoder with no encoder behind it, and the records contract in memory.
 */

export { FAKE_CONVERSION, createFakeTranscoder, type FakeTranscoder } from './fake-transcoder';
export { createMemoryVideoRecords, type MemoryVideoRecords } from './memory-records';
