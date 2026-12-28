/**
 * The one check behind every copy a host hands a network screen: each named
 * word is a non-empty string and each named builder is a function, and a
 * missing one is refused with its key in the path.
 */
import { TenantConfigError } from '../validate';

export function assertCopyWords(
  value: unknown,
  prefix: string,
  strings: readonly string[],
  functions: readonly string[],
): void {
  if (value === undefined || value === null) throw new TenantConfigError(prefix, 'is required and missing');
  if (typeof value !== 'object' || Array.isArray(value)) throw new TenantConfigError(prefix, 'must be an object');
  const copy = value as Record<string, unknown>;
  for (const key of strings) {
    const word = copy[key];
    if (typeof word !== 'string' || word.trim() === '') {
      throw new TenantConfigError(`${prefix}.${key}`, 'must be a non-empty string');
    }
  }
  for (const key of functions) {
    if (typeof copy[key] !== 'function') throw new TenantConfigError(`${prefix}.${key}`, 'must be a function');
  }
}
