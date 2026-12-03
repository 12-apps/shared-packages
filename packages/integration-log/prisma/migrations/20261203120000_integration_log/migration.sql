-- @12-apps/integration-log (FUT-566, FUT-567): every attempt against an
-- external integration, redacted and capped before it is written, and the
-- correlation index the timeline query reads. Additive only: two new tables.
-- The CHECK constraints mirror the core's own validation; Prisma cannot
-- express them, so they live here.

-- CreateTable
CREATE TABLE "integration_attempts" (
    "id" TEXT NOT NULL,
    "integration" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "tenant_id" TEXT,
    "correlation" JSONB NOT NULL DEFAULT '{}',
    "meta" JSONB,
    "started_at" TIMESTAMP(3) NOT NULL,
    "duration_ms" INTEGER NOT NULL,
    "request_method" TEXT,
    "request_url" TEXT,
    "request_headers" JSONB,
    "request_body" JSONB,
    "response_status" INTEGER,
    "response_headers" JSONB,
    "response_body" JSONB,
    "error_class" TEXT,
    "error_message" TEXT,
    "error_code" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "integration_attempts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "integration_attempts_direction_check"
      CHECK ("direction" IN ('outbound', 'inbound')),
    CONSTRAINT "integration_attempts_outcome_check"
      CHECK ("outcome" IN ('ok', 'failure', 'timeout', 'refused')),
    CONSTRAINT "integration_attempts_attempt_number_check"
      CHECK ("attempt_number" >= 1),
    CONSTRAINT "integration_attempts_duration_ms_check"
      CHECK ("duration_ms" >= 0)
);

-- CreateTable
CREATE TABLE "integration_attempt_correlations" (
    "attempt_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "tenant_id" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "integration_attempt_correlations_pkey" PRIMARY KEY ("attempt_id","kind")
);

-- CreateIndex
CREATE INDEX "integration_attempts_integration_started_at_idx" ON "integration_attempts"("integration", "started_at");

-- CreateIndex
CREATE INDEX "integration_attempts_outcome_started_at_idx" ON "integration_attempts"("outcome", "started_at");

-- CreateIndex
CREATE INDEX "integration_attempts_tenant_id_started_at_idx" ON "integration_attempts"("tenant_id", "started_at");

-- CreateIndex
CREATE INDEX "integration_attempts_started_at_idx" ON "integration_attempts"("started_at");

-- CreateIndex
CREATE INDEX "integration_attempts_expires_at_idx" ON "integration_attempts"("expires_at");

-- CreateIndex
CREATE INDEX "integration_attempt_correlations_kind_value_started_at_idx" ON "integration_attempt_correlations"("kind", "value", "started_at");

-- AddForeignKey
ALTER TABLE "integration_attempt_correlations" ADD CONSTRAINT "integration_attempt_correlations_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "integration_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

