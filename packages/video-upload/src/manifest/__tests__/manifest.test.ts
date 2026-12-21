/**
 * The wiring-compliance suite: the manifest is a plain `satisfies`-checked
 * value with the contract as a type-only devDependency, so the producer
 * factory's runtime assertions run here.
 */

import { describe, expect, it } from 'vitest';
import { assertExportsMirror, defineManifest, defineServerManifest } from '@12-apps/wiring/producer';
import type { PackageManifest } from '@12-apps/wiring';

import packageJson from '../../../package.json';
import { MP4_H264 } from '../../__tests__/fixtures';
import { ACTOR, harness } from '../../server/__tests__/fixtures';
import { videoUploadManifest } from '../index';
import { videoUploadServerManifest } from '../server';

/** The manifest as an adopter's type sees it, where absent keys are `undefined`. */
function declared(): PackageManifest {
  return videoUploadManifest;
}

describe('the video-upload manifest', () => {
  it('passes the producer assertions', () => {
    expect(defineManifest(videoUploadManifest)).toBe(videoUploadManifest);
    expect(defineServerManifest(videoUploadManifest, videoUploadServerManifest)).toBe(videoUploadServerManifest);
  });

  it('inventories http, files its telemetry under `video-upload`, and owns no table', () => {
    expect(videoUploadManifest.server).toEqual(['http']);
    expect(videoUploadManifest.observability).toEqual({ namespace: 'video-upload' });
    expect(declared().db).toBeUndefined();
  });

  it('mirrors the manifest subpaths into package.json', () => {
    assertExportsMirror(videoUploadManifest, packageJson);
  });
});

describe('the wired routes', () => {
  it('are all authenticated, and carry the request, the actor and the answer', async () => {
    const { routes } = videoUploadServerManifest.http.create(harness().config);
    expect(routes.map(({ kind }) => kind)).toEqual(['authenticated', 'authenticated', 'authenticated']);
    const request = new Request('https://host.example/', { method: 'POST', body: MP4_H264 });
    const wire = { actor: ACTOR, params: {}, query: {}, body: undefined };
    expect(await routes[0]?.handle({ ...wire, request })).toMatchObject({ status: 200 });
    await expect(routes[0]?.handle(wire)).rejects.toThrow('raw request');
  });
});
