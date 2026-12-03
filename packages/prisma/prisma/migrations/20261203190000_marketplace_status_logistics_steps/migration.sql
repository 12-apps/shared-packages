-- @domains: marketplace
-- @12-apps/marketplace: the store's own courier reported to a marketplace (FUT-6166).
-- Additive and replay-safe: the step CHECK of `marketplace_status_updates` is
-- widened with the five Logistics steps, each a claim row of the `logistics`
-- outbound job. The previous release never writes them, so it is unaffected.
ALTER TABLE "marketplace_status_updates" DROP CONSTRAINT IF EXISTS "marketplace_status_updates_step_check";
ALTER TABLE "marketplace_status_updates" ADD CONSTRAINT "marketplace_status_updates_step_check"
    CHECK ("step" IN (
        'READY', 'DISPATCHED', 'HANDED_OVER', 'CONCLUDED',
        'LOGISTICS_ASSIGNED', 'LOGISTICS_GOING_TO_ORIGIN', 'LOGISTICS_ARRIVED_AT_ORIGIN',
        'LOGISTICS_DISPATCHED', 'LOGISTICS_ARRIVED_AT_DESTINATION'
    ));
