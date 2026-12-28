/** Hand-written, as `build-entries.d.mts` is: the generator that uses it is a plain `.mjs`. */

/**
 * Shipped glyph name -> MUI name; throws when `listed` or MUI's own icons in
 * `muiDir` clash with one. `aliases` is the real table unless a test gives one.
 */
export declare function checkedAliases(
  listed: readonly string[],
  muiDir: string,
  aliases?: Readonly<Record<string, string>>,
): Readonly<Record<string, string>>;
