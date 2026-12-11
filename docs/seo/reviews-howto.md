# Google review publishing

1. Ask Josh to provide the real Google Business Profile review URL and put it in `docs/seo/business-facts.json` as `reviewUrl`. Keep it `null` until verified; the review prompt is hidden while it is null. Run `node scripts/generate-seo-areas.mjs` to sync the public browser facts file and rebuild the area schema and sitemap.
2. Publish only reviews that appear on Josh Mobile's Google profile and that Josh has permission to quote. Do not create example, paraphrased, composite, or incentivized reviews.
3. Add each approved quote to `public/reviews.json` as an object with these required fields: `firstName` (reviewer's first name), `lastInitial` (one initial), `rating` (the actual rating), `text` (the approved exact quote), `date` (the review date), `source` (the literal string `google`), and `sourceUrl` (a URL to that actual Google review). Do not use sample reviewer details or example ratings in the file.
4. Check the source URL, spelling, attribution permission, and date before committing. The public review card links to the cited Google source. If a review cannot be verified, leave it out.
5. Do not add aggregate-rating or Review structured data. The empty request block appears only when a verified review URL exists; it remains hidden while the URL is null.
