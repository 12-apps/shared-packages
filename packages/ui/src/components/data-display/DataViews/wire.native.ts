/**
 * `@12-apps/ui/data-display/DataViews/wire` on React Native: the same schema and
 * converters as the web's, from the same neutral files. `zod` stays an
 * optional peer, external to the native bundle.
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
