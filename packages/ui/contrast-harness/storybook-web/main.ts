import type { StorybookConfig } from '@storybook/react-vite';
import { mergeConfig } from 'vite';

// Storybook answers 403 "Invalid host" to any Host header it was not told
// about, which is every host a tunnel puts in front of it (scripts/tunnel.sh).
// This one value covers both checks: core-server's own middleware reads it, and
// builder-vite forwards it to Vite's server.allowedHosts.
//
// STORYBOOK_ALLOWED_HOSTS: 'all', or a comma-separated host list. Unset keeps
// the default — local and network addresses only.
function allowedHosts(): true | string[] {
  const raw = process.env.STORYBOOK_ALLOWED_HOSTS?.trim() ?? '';
  if (raw === 'all') return true;
  return raw
    .split(',')
    .map((host) => host.trim())
    .filter(Boolean);
}

/**
 * Hot reload through the tunnel.
 *
 * Vite's HMR client derives its websocket URL from the PAGE's location, so a
 * Storybook served at `https://<host>/` over the relay tries to open
 * `wss://<host>:6006/` — a port the tunnel does not forward. The socket never
 * connects, and the page silently stops updating: edits land, the dev server
 * rebuilds, and the browser shows the build it loaded with.
 *
 * That failure is worse than no HMR, because nothing says it happened. It cost
 * this project three rounds of "the fix isn't working" on a fix that was.
 *
 * So when a tunnel host is configured, point the client at the PUBLIC origin
 * instead: wss on 443, which is the only thing the relay carries.
 */
function hmr(): { protocol: string; host: string; clientPort: number } | undefined {
  const raw = process.env.STORYBOOK_ALLOWED_HOSTS?.trim() ?? '';
  // 'all' names no host to connect back to, so there is nothing to point at.
  const host = raw === 'all' ? '' : raw.split(',')[0]?.trim();
  if (!host) return undefined;
  return { protocol: 'wss', host, clientPort: 443 };
}

/**
 * Instruments the library's source only for a coverage run (`COVERAGE=true`, the
 * switch `scripts/storybook.js` already reads; set it for the build or dev
 * server too). Instrumenting every build, with the source maps the plugin turns
 * on, took `storybook build` past Node's default heap in CI (FUT-8051).
 */
async function coveragePlugins() {
  if (process.env.COVERAGE !== 'true') return [];
  const { default: istanbul } = await import('vite-plugin-istanbul');
  return [
    istanbul({
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['node_modules', 'test/', '**/*.stories.{ts,tsx}', '**/*.test.{ts,tsx}'],
      requireEnv: false,
      forceBuildInstrument: true,
    }),
  ];
}

const config: StorybookConfig = {
  stories: ['../src/review/gr.web.stories.tsx', '../src/review/web.review.stories.tsx', '../src/review/leak.web.stories.tsx', '../src/review/mine.web.stories.tsx', '../src/review/lk.web.stories.tsx', '../src/review/av.stories.tsx'],
  addons: ['@storybook/addon-links', '@storybook/addon-docs'],

  core: {
    allowedHosts: allowedHosts(),
  },

  framework: {
    name: '@storybook/react-vite',
    options: {},
  },

  async viteFinal(config) {
    config.build = config.build || {};
    config.build.rollupOptions = config.build.rollupOptions || {};
    config.build.rollupOptions.onwarn = (warning, warn) => {
      // Ignore "use client" directive warnings
      if (warning.code === 'MODULE_LEVEL_DIRECTIVE') {
        return;
      }
      // Ignore sourcemap warnings
      if (warning.message.includes('sourcemap')) {
        return;
      }
      // Log other warnings
      warn(warning);
    };

    return mergeConfig(config, {
      resolve: { alias: [{ find: '@12-apps/ui/mui/styles', replacement: process.cwd() + '/src/mui/styles.ts' }, { find: '@12-apps/ui/tokens', replacement: process.cwd() + '/src/tokens/scales.ts' }, { find: /^@12-apps\/forms-core$/, replacement: process.cwd() + '/../forms-core/src/index.ts' }] },
      server: { hmr: hmr() },
      plugins: await coveragePlugins(),
      optimizeDeps: {
        // Pre-bundle the docs renderer's own React dependency. builder-vite's
        // candidate list does not name it, and under pnpm it is reachable only
        // through @storybook/addon-docs — so without this Vite first meets it
        // when a docs page loads, re-optimizes, and reloads mid-render:
        //
        //   [vite] new dependencies optimized: @mdx-js/react
        //   [vite] optimized dependencies changed. reloading
        //
        // The page is then holding two optimizer generations, so React and MDX
        // resolve to different copies and every docs page dies on
        // "Cannot read properties of null (reading 'useContext')".
        include: ['@storybook/addon-docs > @mdx-js/react'],
      },
    });
  },
};

export default config;
