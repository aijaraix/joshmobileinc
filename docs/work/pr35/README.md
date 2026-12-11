# PR #35 owner workspace screenshots

Full-page Chromium captures of the authenticated owner workspace at 390×844 and 1440×900. The dashboard used a local API mock with fictional records, an `example.invalid` account, and locally generated mechanical illustrations. No live preview, production API, or customer data was used.

- `overview-390x844.png`
- `photos-390x844.png`
- `parts-quotes-390x844.png`
- `overview-1440x900.png`
- `photos-1440x900.png`
- `parts-quotes-1440x900.png`

Developer sign-in, banner, owner access toggle, and audit log captures use a local API mock and fictional `example.invalid` accounts/events:

- `developer-login-390x844.png`
- `developer-login-1440x900.png`
- `developer-banner-390x844.png`
- `developer-banner-1440x900.png`
- `developer-access-toggle-390x844.png`
- `developer-access-toggle-1440x900.png`
- `developer-audit-390x844.png`
- `developer-audit-1440x900.png`

## AICreatesAI developer access

Developer sign-in uses a dedicated account, separate from Josh and staff accounts. Configure these environment variable names through the hosting provider's secure environment settings:

- `DEV_LOGIN_EMAIL` — the dedicated developer account email; it must not match an existing owner or staff account.
- `DEV_LOGIN_PASSWORD_HASH` — a `scrypt17` hash generated with the existing `passwordHash` helper. Store the hash only in the environment; never commit a password or hash.
- `DEV_ACCESS_ENABLED` — the deployment kill switch. When unset, developer access defaults off in production and on in preview. An explicit false value disables access in either environment.

Production sign-in also requires Josh's owner switch. Josh can turn access off from **Owner workspace → Settings → Developer access → Allow AICreatesAI developer access**. The switch is checked on every request, so existing developer sessions stop working on their next request. Developer sign-ins and write attempts appear in **Developer activity log** on the same Settings page.

## Round 3 upload fixes

HEIC photos use the local `libheif-js` WebAssembly decoder in a same-origin owner worker. The owner-only Content Security Policy grants `wasm-unsafe-eval` for WebAssembly compilation; public page CSP does not. No `unsafe-eval` was added. The worker timeout remains 40 seconds, original photos remain limited to 50 MB, and resized JPEGs remain limited to 3 MB. A real HEIC sample from `tests/fixtures/` exercises the decoder in Node.

Developer photo uploads use the same owner/developer role helper as the admin API. Managers remain blocked. The upload callback and the authenticated `photo-upload-complete` action both verify blob size and JPEG magic before marking a photo ready; completion is idempotent, and the client reports an error if confirmation takes more than 15 seconds.

The decoder is distributed as a separate browser bundle and uses `libheif-js` 1.23.7 under LGPL-3.0. The package and libheif license texts are available under `/licenses/` in the deployed site.

The Photos screenshots were refreshed after the upload-completion change using a local API mock, fictional records, and branded workshop imagery. The in-progress `Confirming` status uses the same neutral styling as other informational states; upload failures remain red.
