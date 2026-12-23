/**
 * Brazilian public lookups, host-free: the host hands in the network and the
 * name it goes by, the package knows the providers and Brazil's rules.
 */
export { createCnpjLookup, type CnpjCompany } from "./cnpj";
export { createGtinLookup, type GtinCandidate } from "./gtin";
export {
  composeQuery,
  createGeocoder,
  hasEnoughToGeocode,
  precisionOf,
  type AddressParts,
  type Coordinates,
  type PointPrecision,
} from "./geocode";
