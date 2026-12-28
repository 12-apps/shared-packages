import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

/**
 * Where this package's journeys and their steps live, ON DISK, in the
 * consumer's `node_modules`. `defineBddConfig` takes filesystem globs, and one
 * that matches nothing fails silently, so the paths are resolved here rather
 * than written down by every host.
 */
const require_ = createRequire(import.meta.url);

function packageRoot(): string {
  return dirname(require_.resolve('@12-apps/tenant/package.json'));
}

/** Every packaged `.feature`, for `defineBddConfig({ features })`. */
export const tenantNetworkFeatures: string = join(packageRoot(), 'features/**/*.feature');

/**
 * The base `defineBddConfig({ featuresRoot })` must cover: left unset, the
 * specs mirror the `node_modules` path and Playwright ignores every one. A host
 * running several packaged suites gives the directory they all sit under.
 */
export const tenantNetworkFeaturesRoot: string = join(packageRoot(), 'features');

/**
 * Every packaged step definition, for `defineBddConfig({ steps })`. Compiled
 * JavaScript: node loads it, and refuses to strip types under `node_modules`.
 */
export const tenantNetworkSteps: string = join(packageRoot(), 'dist/e2e/steps/**/*.js');
