// The two source trees of `scripts/contrast-compare.mjs`, and each one's stories
// as one browser bundle a platform. Nothing is written in either tree.
import { execFileSync } from "node:child_process";
import { existsSync, globSync, mkdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve } from "node:path";

const UI = "packages/ui";
/** Workspace packages the ui sources import, read from the same tree. */
const BESIDE = { "@12-apps/forms-core": "packages/forms-core", "@12-apps/i18n": "packages/i18n" };
const HOLDS_MODULES = [".", UI, ...Object.values(BESIDE)];

const git = (root, ...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 2 ** 30 }).trim();

/** A directory as it stands, or a commit unpacked under `out` with this checkout's node_modules. */
export function openTree(input, { root, out, warn }) {
  if (existsSync(join(input, UI))) return { dir: resolve(input), name: input };
  const sha = git(root, "rev-parse", "--verify", `${input}^{commit}`);
  const dir = join(out, "trees", sha.slice(0, 12));
  if (!existsSync(join(dir, ".complete"))) unpack(root, sha, dir);
  for (const path of HOLDS_MODULES) {
    const link = join(dir, path, "node_modules");
    if (!existsSync(link) && existsSync(join(root, path, "node_modules"))) symlinkSync(join(root, path, "node_modules"), link);
  }
  const lock = git(root, "show", `${sha}:pnpm-lock.yaml`);
  if (lock !== readFileSync(join(root, "pnpm-lock.yaml"), "utf8").trim()) {
    warn(`${input}: its lockfile is not this checkout's, and it is read with this checkout's node_modules`);
  }
  return { dir, name: `${input} (${sha.slice(0, 8)})` };
}

function unpack(root, sha, dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const tar = execFileSync("git", ["-C", root, "archive", sha, UI, ...Object.values(BESIDE)], { maxBuffer: 2 ** 30 });
  execFileSync("tar", ["-x", "-C", dir], { input: tar });
  mkdirSync(join(dir, ".complete"));
}

const NATIVE_ONLY = /\.native\.stories\.tsx$/;

/** Whether a story file is of `form/Button`, or of a part named so. */
export const inPart = (file, part) => `/${file}`.includes(`/${part}/`) || file.includes(`/${part}.`);

/** The story files a platform's Storybook shows, as paths inside packages/ui/src. */
export function storyFiles(tree, platform, only) {
  const src = join(tree.dir, UI, "src");
  const all = globSync("**/*.stories.tsx", { cwd: src }).sort();
  const native = platform === "native" ? nativeFolders(tree) : null;
  return all.filter((file) => {
    if (only.length > 0 && !only.some((part) => inPart(file, part))) return false;
    if (!native) return !NATIVE_ONLY.test(file);
    return NATIVE_ONLY.test(file) || native.has(dirname(file));
  });
}

function nativeFolders(tree) {
  const entries = JSON.parse(readFileSync(join(tree.dir, UI, "entries.native.json"), "utf8"));
  return new Set(Object.values(entries).map((entry) => dirname(relative("src", entry))));
}

const NATIVE_FIRST = [".native.tsx", ".native.ts", ".web.tsx", ".web.ts", ".web.js"];
const EXTENSIONS = [".tsx", ".ts", ".mjs", ".js", ".jsx", ".json"];

function platformOptions(platform) {
  if (platform === "web") return { resolveExtensions: EXTENSIONS };
  return {
    resolveExtensions: [...NATIVE_FIRST, ...EXTENSIONS],
    alias: {
      "react-native": "react-native-web",
      "react-native-svg": "react-native-svg/lib/module/index.js",
      "react-native-safe-area-context": "react-native-safe-area-context/lib/module/index.js",
    },
  };
}

function uiEntry(tree, platform, entry) {
  const table = (file) => JSON.parse(readFileSync(join(tree.dir, UI, file), "utf8"));
  const file = (platform === "native" && table("entries.native.json")[entry]) || table("entries.json")[entry];
  return file && join(tree.dir, UI, file);
}

/** Where a tree keeps a workspace package's entry, by the name an import gives it. */
function sourceEntry(tree, platform, specifier) {
  const [scope, name, ...rest] = specifier.split("/");
  const entry = rest.join("/");
  if (`${scope}/${name}` === "@12-apps/ui") return uiEntry(tree, platform, entry || "index");
  const base = BESIDE[`${scope}/${name}`];
  const found = base && [`src/${entry || "index"}.ts`, `src/${entry || "index"}.tsx`, `src/${entry}/index.ts`, `src/${entry}/index.tsx`].find((file) => existsSync(join(tree.dir, base, file)));
  return found && join(tree.dir, base, found);
}

const EAGER_GLOB = /import\.meta\.glob(?:<[^>]*>)?\(\s*'\.\/([\w/-]+)\/\*\.ts',\s*\{\s*eager: true,\s*import: 'default'\s*\}\s*\)/g;

