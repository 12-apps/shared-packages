import { config as baseConfig } from '@12-apps/eslint-config/base';
import { config as reactConfig } from '@12-apps/eslint-config/react-internal';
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
  // The React preset on the `.tsx` files only; a config object holding only
  // `ignores` is a global ignore and stays as it is.
  ...reactConfig.map((c) =>
    Object.keys(c).length === 1 && c.ignores ? c : { ...c, files: ['src/**/*.tsx'] },
  ),
  {
    files: ['**/__tests__/**', '**/*.test.{ts,tsx}'],
    plugins: { 'test-flakiness': testFlakiness },
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**'] },
];
