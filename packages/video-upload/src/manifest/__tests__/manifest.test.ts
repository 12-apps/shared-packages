/**
 * The wiring-compliance suite: the manifest is a plain `satisfies`-checked
 * value with the contract as a type-only devDependency, so the producer
 * factory's runtime assertions run here.
 */

import { describe, expect, it } from 'vitest';
import { assertExportsMirror, defineManifest } from '@12-apps/wiring/producer';
import type { PackageManifest } from '@12-apps/wiring';

import packageJson from '../../../package.json';
import { videoUploadManifest } from '../index';

/** The manifest as an adopter's type sees it, where absent keys are `undefined`. */
function declared(): PackageManifest {
  return videoUploadManifest;
}

describe('the video-upload manifest', () => {
  it('passes the producer assertions', () => {
    expect(defineManifest(videoUploadManifest)).toBe(videoUploadManifest);
  });

  it('is identity only until the server half arrives', () => {
    expect(videoUploadManifest).toEqual({ name: '@12-apps/video-upload', contract: 1 });
    expect(declared().server).toBeUndefined();
    expect(declared().db).toBeUndefined();
  });

  it('mirrors the manifest subpaths into package.json', () => {
    assertExportsMirror(videoUploadManifest, packageJson);
  });
});
