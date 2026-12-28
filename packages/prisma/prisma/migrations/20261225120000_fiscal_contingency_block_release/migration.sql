-- @domains: fiscal
-- @12-apps/fiscal (FUT-5084): what a change of the store's CNPJ needs to know
-- of a contingency block. `released_at`: its holder gave it up and can no
-- longer sign on it, so its unused numbers may be voided at once.
-- `lost_confirmed_by` / `lost_confirmed_at`: a person of the store confirmed
-- that the computer that held it is gone for good; `lost_confirmed_by` is the
-- host's opaque id of that person, stored by value. Additive only: three
-- nullable columns, null on every row written before.

ALTER TABLE "fiscal_contingency_blocks"
    ADD COLUMN "released_at"       TIMESTAMP(3),
    ADD COLUMN "lost_confirmed_by" TEXT,
    ADD COLUMN "lost_confirmed_at" TIMESTAMP(3),
    -- Who and when, or neither; and never for a block its holder may still sign on.
    ADD CONSTRAINT "fiscal_contingency_blocks_lost_confirmed_check"
      CHECK (("lost_confirmed_by" IS NULL) = ("lost_confirmed_at" IS NULL)
         AND ("lost_confirmed_at" IS NULL OR "fate" <> 'OPEN'));
