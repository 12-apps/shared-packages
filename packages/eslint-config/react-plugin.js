import { fixupPluginRules } from "@eslint/compat";
import pluginReact from "eslint-plugin-react";

const { recommended } = pluginReact.configs.flat;

/**
 * `eslint-plugin-react`'s flat `recommended` config, able to run on ESLint 10.
 *
 * Its latest release (7.37.5) calls `context.getFilename()`, which ESLint 10
 * removed. `fixupPluginRules` puts the removed methods back and changes nothing
 * on ESLint 9. Drop it once the plugin's own peer range accepts ESLint 10.
 *
 * @type {import("eslint").Linter.Config}
 */
export const reactRecommended = {
  ...recommended,
  plugins: { ...recommended.plugins, react: fixupPluginRules(pluginReact) },
};

/**
 * The hooks rules this config runs, named one by one. `recommended` of
 * `eslint-plugin-react-hooks` 7 adds the React Compiler's rules to these two;
 * turning those on is a decision of its own.
 */
export const reactHooksRules = {
  "react-hooks/rules-of-hooks": "error",
  "react-hooks/exhaustive-deps": "warn",
};
