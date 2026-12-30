# @12-apps/consent

A buyer's marketing consent, per store and channel: grant it, revoke it, list
it, carry the tick through a sign-up, prove the unsubscribe link of a mail, and
draw the three screens where the buyer does so. Host-free: the secrets with
their labels, the wording ids, the copy, the router and the database are all
arguments, and none has a default.

The rules it keeps:

- Consent is per buyer, store and channel. A tick at one store says nothing
  about another.
- Only the person's own session grants. An impersonated session or an agent's
  bearer is refused.
- Unticked never revokes. Only an explicit act does: the account's switch, the
  mail's link, the one-click header.
- Both ways are idempotent. A second grant keeps the first date, a second revoke
  keeps the first date, and neither writes a second audit row.
- Every change writes the host's audit row in the same transaction.

## Exports

| subpath | side | what it holds |
|---|---|---|
| `@12-apps/consent` | server | `grantMarketingConsent`, `revokeMarketingConsent`, `isMarketingConsentActive`, `marketingConsentAsk`, `listAccountConsents`; the sign-up tick (`signSignupTick`, `applySignupTick`); the unsubscribe token (`signUnsubscribeToken`, `readUnsubscribeToken`, `oneClickToken`); the routes (`createApiConsent`) and their input schemas |
| `@12-apps/consent/token` | server | `createTokenSigner({ secret, label })`, the HMAC signer the two tokens use |
| `@12-apps/consent/tick` | client | `withMarketingConsent`, `sendSignupTick`: light enough for a page's first load |
| `@12-apps/consent/box` | client | `MarketingConsentBox`, `OrderMarketingConsent` (checkout), `SignupConsent` |
| `@12-apps/consent/account-setting` | client | `MarketingConsentSetting`, one switch per store |
| `@12-apps/consent/unsubscribe-page` | client | `UnsubscribePage`, where a mail's link lands |
| `@12-apps/consent/manifest`, `/manifest/server` | wiring | the `db` and `http` capabilities |

The root is server only. A screen is always imported from its own subpath, so it
never brings the server half or another screen with it.

`prisma/` ships the `marketing_consents` model and its baseline migration.

[ADOPTING.md](./ADOPTING.md) has every port, the values a host must never
change, the table's contract and each screen's slots.
