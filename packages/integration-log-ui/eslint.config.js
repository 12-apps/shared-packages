import { config as baseConfig } from '@12-apps/eslint-config/base';
import testFlakiness from 'eslint-plugin-test-flakiness';

/**
 * The test-flakiness plugin is registered with all rules off purely so inline
 * `// eslint-disable-next-line test-flakiness/...` directives resolve; the
 * rules themselves are enforced by the root CI flakiness lane.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export default [
  ...baseConfig,
  {
    files: ['**/__tests__/**', '**/*.test.{ts,tsx}'],
    plugins: { 'test-flakiness': testFlakiness },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },
  // The library-first boundary: the diagnostics screen reads through the
  // IntegrationDiagnosticsClient the host implements, and never imports app
  // code or host infrastructure.
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['apps/**', '**/apps/**'],
              message:
                'integration-log-ui must not import from apps/*. Host behavior enters through the IntegrationDiagnosticsClient seam.',
            },
            {
              group: [
                '@12-apps/shared-helpers',
                '@12-apps/shared-helpers/**',
                '@12-apps/prisma',
                '@12-apps/prisma/**',
                '@12-apps/auth',
                '@12-apps/auth/**',
                '@prisma/client',
                '@prisma/client/**',
                '@12-apps/integration-log/sinks',
                '@12-apps/integration-log/file',
                'next',
                'next/**',
              ],
              message:
                'Host-only module. The diagnostics screen stays host-agnostic: data arrives through the IntegrationDiagnosticsClient the host implements.',
            },
          ],
        },
      ],
    },
  },
];
