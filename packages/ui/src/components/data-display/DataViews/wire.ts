/**
 * `@12-apps/ui/data-display/DataViews/wire` — a saved view's stored shape as a
 * zod schema with no open place (FUT-4867), beside the converters.
 *
 * Its own entry because it is the only part of DataViews that needs `zod`, an
 * OPTIONAL peer of this package: the component and the converters load
 * without it.
 *
 * ```ts
 * import { dataViewStateWireSchema, toDataViewStateWire } from '@12-apps/ui/data-display/DataViews/wire';
 *
 * // the host's persistence seam writes the keyed lists…
 * const body = { …, state: toDataViewStateWire(input.state) };
 * // …and its route validates them, closed at every depth
 * const createSavedViewBody = z.strictObject({ …, state: dataViewStateWireSchema });
 * ```
 *
 * Reading never needs this schema: `toSavedViewSummary` and applying a view
 * take the legacy maps AND these lists, so rows stored before the switch keep
 * working while the host rewrites them.
 */
export { dataViewStateWireSchema } from "./data-views-wire-schema";
export {
  toDataViewStateWire,
  fromDataViewStateWire,
  readStoredViewState,
  type DataViewStateWire,
  type DataViewPillWire,
  type DataViewRangeWire,
} from "./data-views-wire";
