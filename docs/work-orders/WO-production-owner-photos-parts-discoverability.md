# Owner photos and parts quote discoverability

**Scope:** Review the current production build and make photo upload and manual wholesale parts quotes easy for Josh to find and use from the owner workspace.

## Existing behavior confirmed

- Production is running commit `c94d6b7a5b90be1c2e492ea63590a9619d989bd6`, which contains the merged photo library and parts quote approval work.
- Photo and parts backend workflows already exist. Photo reads, uploads, edits, and deletes are owner-only; uploads are private Vercel Blob objects. A work post becomes public only when the owner publishes it with explicit approval.
- Parts research is manual. Supplier cost, markup/tax snapshots, owner approval, private quote links, and approve/decline are implemented. The quote screen lacked a per-quote markup input and did not retain the sales-tax checkbox as a future default. No supplier API or automatic customer message is used.
- The admin home did not have direct Photos or Parts Quotes actions. The parts button was lower in the job detail and called the task a “parts lookup.”
- Photo upload rejected HEIC/HEIF, limited original phone photos to 12 MB, and photo records had no private per-photo caption field.

## Changes

- Add clear Parts Quotes and Photos cards on the admin home, with Photos visible only to the owner role. Rename the selected-job action to “Parts quote” and make the manual AutoZone Pro entry steps clear.
- Keep the 30% global markup as the default while allowing an override per quote; snapshot the selected markup and tax rate on that quote. Save the “Add sales tax” default in Pricing so future quotes inherit Josh’s choice.
- Add private editable captions to individual photo-library entries. Captions on the owner library are not included in public output; a public work post uses its separately entered and reviewed caption.
- Convert HEIC/HEIF to JPEG in the browser, accept originals up to 50 MB, keep the 3 MB compressed upload limit and bounded batch size, and report preparation errors in the progress status.
- Bump the owner service-worker cache so existing installed dashboards do not keep an old upload module.
- Public approval copy explicitly prohibits names, license plates, addresses, and faces in selected photos or post text.

## Validation and limits

- `npm test` — 126 tests passed. `npm run build` — passed. `git diff --check` — passed.
- Automated tests use local synthetic records; temporary photo/quote fixtures are cleared from the local test store.
- Production verification was limited to confirming the current production deployment and observing the logged-out owner sign-in page. No Josh credentials were available in this run, so authenticated production upload, owner dashboard screenshots, and a throwaway production quote could not be exercised.
- The local 390 × 844 browser screenshot run could not launch Chromium (`/usr/bin/chromium` points to a missing binary); the Playwright browser download was blocked with HTTP 403. No screenshots are claimed from this run.
- No deployment, production storage write, Square operation, customer message, or supplier interaction is part of this work.

## Follow-up fixes for PR #35

- Regenerated `public/photo-upload.js` from `public/photo-upload-client.js`; the built bundle is UTF-8 JavaScript, parses with `node --check`, and contains both the `uploadPhotos` export and HEIC conversion path. `npm run build` now bundles before running integrity checks so a damaged generated bundle can be repaired by the normal build.
- Added generated-bundle and repository-root checks. The build rejects invalid UTF-8, NUL bytes, JavaScript syntax errors in `public/photo-upload.js` or `public/upload.js`, and unexpected root-level files. Tests cover malformed bundle samples and a synthetic junk filename.
- Kept the production origin allowlist unchanged. The request guard accepts an HTTPS Josh Mobile Vercel host only when `VERCEL_ENV=preview` and that exact host matches `x-forwarded-host` or `host`. JSON content type remains required; tests cover production, preview, host mismatch, other Vercel projects, HTTP, arbitrary origins, and content type.
- The preview's Vercel Authentication gate remains unchanged. It is separate from the application-level origin guard and still prevents an authenticated browser review when Vercel SSO has not authorized the preview.
- Local automated results: `npm ci` completed; `npm test` passed with 132 tests; `npm run build` passed; `node --check public/photo-upload.js` passed; `git diff --check` passed. No junk files are present at the repository root.
- **Visual review remains unverified.** The available Chromium launcher points to missing `/usr/lib/chromium/chromium`, and the preview owner route is behind Vercel Authentication. Responsive CSS was reviewed in source, but no 390 × 844 or 1440 × 900 owner-dashboard screenshots were captured. No visual acceptance is claimed.
