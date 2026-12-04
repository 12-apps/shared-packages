/**
 * Which of a merchant's catalogs the catalogue read and push work in
 * (FUT-6146). iFood's Catalog API v2.0 keeps categories UNDER a catalog:
 * `GET /merchants/{merchantId}/catalogs` lists them, and the category list and
 * create are `/merchants/{merchantId}/catalogs/{catalogId}/categories`; there
 * is no merchant-level `/categories` route (iFood's gateway answers it 404,
 * "no Route matched with those values").
 *
 * The catalog is the one whose `context` holds `DEFAULT` (delivery), as the
 * Fundamentals page names the contexts (DEFAULT, WHITELABEL, INDOOR).
 * Reproduced live against iFood's sandbox on 2026-12-03 (FUT-6146): the list
 * answered `[{ catalogId, context: ["DEFAULT"], status: "AVAILABLE", … }]`
 * and `…/catalogs/{catalogId}/categories` answered the categories.
 */

/** The DEFAULT catalog's id in a `GET /catalogs` answer, or null when the answer names none. */
export function defaultCatalogIdIn(body: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;
  for (const entry of parsed as unknown[]) {
    if (typeof entry !== "object" || entry === null) continue;
    const { catalogId, context } = entry as { catalogId?: unknown; context?: unknown };
    if (typeof catalogId === "string" && catalogId !== "" && Array.isArray(context) && context.includes("DEFAULT")) return catalogId;
  }
  return null;
}

/** The categories path of a catalog, relative to the merchant's base. */
export const categoriesPath = (catalogId: string): string => `catalogs/${encodeURIComponent(catalogId)}/categories`;
