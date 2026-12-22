// Expo's Metro config, plus THE FLAG.
//
// Metro resolves package exports by default since React Native 0.79 / Expo 53,
// asserting `react-native` for the native platforms — so on android and ios
// nothing here is needed: `@12-apps/ui/form/Button` takes the native build
// because its exports map lists that condition ahead of `default`.
//
// On web, Metro asserts `browser` instead, and the same import would resolve to
// the MUI build. This harness wants the NATIVE renderer in the browser (that is
// what Playwright can look at), so `react-native` is added to the conditions
// for every platform. This is the one line a react-native-web app writes to
// force the native renderer on the web; leave it out and the web gets MUI.
//
// `require` and `import` are NOT listed: Metro adds the one the dependency was
// written with. Asserting both handed a CommonJS `require` the ES module of any
// package that maps `import` first: `react-native-webview`'s compiled files
// require `@babel/runtime`'s helpers that way, and the web bundle threw at
// start-up with "is not a function" (FUT-8178).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

config.resolver.unstable_enablePackageExports = true;
config.resolver.unstable_conditionNames = ['react-native'];

module.exports = config;
