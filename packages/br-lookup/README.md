# @12-apps/br-lookup

Brazilian public lookups, host-free: a typed address to a point, a CNPJ to its
company, a product name or code to its GTIN. Server side only, and every provider
is free and keyless.

A lookup never throws for a network problem, a timeout, a refusal or a malformed
body: it answers `null` (the name search: an empty list), and the caller falls
back to manual typing.

## Exports

| export | what it does |
|---|---|
| `createGeocoder({ fetch, userAgent })` | a typed address to latitude, longitude and `house` or `street` precision (OpenStreetMap Nominatim, Brazil only, 8 s unless the call passes `timeoutMs`, no cache) |
| `hasEnoughToGeocode`, `composeQuery`, `precisionOf` | the geocoder's rules, for a caller that needs one of them alone |
| `createCnpjLookup({ fetch, userAgent, respell })` | `lookupCnpj` and `lookupCnpjLegalName` (BrasilAPI, 4 s). `lookupCnpj` caches a company and a "no record" (404) for an hour, never a provider failure; `lookupCnpjLegalName` caches only a name |
| `createGtinLookup({ searchFetch, productFetch, userAgent, readGtin })` | `searchGtinByName` and `describeGtin` (Open Food Facts, 4 s, cached for an hour, misses included) |

Types: `AddressParts`, `Coordinates`, `PointPrecision`, `CnpjCompany`, `GtinCandidate`.

## Use

```ts
import { createCnpjLookup, createGeocoder, createGtinLookup } from '@12-apps/br-lookup';

const userAgent = 'my-app/1.0 (+https://example.test)';

const geocode = createGeocoder({ fetch, userAgent });
const cnpj = createCnpjLookup({ fetch, userAgent, respell: lookUpPostalCode });
const gtin = createGtinLookup({ searchFetch: fetch, productFetch: fetch, userAgent, readGtin });
```

Build each lookup once per process: the CNPJ and GTIN caches live in the object
and in the process's memory.
