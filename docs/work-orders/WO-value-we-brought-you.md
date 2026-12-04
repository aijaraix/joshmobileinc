# Work order: Value we brought you

Issue: #30 · Branch: `feat/owner-value-view` · Target: `main`

## Scope and access

Add an owner-only, month-range report for website activity and saved business records. The report returns counts and integer-cent totals only; it does not return or render customer names, contact details, VINs, addresses, or job references. The `value` read action uses the existing `ownerEmail()` authority and returns 403 to the manager account. No paid analytics product or new environment variable is used.

## First-party activity collection

The public page submits an allowlisted event and a route category to `/api/track`. The collector stores daily aggregate counters in the existing private Vercel Blob store. Page paths are reduced to `home`, `work`, or `other`; click events store only their type. It does not save request bodies beyond the two accepted fields, raw IP addresses, user-agent strings, or precise client identifiers. Existing private rate-limit buckets use the store's established hashed client key. Obvious bots and malformed event bodies are ignored or rejected. The browser sends events without awaiting them and catches failures, so logging does not block navigation or booking. Each collector IP is limited to 90 accepted events per minute.

Tracked events: page view, call click, SMS/text click, and booking CTA click. The public form's existing analytics event still runs in memory; only this small allowlist is sent to the first-party endpoint. The report's site visit history begins with this release and is not backfilled.

## Monthly definitions

- Booking requests are non-manual jobs by `createdAt`. They are grouped by saved `referralSource`; blank values show as “Not provided,” and free-text “Other” values are rolled into “Other.” Trashed jobs are omitted from this request count.
- A quote is counted only after the owner presses **Mark quote sent** on a job that has a recorded quoted subtotal or final total. This records `quoteSentAt` and an internal timeline note. It sends no email, SMS, or other customer communication. Managers cannot use the action.
- A won job is a job with `paymentStatus === "paid"` and an integer-cent final total. Revenue uses `finalJobTotalCents`, falling back to `finalChargedCents` for older records. Partial payments are shown as a separate job count and excluded from won revenue. New payment-status changes record `paymentRecordedAt`; older records use actual service/appointment time, then creation time, as the month fallback. This is a saved staff payment record, not processor verification.
- Parts savings is the signed difference `(retailPriceCents - supplierPriceCents) * quantity` for every recorded supplier quote with both integer-cent prices. Rows with either price missing are skipped. A negative value is retained when the saved supplier quote is more than its retail comparison. Nothing estimates or fills in retail prices. Because all recorded quotes are summed, this is a quote comparison total, not a statement of customer discounts or completed purchases.
- Visits and clicks are daily first-party counts by event type. The owner chooses inclusive UTC calendar months; job dates are interpreted by their saved UTC timestamps.

## Validation

Tests cover monthly aggregation, referral breakdown, missing retail/supplier prices, won and partial-payment rules, owner-only read and quote marking, event allowlisting, bot filtering, rate limits, aggregate privacy, and non-blocking browser tracking. Run `npm test` and `npm run build` before opening the preview PR.
