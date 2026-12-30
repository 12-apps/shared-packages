/**
 * `@12-apps/consent`: a buyer's marketing consent, per store and channel.
 * Server-only. The host hands in the database transaction, the audit log, the
 * secrets with their labels, the wording ids and the copy. The screens are at
 * their own subpaths (`./box`, `./account-setting`, `./unsubscribe-page`).
 */
export * from "./consent";
export * from "./contract";
export * from "./server";
export * from "./signup-tick";
export * from "./unsubscribe-token";
