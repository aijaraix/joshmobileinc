# Coral Springs local SEO audit and implementation

Date: 2026-12-21
Branch: `feat/local-seo-growth` (draft PR #36)
Base: `main` at `c1d587df66548a6ea10f598678dba01a14ae5f61`

## Scope

Audit the production site and active pull requests for local-search readiness around Coral Springs, then implement the highest-impact on-site improvements without changing production, Vercel settings, customer data, or the owner workspace.

Priority searches:

- mobile mechanic Coral Springs
- mobile brake repair Coral Springs
- mobile battery, alternator, and starter replacement Coral Springs
- mobile diagnostics Coral Springs
- mobile spark plug replacement Coral Springs

## Audit findings

### Production site before this branch

- The homepage was the only conventional URL in `sitemap.xml`; `/privacy` was discoverable through a crawl but was not listed there. The separate approved-work sitemap was already advertised in `robots.txt`.
- The homepage title, description, H1, and primary service-area copy emphasized the broader phrase “North Broward” instead of Coral Springs, despite the page identifying Josh as a lifelong Coral Springs resident.
- The homepage had valid `AutoRepair` JSON-LD, a canonical URL, index directives, and consistent contact facts. It did not invent a shop address or opening hours.
- Existing service content covered brakes, suspension, ignition, filters, and visual checks. It did not provide useful landing pages or intake options for battery/alternator/starter concerns or mobile diagnostics.
- The public contact facts were consistent: `Josh Mobile Inc.`, `(646) 796-7322`, `joshmobileinc@gmail.com`, mobile appointment-only service, and no public walk-in address.
- The footer phone was tap-to-call and the page had booking links, but there was no paired mobile call/request action.
- Field Core Web Vitals could not be confirmed through the PageSpeed API because the service returned a rate-limit response. Local Lighthouse measurements and responsive screenshots are recorded during acceptance instead; these are lab measurements, not CrUX field data.

### Existing local SEO pull request

Draft PR #36, `feat/local-seo-growth` at `196252798932c914d292a41e15faf0328dd3a1a3`, contained useful page concepts but was based on the older `c94d6b7a5b90be1c2e492ea63590a9619d989bd6` revision. Updating that tree without first syncing it would overwrite newer owner photo/auth integrity work and appointment changes now on `main`. Its own notes also said the full build and screenshots had not been run, and it omitted dedicated battery/alternator/starter and diagnostic targets. The corrected implementation was prepared from current `main`, then merged into the existing PR branch with PR #36’s useful research drafts retained and its superseded duplicate pages/generators removed.

### Search landscape

Current search-result sampling showed dedicated Coral Springs mechanic pages from local competitors and marketplace/category pages, including Yelp. Josh Mobile needs one strong, truthful Coral Springs entity page and useful service-intent pages, not thin nearby-city doorway pages.

## Implemented

- Localized the homepage title, description, H1, social metadata, body copy, service-area copy, and `AutoRepair` offer catalog around Coral Springs.
- Added eight substantial service pages:
  - mobile brake repair
  - battery, alternator, and starter service
  - mobile diagnostics
  - spark plug and ignition-coil replacement
  - suspension
  - engine air filter
  - cabin air filter
  - general visual vehicle check
- Added `/areas` and `/areas/coral-springs`. Nearby cities are described only as addresses Josh must confirm; no unsupported city pages were created.
- Added unique title, description, canonical, H1, Open Graph/Twitter tags, `AutoRepair`, `Service`, and breadcrumb schema where appropriate.
- Kept NAP and service facts consistent. No street address, hours, review count, star rating, guarantee, or unverified Google Business Profile URL was added.
- Added service-page links from the homepage, new intake choices for starting/charging systems and diagnostics, and shared server/client validation for those choices.
- Added tap-to-call and request CTAs to every local page and a paired mobile action bar.
- Added responsive WebP image variants and intrinsic dimensions for the main local/service photography.
- Expanded the sitemap to include the homepage, work, privacy, area pages, and all eight service pages while excluding owner, quote, and error routes.
- Added deterministic local-page generation to the release build, plus build guards and tests for metadata, canonicals, H1s, schema validity, NAP consistency, CTAs, sitemap coverage, and unverified schema claims.

## Acceptance record

- `npm ci`: passed
- `env -u VERCEL_ENV npm test`: 170 passed, 0 failed
- `VERCEL_ENV=preview npm test`: 170 passed, 0 failed
- `env -u VERCEL_ENV npm run build`: passed
- `VERCEL_ENV=preview npm run build`: passed
- Playwright route QA: 13 public routes at 390×844 and 1440×900; 0 overflow failures, 0 broken internal links, 0 broken images
- `git diff --check`: passed before final commit
- Mobile screenshot: `/tmp/josh-local-seo-coral-springs-390x844.png` (not committed)
- Desktop screenshot: `/tmp/josh-local-seo-coral-springs-1440x900.png` (not committed)
- Lighthouse mobile lab audit: Performance 100, Accessibility 100, Best Practices 100, SEO 100; FCP 1.1 s, LCP 1.2 s, CLS 0, TBT 0 ms. Field CWV remain unverified until enough real-user CrUX data are available.

## Off-site work for this week

1. Verify the Google Business Profile as a service-area business using the exact public name and phone; hide any residential address, set truthful hours, use the best available primary category, and make Coral Springs the primary service area.
2. Add the same service list to the profile and use a tagged appointment link to `https://joshmobileinc.com/#book` so calls, site visits, and requests can be attributed.
3. Ask completed customers for honest Google reviews through the direct review link, with no incentive or scripted keywords; reply to every review.
4. Claim and normalize Yelp, Apple Business Connect, Bing Places, Facebook, and relevant local directories using the same name, phone, website, and service-area/no-walk-in description; remove duplicate listings.
5. Post real, permission-cleared work photos and short service updates weekly, answer profile questions accurately, and review calls, website clicks, request sources, and tagged traffic each month.
