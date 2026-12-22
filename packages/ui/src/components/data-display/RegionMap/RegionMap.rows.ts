import type { RegionMapCopy, RegionMapListSort, RegionMapRegion } from './RegionMap.types';

// Which areas have a row in the list, and the state each row says.

/** The areas with a row: `listed`, defaulting to "not outside". */
export function listedRegions(
  regions: readonly RegionMapRegion[],
  sort: RegionMapListSort,
): RegionMapRegion[] {
  const listed = regions.filter((region) => region.listed ?? region.outside !== true);
  return sort === 'name' ? [...listed].sort((a, b) => a.name.localeCompare(b.name)) : listed;
}

/** The state a screen reader hears after the name, if any. */
export function rowState(pressed: boolean, outside: boolean, states: RegionMapCopy['rowState']): string | null {
  if (pressed) return states.excluded;
  return outside ? states.outside : null;
}
