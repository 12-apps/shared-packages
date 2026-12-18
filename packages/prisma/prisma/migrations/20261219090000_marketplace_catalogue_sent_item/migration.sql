-- @domains: marketplace
-- @12-apps/marketplace: what the last catalogue publish sent for an item beyond
-- its price, photo and options' prices: its name, description, category, photo
-- URL and option groups with each option's name and photo URL (FUT-7396), so a
-- re-send tells a price or status change apart and sends it as a PATCH. Additive
-- and replay-safe: one nullable column the previous release never reads.
ALTER TABLE "marketplace_catalogue_publications" ADD COLUMN IF NOT EXISTS "sent_item" JSONB;
