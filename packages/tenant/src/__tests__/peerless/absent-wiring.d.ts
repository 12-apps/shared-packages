/**
 * `@12-apps/wiring` as a host without it sees it: a module that exports
 * nothing. `tsconfig.network-peerless.json` maps the optional peer here, so a
 * type the `./network` entry takes from wiring is a TS2305 in `check-types`
 * (FUT-9282).
 */
export {};
