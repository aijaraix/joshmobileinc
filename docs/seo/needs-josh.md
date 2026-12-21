# Facts Josh needs to confirm

## Publish and local coverage

- Coral Springs is the only city marked confirmed for appointment requests in `docs/seo/service-areas.json`. Confirm exact address-level coverage and distinctive, useful copy before setting Parkland, Coconut Creek, Margate, or Tamarac to `true`.
- Confirm the existing home-page biography claim that Josh is a lifelong Coral Springs resident before relying on it in new local copy.
- Confirm which parts of North Broward County are in range. The website should continue to say that Josh confirms each service address before accepting a request.
- The business is appointment-only and has no public walk-in address. Confirm that this remains correct; do not publish a street address.
- After confirming a city and writing distinct, useful page copy, update `scripts/generate-local-seo.mjs` and run `npm run build`. Keep unconfirmed nearby cities on the area hub rather than creating thin doorway pages.
- Confirm the service-specific work, vehicle access, parts, and location requirements Josh wants customers to know. The current pages describe only the service catalog and leave fitment and scope for direct confirmation.
- Vehicle inspections are general visual checks only. They are not Florida state inspections, emissions tests, certifications, or roadworthiness certificates.

## Business profile, hours, and reviews

- `docs/seo/business-facts.json` intentionally has `hours`, `gbpUrl`, and `reviewUrl` set to `null`. Supply confirmed business hours before adding opening-hours schema.
- The Dec 10 scan found no Google Business Profile. Create and verify it, then provide its canonical profile URL for `gbpUrl`. Do not add a fabricated profile link or imply the profile is live before it is.
- The Dec 10 scan found no reviews. Do not add review quotes or rating schema until Josh provides real, permission-cleared reviews and verifiable source URLs.
- Provide the actual Google review URL for `reviewUrl` only after the profile is verified.
- Confirm whether the existing public phone, email, Instagram account, and business name remain current.

## Content and media

- Review each service-page scope and FAQ for the work Josh is prepared to offer. Update any unconfirmed vehicle-specific limits before publication.
- Confirm customer permission and privacy review for every work photo before it is published through the existing owner workflow.
- Review the four article drafts in `docs/seo/drafts/`. Resolve each `facts-to-confirm` item and explicitly approve the copy before creating any public guide page.
- New area pages must add useful city-specific information without relying on invented landmarks, statistics, customer stories, years in business, credentials, or service claims.
