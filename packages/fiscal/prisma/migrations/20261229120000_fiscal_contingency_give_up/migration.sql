-- @domains: fiscal
-- @12-apps/fiscal (FUT-9466): a contingency NFC-e SEFAZ rejected may be given up
-- by the store instead of corrected and resent. Its document becomes ABANDONED
-- (a final status) through an event of kind GIVE_UP, and is no longer the
-- subject's live document, so the sale may be issued again. Every change only
-- widens: every row the previous release writes still passes the checks, and the
-- live index now leaves out ABANDONED rows, which no previous release writes.

ALTER TABLE "fiscal_documents" DROP CONSTRAINT "fiscal_documents_status_check";
ALTER TABLE "fiscal_documents" ADD CONSTRAINT "fiscal_documents_status_check"
  CHECK ("status" IN ('PENDING', 'SUBMITTED', 'AUTHORIZED', 'REJECTED', 'DENIED', 'CONTINGENCY', 'CANCELLED', 'REPLACED', 'ABANDONED'));

ALTER TABLE "fiscal_document_events" DROP CONSTRAINT "fiscal_document_events_kind_check";
ALTER TABLE "fiscal_document_events" ADD CONSTRAINT "fiscal_document_events_kind_check"
  CHECK ("kind" IN ('SUBMIT', 'AUTHORIZE', 'DENY', 'REJECT', 'RETRY', 'SIGN_OFFLINE', 'REPLACE', 'CANCEL', 'LOOKUP', 'INUTILIZE',
                    'DEFER', 'RESIGN', 'RELEASE', 'WARN', 'LINK_PAYMENT', 'GIVE_UP'));

DROP INDEX "fiscal_documents_live_subject_key";
CREATE UNIQUE INDEX "fiscal_documents_live_subject_key"
  ON "fiscal_documents"("owner_id", "subject_id", "model")
  WHERE "status" <> 'REPLACED'
    AND "status" <> 'ABANDONED'
    AND NOT ("status" = 'REJECTED' AND "series_kind" = 'ONLINE' AND "protocol" IS NULL);
