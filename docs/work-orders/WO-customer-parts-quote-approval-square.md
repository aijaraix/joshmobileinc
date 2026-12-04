# Work Order — Customer Parts Quote, Approval, and Square Link

**Status:** Implemented for preview review  
**Branch:** `feat/customer-parts-approval-square`, based on `main` after PR #31 merged  
**Related:** Issue #33; incorporates owner report changes from open PR #32 for shared dashboard/API review

## Delivered

- Kept supplier research and AutoZone Pro cost entry manual. No supplier API,
  scraping, automatic order, or supplier contact was added.
- Kept each estimate linked to its parts request, customer job, and vehicle.
  The private owner dashboard shows a parts quote state on request rows and in
  the linked job dossier: none, drafted, approved for discussion, sent,
  customer approved, or paid.
- Added owner-only estimate sharing after owner approval. It creates a 256-bit
  random link token; only its SHA-256 digest is stored. Josh copies and sends
  the link himself. Link creation and the manual “Mark link sent” action send
  no email, SMS, push alert, or other customer communication.
- Added a public quote page that returns only an approved parts description,
  customer parts amount (with markup already included), optional sales-tax
  line, labor, and total. It does not return supplier cost, customer contact
  details, vehicle identification, or the job ID. Customers can approve or
  decline once. The decision is recorded on the quote, parts request, job, and
  timelines; it does not charge or notify anyone.
- Added an optional, manually pasted Square payment link after customer
  approval. The URL is restricted to HTTPS Square domains; this branch does not
  call Square, create an invoice, initiate a charge, or configure a webhook.
  Josh continues to record payment in the existing job payment-status field.
- Added an explicit “Copy estimate to job quote” action. Existing staff-entered
  quote/payment values require a separate browser confirmation before the API
  accepts replacement.
- When a customer-approved parts quote is marked paid in the owner job record,
  the dashboard directs Josh to confirm/schedule the install using the
  existing appointment fields and calendar.
- Included PR #32’s owner report changes on this shared-dashboard branch and
  preserved its quote-sent and payment signals. Added a customer-approved
  quote count keyed to the recorded customer decision timestamp. PR #32 remains
  open and should be reviewed against this branch’s combined dashboard edits.

## Verification

Tests cover the job linkage, high-entropy token shape, missing-token/list
behavior, public-data allowlist, owner approval gate, customer approval and
decline, no automatic message path, optional Square URL validation, explicit
copy-to-job overwrite confirmation, and approved-quote reporting. Full project
verification passed: `npm test` (114 tests), `npm run build`, and
`git diff --check`.

## Boundaries

No production deployment, environment or DNS change, database migration,
production data access, live charge, Square API call, webhook, automatic
customer message, PR merge, or photo-library change is part of this work.
