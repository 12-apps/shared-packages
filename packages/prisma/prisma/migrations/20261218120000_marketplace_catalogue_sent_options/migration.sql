-- @domains: marketplace
-- @12-apps/marketplace: what the last catalogue publish sent for each of an item's
-- options, the photo the marketplace holds for it and its price and availability
-- (FUT-7395). Additive and replay-safe: one nullable column. The previous release
-- never reads or writes it, so it is unaffected.
ALTER TABLE "marketplace_catalogue_publications" ADD COLUMN IF NOT EXISTS "sent_options" JSONB;
