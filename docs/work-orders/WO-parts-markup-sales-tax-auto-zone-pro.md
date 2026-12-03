# Work Order — Parts Markup, Optional Sales Tax, and AutoZone Pro Label

**Status:** Implemented for preview review  
**Branch:** `feat/parts-markup-tax-auto-zone` from current `main`  
**Scope:** Private owner dashboard parts estimates and manually recorded supplier quotes

## Goal

Use a 30% default parts markup, allow the owner or staff to edit the markup and
parts sales-tax rate, and let staff opt into a separate 7% sales-tax line on
each manually entered supplier quote. Prefill new quote forms with the label
“AutoZone Pro.”

## Behavior

- New and unset markup settings resolve to 30%; saved numeric markup settings
  are preserved. Legacy stored `null` or blank markup is interpreted as 30% on
  read and will be persisted only if staff saves the parts defaults.
- Parts quote sales tax defaults to 7% and is editable in the private Pricing
  page. Each quote stores its markup percent, sales-tax percent, and tax
  checkbox state at save time, so later default edits do not change its rates
  or whether tax was selected.
- Tax is calculated in integer cents on the marked-up parts subtotal only.
  Labor stays separate and is not included in the parts tax base. The quote
  presentation shows supplier cost, markup, marked-up parts subtotal, optional
  sales tax, labor, and estimate total. Retail price remains stored on each
  quote for future savings calculations.
- “AutoZone Pro” is a supplier name prefill. The owner or staff can enter a
  different supplier. No supplier connection, lookup, order, or data transfer
  was added.
- Saving a quote and approving an estimate do not send email, SMS, WhatsApp,
  push, supplier calls, or customer messages. Approval remains for manual
  discussion only.

## Verification

- Tests cover default and edited markup, tax off/on and after-markup math,
  custom and frozen quote rates, AutoZone Pro prefill, and manual-only quote
  approval behavior.
- Verification passed: `npm test` (106 tests), `npm run build`, and
  `git diff --check`.

## Boundaries

- Based on `main`, independently of photo-library PR #28.
- No photo-library files, public routes, supplier APIs, customer messages,
  production data, environment settings, deployments, or merges are in scope.
