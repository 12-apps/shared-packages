import { config as baseConfig } from "@12-apps/eslint-config/base";
import { config as reactConfig } from "@12-apps/eslint-config/react-internal";
import testFlakiness from "eslint-plugin-test-flakiness";

/**
 * Host-free: every secret arrives as an argument, so the package never reads
 * the environment itself, and every request goes through the host's own.
 *
 * The test-flakiness plugin is registered with all rules off purely so inline
 * `// eslint-disable-next-line test-flakiness/...` directives resolve; the
 * rules themselves are enforced by the root CI flakiness lane.
 *
 * @type {import("eslint").Linter.Config[]}
 */
export default [
  ...baseConfig,
  // A config whose only key is `ignores` is a global ignore: a `files` key would demote it.
  ...reactConfig.map((c) => (Object.keys(c).length === 1 && c.ignores ? c : { ...c, files: ["src/**/*.tsx"] })),
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/**/__tests__/**"],
    rules: {
      "no-restricted-globals": [
        "error",
        { name: "process", message: "Take secrets and the environment as arguments: the host owns them." },
        { name: "fetch", message: "Take the request as an argument: the host owns it." },
      ],
    },
  },
  {
    files: ["**/__tests__/**", "**/*.test.{ts,tsx}"],
    plugins: { "test-flakiness": testFlakiness },
    linterOptions: { reportUnusedDisableDirectives: "off" },
  },
  { ignores: ["dist/**", "node_modules/**", "coverage/**"] },
];
