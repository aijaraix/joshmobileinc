# Google review publishing

## Owner-initiated request workflow

Completed appointments in the owner portal show **Request Google Review** only to the owner. Josh can open a WhatsApp draft, open an SMS draft, or copy the message, review it, and tap send himself. The product never sends a customer message automatically.

Set `GOOGLE_REVIEW_URL` to the verified HTTPS Google review/profile URL in the deployment environment. Until it is set, the portal uses a neutral Josh Mobile Google search/profile fallback rather than inventing a review link. Do not put a review URL in public page schema until Josh verifies the profile URL.

1. Ask Josh to provide the real Google Business Profile review URL and record it in `docs/seo/business-facts.json` as `reviewUrl`. Keep it `null` until the profile and URL are verified.
2. Publish only reviews that appear on Josh Mobile's Google profile and that Josh has permission to quote. Do not create example, paraphrased, composite, or incentivized reviews.
3. Before publishing any quote, preserve the reviewer attribution Josh has permission to display, the actual rating, exact approved text, date, and a URL to the source review. Do not use sample reviewer details or example ratings.
4. Check the source URL, spelling, attribution permission, and date before committing. If a review cannot be verified, leave it out.
5. Do not add aggregate-rating or `Review` structured data unless the visible page and source evidence satisfy Google’s current guidelines.