/** Vite's eager glob, spelled out: the one Vite-only form a story uses. */
function spellGlobs(path, source) {
  const imports = [];
  const body = source.replace(EAGER_GLOB, (_, folder) => {
    const files = globSync("*.ts", { cwd: join(dirname(path), folder) }).sort();
    const pairs = files.map((file) => {
      const local = `glob${imports.length}`;
      imports.push(`import ${local} from './${folder}/${file.replace(/\.ts$/, "")}';`);
      return `'./${folder}/${file}': ${local}`;
    });
    return `({${pairs.join(",")}})`;
  });
  return imports.join("") + body;
}

const NUMBERS = "tokens/contrast.core";

function treePlugin(tree, platform, pageDir) {
  const ui = join(tree.dir, UI);
  return {
    name: "contrast-compare-tree",
    setup(build) {
      // A tree older than this file is held to the numbers of this checkout.
      if (!existsSync(join(ui, `src/${NUMBERS}.ts`))) {
        build.onResolve({ filter: new RegExp(`^@tree/${NUMBERS}$`) }, () => ({ path: join(pageDir, "../..", UI, `src/${NUMBERS}.ts`) }));
      }
      build.onResolve({ filter: /^@tree\// }, ({ path, kind }) => build.resolve(`./${path.slice("@tree/".length)}`, { resolveDir: join(ui, "src"), kind }));
      build.onResolve({ filter: /^@12-apps\/(ui|forms-core|i18n)(\/|$)/ }, ({ path }) => {
        const file = sourceEntry(tree, platform, path);
        return file ? { path: file } : undefined;
      });
      build.onResolve({ filter: /^[^./]/ }, ({ path, importer, kind, pluginData }) => {
        if (pluginData === "asked" || dirname(importer) !== pageDir) return undefined;
        return build.resolve(path, { resolveDir: ui, kind, pluginData: "asked" });
      });
      build.onResolve({ filter: /\?(url|raw|worker)$/ }, ({ path }) => ({ path, namespace: "asset" }));
      build.onLoad({ filter: /.*/, namespace: "asset" }, () => ({ contents: 'export default ""' }));
      build.onLoad({ filter: /\.stories\.tsx$/ }, ({ path }) => ({ contents: spellGlobs(path, readFileSync(path, "utf8")), loader: "tsx" }));
    },
  };
}

/** esbuild as the ui package already has it, through tsup. */
function loadEsbuild(root) {
  const fromUi = createRequire(join(root, UI, "package.json"));
  return createRequire(fromUi.resolve("tsup"))("esbuild");
}

/** Which file imports which, as paths from the root of the tree. */
function importsOf(metafile, tree) {
  const path = (one) => (one === "<stdin>" ? one : relative(tree.dir, resolve(tree.dir, UI, one)));
  return Object.fromEntries(Object.entries(metafile.inputs).map(([file, { imports }]) => [path(file), imports.filter(({ external }) => !external).map((one) => path(one.path))]));
}

/** One bundle: the page's program and, loaded on demand, each story file. */
export async function bundle(tree, platform, files, { root, out }) {
  const pageDir = join(root, "scripts/contrast-compare-page");
  const src = join(tree.dir, UI, "src");
  const loaders = files.map((file) => `${JSON.stringify(file)}: () => import(${JSON.stringify(join(src, file))})`);
  const contents = [
    `window.contrastNative = ${platform === "native"};`,
    `import { boot } from ${JSON.stringify(join(pageDir, "app.tsx"))};`,
    `import { Frame } from ${JSON.stringify(join(pageDir, `${platform}.tsx`))};`,
    `boot(Frame, {${loaders.join(",\n")}});`,
  ].join("\n");
  mkdirSync(out, { recursive: true });
  const { metafile } = await loadEsbuild(root).build({
    metafile: true,
    stdin: { contents, resolveDir: join(tree.dir, UI), loader: "js" },
    // An alias is looked up from here.
    absWorkingDir: join(tree.dir, UI),
    outfile: join(out, "stories.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    mainFields: ["browser", "module", "main"],
    target: "esnext",
    jsx: "automatic",
    minify: false,
    logLevel: "error",
    tsconfigRaw: { compilerOptions: { jsx: "react-jsx", useDefineForClassFields: true } },
    define: { "process.env.NODE_ENV": '"production"', __DEV__: "false", global: "window", "process.env": "{}", "import.meta.env": "{}" },
    loader: { ".js": "jsx", ".ttf": "dataurl", ".woff": "dataurl", ".woff2": "dataurl", ".svg": "dataurl", ".png": "dataurl", ".jpg": "dataurl" },
    plugins: [treePlugin(tree, platform, pageDir)],
    ...platformOptions(platform),
  });
  return { inputs: importsOf(metafile, tree) };
}
