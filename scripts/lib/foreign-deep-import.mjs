/**
 * Who could not resolve: the excuse `scripts/verify-package-consumers.mjs`
 * gives an entry whose import dies on a directory import INSIDE a third-party
 * dependency (see `foreignDeepImport`'s use there for why there is one).
 *
 * It lives here so its selftest can ask it about a path without packing and
 * installing every package.
 */
const IMPORTED_FROM = /imported from\s+(\S*[/\\]node_modules[/\\](?:@[^/\\]+[/\\])?[^/\\]+)[/\\]/;

/**
 * The third-party package whose own file the failing import is in, or null
 * when the import is ours to fix.
 *
 * The LAST package of the path owns the file. npm nests a dependency under the
 * package that asked for it (`@12-apps/ui/node_modules/@mui/icons-material`),
 * so an `@12-apps` directory on the way there says who installed the file, not
 * who wrote it. Our own output is ours at any depth.
 */
export function foreignDeepImport(error) {
  if (error?.code !== "ERR_UNSUPPORTED_DIR_IMPORT") return null;
  const importer = IMPORTED_FROM.exec(error.message ?? "")?.[1];
  if (!importer) return null;
  const owner = importer.split(/[/\\]node_modules[/\\]/).pop();
  return /^@12-apps[/\\]/.test(owner) ? null : owner;
}
