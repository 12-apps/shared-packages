import { notifySettled, objectsOf, purge, type ServerDeps } from './objects';
import type { VideoRecord } from './ports';

/**
 * Giving back what nothing needs any more. The rules are `@12-apps/storage`'s
 * (its `reclaim.ts` argues them): the host's probes are asked first, a key of
 * another scope is never touched, and a failure is logged, never raised.
 *
 * The same window applies too: a row that attaches a key between the last probe
 * and the delete loses its video. It is reported, not prevented, so a host calls
 * this after its own write has committed.
 */

export interface VideoReclaim {
  /**
   * Delete a video a write replaced or removed, unless a probe still claims it.
   * Safe with `null` and with a key already gone.
   */
  deleteIfOrphaned(scope: string, videoKey: string | null | undefined): Promise<void>;
  /**
   * Go over every video created before `before`. One still `processing` lost its
   * job: it is failed. One no probe claims is deleted. Pick a `before` older than
   * the slowest conversion plus its wait in the queue, and older than a person
   * takes to save the form they uploaded from; a day is both.
   */
  sweep(before: Date): Promise<void>;
}

async function claimedBy(deps: ServerDeps, scope: string, videoKey: string): Promise<string | null> {
  for (const probe of deps.references) {
    if (await probe.referenced(scope, videoKey)) return probe.name;
  }
  return null;
}

/**
 * Delete an unclaimed video: retire its row, then its objects, then the row.
 *
 * A job may be converting it meanwhile. Whatever the job stored before the row was
 * retired goes with the purge below; whatever it stores later it deletes itself,
 * because it cannot settle a retired row (see `process-video.ts`).
 */
async function reclaim(deps: ServerDeps, scope: string, videoKey: string): Promise<void> {
  await deps.records.retire(videoKey);
  // A row outlives objects that would not go, so that the next sweep finds them.
  if (!(await purge(deps, videoKey, Object.values(objectsOf(deps.core, videoKey))))) return;
  await deps.records.remove(videoKey);
  const claimant = await claimedBy(deps, scope, videoKey);
  if (claimant) {
    deps.logger.error('[video-upload] reclaimed a video that is referenced now', {
      videoKey,
      scope,
      error: new Error(`${claimant} attached it between the probe and the delete.`),
    });
  }
}

/** Fail a video whose job never came back. */
async function settleLost(deps: ServerDeps, { videoKey, scope }: VideoRecord): Promise<void> {
  const state = { status: 'failed', reason: 'conversion_failed' } as const;
  if (!(await deps.records.update(videoKey, state))) return;
  deps.logger.error('[video-upload] a conversion never finished', {
    videoKey,
    scope,
    error: new Error('Still processing when the sweep reached it.'),
  });
  await purge(deps, videoKey, Object.values(objectsOf(deps.core, videoKey)));
  await notifySettled(deps, videoKey, state);
}

async function sweepOne(deps: ServerDeps, record: VideoRecord): Promise<void> {
  const { videoKey, scope, state } = record;
  if (state.status === 'processing') return settleLost(deps, record);
  if (!(await claimedBy(deps, scope, videoKey))) return reclaim(deps, scope, videoKey);
  // Still wanted: only what an interrupted job left behind goes.
  const objects = objectsOf(deps.core, videoKey);
  await purge(deps, videoKey, state.status === 'ready' ? [objects.staging] : Object.values(objects));
}

export function createReclaim(deps: ServerDeps): VideoReclaim {
  const report = (scope: string | undefined, videoKey: string | undefined, error: unknown): void => {
    deps.logger.error('[video-upload] could not reclaim', {
      ...(videoKey === undefined ? {} : { videoKey }),
      ...(scope === undefined ? {} : { scope }),
      error,
    });
  };
  return {
    async deleteIfOrphaned(scope, videoKey) {
      if (!videoKey) return;
      if (deps.core.parseKey(videoKey, scope)?.member !== 'video') {
        report(scope, videoKey, new Error('Not a video key of this scope.'));
        return;
      }
      try {
        if (!(await claimedBy(deps, scope, videoKey))) await reclaim(deps, scope, videoKey);
      } catch (error) {
        report(scope, videoKey, error);
      }
    },
    async sweep(before) {
      try {
        for (const record of await deps.records.listStale(before)) {
          await sweepOne(deps, record).catch((error: unknown) =>
            report(record.scope, record.videoKey, error),
          );
        }
      } catch (error) {
        report(undefined, undefined, error);
      }
    },
  };
}
