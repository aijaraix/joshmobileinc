# Josh Mobile photo library work order

## Scope

Add an owner-only photo library to the existing private dashboard. Josh can upload one or many phone photos, search/filter them, edit alt text and tags, replace/delete/reorder photos, and group photos into private drafts or published work posts. Published posts appear in the homepage Recent Work module and at `/work`.

## Storage and security

The app already uses Vercel Blob for private job media and private JSON CRM records. Work photos use the same Blob token and add two private JSON prefixes:

- `work-photo-media/<uuid>.jpg` stores resized JPEG image bytes.
- `work-photos/<uuid>.json` stores library metadata and upload state.
- `work-posts/<uuid>.json` stores work post fields, publication state, photo IDs, and private optional job/customer links.

No SQL database or schema migration is needed. Existing job records and uploads are unchanged. A public image response is available only while the photo belongs to a published post; draft photos are served only by the signed-in owner's dashboard route. The public post projection deliberately removes job IDs, customer IDs, account details, and owner metadata.

All dashboard photo and post writes require the Josh owner account. Blob upload permission is short lived and bound to one private image path and exact upload size. Uploads accept JPEG, PNG, WebP, HEIC, or HEIF originals up to 50 MB; the browser converts HEIC/HEIF and decodes/re-encodes each as JPEG at up to 2048 px and quality 0.82, removing EXIF metadata. Compressed JPEGs are capped at 3 MB and batches at 20 photos.

## Public experience

- The homepage shows up to the six latest published posts.
- `/work` lists every published post with responsive cards, lazy images, captions as alt text, a lightbox, and a before/after range slider when both paired photo IDs are set.
- `/api/work-sitemap` provides an image sitemap generated from published posts. `robots.txt` advertises it.
- `/api/work` returns only published, customer-safe post fields; `/api/work-image` serves an image only if it belongs to a currently published post.
- The public page creates a small `CollectionPage` / `ItemList` JSON-LD block from published post data. It makes no claims beyond Josh's entered title, caption, service, vehicle, and images.

## Privacy approval and empty states

- Uploads and library photos remain private by default. A photo is eligible for
  public delivery only when it is selected into a published post and the owner
  checks the public-approval box for that post. The server rejects publishing
  without that explicit approval, and unpublishing clears it. Historical posts
  without an approval record stay private.
- Before publishing, the owner must confirm they reviewed all selected photos
  and text. The confirmation covers customer names, license plates, addresses,
  and faces that do not have owner approval for public sharing. The public
  response is an allowlist and never includes customer names, addresses,
  plates, job/customer IDs, or owner metadata; linked job records stay private.
- The public `/work` page and homepage Recent Work module have a designed empty
  state with one working action: request service at `/#book`. The gallery uses
  a single-column layout on 390 px phones and two columns on larger screens.
- Upload callbacks use the preview deployment host for preview uploads; the
  production callback remains `https://joshmobileinc.com/api/photo-upload`.
  Upload authorization uses the shared configured `ownerEmail()` function.
  Public work images are marked `noindex`.

## Rebase and verification

- Rebased `feat/photo-library` onto current `main`, including PR #31 (parts
  markup and tax) and PR #34 (quote approval and Square link). Conflicts in the
  admin routes, owner dashboard, styles, service worker, and owner branding
  test were resolved with both feature sets retained. The owner service-worker
  cache is versioned to `jm-owner-shell-v6` and includes the photo upload
  modules.
- Added an explicit, mobile-readable approval checkbox style to the owner post
  editor. The public gallery uses a single-column card layout below 760 px,
  with compact photo and empty-state sizing below 600 px, including 390 px.
- Local verification: `npm test` passed (122 tests), `npm run build` passed,
  and `git diff origin/main --check` passed. GitHub CI is billing-blocked and
  was not awaited. Automated browser screenshots could not be captured in this
  environment because its Chromium launcher points to a missing browser binary;
  the 390 px and desktop responsive rules are present in the checked CSS, but
  visual screenshot review remains open.

## Environment and release

No new environment variables are needed. The feature uses the existing `BLOB_READ_WRITE_TOKEN`, `JM_SESSION_SECRET`, and owner authentication. Do not add or change any live environment settings as part of this preview. If the target Vercel project does not already have its Blob store token available to preview deployments, it will need `BLOB_READ_WRITE_TOKEN` configured in Preview scope by the owner before upload testing.

No production deployment, DNS edit, live environment edit, live database change, payment change, or merge is included. Vercel should create a Preview deployment from the branch when the connected Git integration builds it.

## Implementation files

- `lib/photo-library.mjs`: validation, storage paths, draft/publish logic, public projection.
- `api/admin.mjs`, `api/photo-upload.mjs`, `api/photo-image.mjs`, `api/work.mjs`, `api/work-image.mjs`, `api/work-sitemap.mjs`: owner writes, signed uploads, private and public image serving, public list/sitemap.
- `public/owner/index.html`, `public/owner/photos.js`, `public/owner/dashboard.js`, `public/owner/dashboard.css`: mobile-first owner library and post editor.
- `public/work.html`, `public/work.js`, `public/work.css`, `public/recent-work.js`: public gallery and homepage module.
- `tests/photo-library.test.mjs`: publication privacy, delete protection, and pairing regression tests.
