-- @12-apps/consent: the baseline of `marketing_consents`, copied into a host's
-- migrations folder by its plugin-migration sync. Runs identically on
-- PostgreSQL and PGlite.
--
-- REPLAY SAFETY: the first host already has this table, with rows, made by its
-- own migration with these exact names. Every statement does nothing there.
-- `IF NOT EXISTS` on the table skips it whole, which is right for a BASELINE:
-- it adds no column that table lacks. A later column is its own migration, with
-- `ADD COLUMN IF NOT EXISTS`.
--
-- NO foreign keys: `user_id` and `client_id` are by-value scalars, and the
-- host's own migration adds the constraints to its own tables (recommended:
-- both ON DELETE CASCADE).
CREATE TABLE IF NOT EXISTS "marketing_consents" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "granted_at" TIMESTAMP(3) NOT NULL,
    "source" TEXT NOT NULL,
    "wording_version" TEXT NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "revoked_source" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "marketing_consents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "marketing_consents_channel_check" CHECK ("channel" IN ('EMAIL')),
    CONSTRAINT "marketing_consents_source_check" CHECK ("source" IN ('SIGNUP', 'CHECKOUT', 'ACCOUNT')),
    CONSTRAINT "marketing_consents_revoked_source_check"
        CHECK ("revoked_source" IS NULL OR "revoked_source" IN ('ACCOUNT', 'UNSUBSCRIBE_LINK', 'LIST_UNSUBSCRIBE')),
    CONSTRAINT "marketing_consents_revoked_pair_check" CHECK (("revoked_at" IS NULL) = ("revoked_source" IS NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS "marketing_consents_user_id_client_id_channel_key"
    ON "marketing_consents"("user_id", "client_id", "channel");

-- The active consents of one store.
CREATE INDEX IF NOT EXISTS "marketing_consents_active_idx"
    ON "marketing_consents"("client_id", "user_id") WHERE "revoked_at" IS NULL;
