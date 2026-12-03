-- @domains: marketplace
-- @12-apps/marketplace: linking a store through the software's CENTRALIZED app (FUT-5798).
-- Additive and replay-safe: two nullable columns and one index on
-- `marketplace_link_attempts`. Nothing the previous release reads changes.
--
-- `seen_at` is when the app's merchant list first showed a store this one may
-- pick (the authorization arrived); `checked_at` is when the list was last
-- asked, so the 30-second check skips an attempt asked moments ago. The index
-- serves that check's walk over the attempts still alive.

ALTER TABLE "marketplace_link_attempts" ADD COLUMN IF NOT EXISTS "seen_at" TIMESTAMP(3);
ALTER TABLE "marketplace_link_attempts" ADD COLUMN IF NOT EXISTS "checked_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "marketplace_link_attempts_expires_at_idx" ON "marketplace_link_attempts"("expires_at");
