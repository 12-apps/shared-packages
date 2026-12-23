import { config as baseConfig } from '@12-apps/eslint-config/base';
import testFlakiness from 'eslint-plugin-test-flakiness';

/**
 * The module reaches no network, no socket and no timer of its own: the read,
 * the blob download, the hint subscription and the timer are all handed in by
 * the host. These rules are that boundary in lint form, so the only timed read
 * is the one a host wires into `watchForChanges`.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export default [
  ...baseConfig,
  {
    files: ['src/**/*.ts'],
    ignores: ['src/**/__tests__/**'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Take the read as an injected function — the host owns the network.' },
        { name: 'WebSocket', message: 'Take the hint as an injected subscription — the host owns the realtime transport.' },
        { name: 'setInterval', message: 'Take the timer as an injected `every` — the host owns the clock.' },
        { name: 'setTimeout', message: 'Take the timer as an injected `every` — the host owns the clock.' },
      ],
    },
  },
  {
    files: ['**/__tests__/**', '**/*.test.ts'],
    plugins: { 'test-flakiness': testFlakiness },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },
];
