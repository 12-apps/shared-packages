-- @domains: marketplace
-- @12-apps/marketplace: the buyer's disputes (FUT-6099, iFood's Negotiation Platform).
-- Additive and replay-safe, like the engine's earlier migrations: one new table
-- with its CHECKs and indexes. No foreign key into a host table, and nothing the
-- previous release reads is changed.
--
-- `marketplace_disputes` holds one row per dispute: what the marketplace sent
-- (kept as it came, so an answer is judged against this dispute's own reasons
-- and alternatives), the store's answer and its fate, and the marketplace's
-- settlement. Money in cents.

CREATE TABLE IF NOT EXISTS "marketplace_disputes" (
    "id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "external_order_id" TEXT NOT NULL,
    "dispute_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "action" TEXT NOT NULL,
    "handshake_type" TEXT,
    "reason" TEXT,
    "message" TEXT,
    "evidences" JSONB NOT NULL DEFAULT '[]',
    "items" JSONB NOT NULL DEFAULT '[]',
    "requested_amount_cents" INTEGER,
    "expires_at" TIMESTAMP(3),
    "opened_at" TIMESTAMP(3) NOT NULL,
    "timeout_action" TEXT,
    "alternatives" JSONB NOT NULL DEFAULT '[]',
    "reject_reasons" JSONB NOT NULL DEFAULT '[]',
    "accept_reasons" JSONB NOT NULL DEFAULT '[]',
    "answer" TEXT,
    "answer_reason_code" TEXT,
    "answer_alternative_id" TEXT,
    "answer_amount_cents" INTEGER,
    "answer_minutes" INTEGER,
    "answered_at" TIMESTAMP(3),
    "answer_failure" TEXT,
    "settlement" TEXT,
    "settled_at" TIMESTAMP(3),
    "settled_amount_cents" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "marketplace_disputes_pkey" PRIMARY KEY ("id")
);

DO $$ BEGIN
    ALTER TABLE "marketplace_disputes" ADD CONSTRAINT "marketplace_disputes_provider_shape"
        CHECK ("provider" ~ '^[A-Z][A-Z0-9_]*$');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_disputes" ADD CONSTRAINT "marketplace_disputes_status_check"
        CHECK ("status" IN ('OPEN', 'SENDING', 'ANSWERED', 'SETTLED'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_disputes" ADD CONSTRAINT "marketplace_disputes_answer_check"
        CHECK ("answer" IS NULL OR "answer" IN ('ACCEPT', 'REJECT', 'ALTERNATIVE'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_disputes" ADD CONSTRAINT "marketplace_disputes_settlement_check"
        CHECK ("settlement" IS NULL OR "settlement" IN ('ACCEPTED', 'REJECTED', 'EXPIRED', 'ALTERNATIVE_REPLIED', 'OTHER'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "marketplace_disputes" ADD CONSTRAINT "marketplace_disputes_amounts_check"
        CHECK (("requested_amount_cents" IS NULL OR "requested_amount_cents" >= 0)
           AND ("answer_amount_cents" IS NULL OR "answer_amount_cents" > 0)
           AND ("answer_minutes" IS NULL OR "answer_minutes" > 0)
           AND ("settled_amount_cents" IS NULL OR "settled_amount_cents" >= 0));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- One row per dispute: the dedupe of a redelivered or repeated opening.
CREATE UNIQUE INDEX IF NOT EXISTS "marketplace_disputes_provider_dispute_id_key"
    ON "marketplace_disputes"("provider", "dispute_id");

-- The order's disputes (the card, the panel).
CREATE INDEX IF NOT EXISTS "marketplace_disputes_client_id_order_id_idx"
    ON "marketplace_disputes"("client_id", "order_id");

-- The board's read: the live ones…
CREATE INDEX IF NOT EXISTS "marketplace_disputes_client_id_status_idx"
    ON "marketplace_disputes"("client_id", "status");

-- …and those settled since the shift began.
CREATE INDEX IF NOT EXISTS "marketplace_disputes_client_id_settled_at_idx"
    ON "marketplace_disputes"("client_id", "settled_at");

-- The outbound sweep reads only answers still SENDING.
CREATE INDEX IF NOT EXISTS "marketplace_disputes_sending_idx"
    ON "marketplace_disputes"("answered_at")
    WHERE "status" = 'SENDING';
