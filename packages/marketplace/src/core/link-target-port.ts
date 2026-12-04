/**
 * Where a menu link really points (FUT-6258). A host whose catalog lets one
 * item be a variation of another can be handed an id that is the variation
 * itself, with no variation named: a link stored that way names neither the
 * item nor the variation the SKU means. The host answers where such an id
 * points, and the engine stores that pair.
 */

/** A link's stored target: the catalog item, and the variation of it the SKU names. */
export interface MarketplaceLinkTarget {
  menuItemId: string;
  variationId: string;
}

/** The order port's optional half for link targets. */
export interface LinkTargetOrderPort {
  /**
   * OPTIONAL. Where a link naming these catalog ids with no variation really
   * points: for each id that is a variation of another item, that item and the
   * variation; an id left out is stored as named. Asked ONCE per write, in
   * bulk, before every menu-link write the engine makes (`upsertMenuLinks`,
   * `setMenuLink`, the publish auto-link); the answer is then checked as any
   * named pair is (`catalogHas`, `catalogHasVariation`). Absent: every link is
   * stored exactly as named.
   */
  resolveLinkTarget?(clientId: string, subjectRefs: readonly string[]): Promise<ReadonlyMap<string, MarketplaceLinkTarget>>;
}
