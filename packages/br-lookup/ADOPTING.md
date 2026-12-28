# Adopting @12-apps/br-lookup

A **server library**, not a plugin: no manifest, no routes, no tables, no env.
Adopting it is an import and a few injected ports.

| Surface | Export | What the host hands in |
|---|---|---|
| **Geocoder** | `createGeocoder` | the fetch and the User-Agent |
| **CNPJ** | `createCnpjLookup` | the fetch, the User-Agent and `respell`, the address a CEP names |
| **GTIN** | `createGtinLookup` | a search fetch, a product fetch, the User-Agent and `readGtin` |
| **Prisma / manifest** | none | deliberate: nothing to mount or migrate; an argued exemption in `.wiring-conformance.json` |

## Host rules

1. **Say who is asking.** `userAgent` is a name and a contact URL; Nominatim
   refuses a caller that does not give one.
2. **Own the network.** The fetch is where the host logs each call. Honour the
   `signal`: it is the only deadline. The package never retries. Pass the
   answer's `status` through (the platform's `fetch` does): `lookupCnpj` caches
   a "no record" only for a 404, and without a status every miss is asked again.
3. **Keep the providers' limits.** The package meters nothing: routes,
   permissions and rate limits are the host's.
4. **`respell` answers `null`** when the code is unknown or its lookup failed;
   the registry's own spelling then stays. It must not throw.
5. **`readGtin` is your own barcode reader**: the valid GTIN of a raw code, or
   `null`. A candidate it refuses is never shown.
6. **Attribute the data** where your screens show it: OpenStreetMap and Open Food
   Facts are under the ODbL.
7. **Server only.** The entry is ESM for Node 22 or newer.
