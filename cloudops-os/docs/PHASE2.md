# Phase 2: Brands, content pipeline and public brand pages

## What changed
- **Brands** (new sidebar item under content, or type `brands` in the command bar): two brands, Kids and Cloud, that never mix.
  Each has a name, tagline, about text, colour, YouTube / Instagram / LinkedIn links, posting days and an account-setup checklist.
  Working names are "Kids Studio" and "Cloud Engineering"; rename them in Brands → Setup.
- **Content pipeline**: Idea → Research → Script → Video generation → Editing → Review → Scheduled → Published → Performance analysis.
  Fields: title, platform, category, description, research, script, AI prompt, caption, hashtags, thumbnail, video link,
  publishing date, published link, views / likes / comments / shares, what to improve, notes.
- **Views per brand**: Board (move cards with ← →), Calendar (planned posting days shaded), List, Analytics (bar graphs), Setup.
- **Public pages**: `/kids` and `/cloud`, built only from records you approved as public.
  - `/kids`: no cookies, no analytics, no forms, no comments, no service worker. Parent-friendly section.
  - `/cloud`: SEO and social preview tags; counts visits by `?src=` (for example `/cloud?src=ig`) without cookies, IPs or IDs.
  - `/` still redirects to the portfolio.

## Rules enforced on the server
- A Kids item can only use Kids platforms and categories; same for Cloud (Academy and Website are Cloud only).
- Scheduled needs a date. Published needs the published link.
- Only published items with a link can be shown publicly, and a public item cannot move back out of Published.
- The public pages get only: title, description, platform, category, date, thumbnail and link (brand: name, tagline, about, colour, links).
  Scripts, prompts, research, notes, metrics, setup progress and posting days never leave the private partition.

## Database changes
- New record types `Brand` and `ContentItem` in the existing records store (no migration needed).
- New table `page_visits (day, page, src, n)` created automatically on first use.

## Configuration
Nothing new. No new environment variables.

## Tests
- core: 74 passed (brand separation, public projection).
- api: 64 passed (brand mixing refused, unpublished never public, edits keep private fields out, brand settings stay private).
- Lint and typecheck clean; production build passes.
- Browser check: publish from the dialog shows on `/cloud`; a Kids item cannot pick Cloud categories; Published without a link is refused;
  board moves; setup checklist; rename shows on `/kids`; `/kids` and `/cloud` send no Set-Cookie.

## Limits
- Metrics are typed in by you; YouTube and Instagram APIs are not connected.
- Publishing stays manual: post on the platform, paste the link, move to Published, tick "Show on the public page".
- Visit counts can be inflated by someone calling the counter directly; treat them as a rough guide.
- Thumbnails are links you paste; uploads come in a later phase.
- Public pages refresh straight after a change you make in the app, and at least every 5 minutes otherwise.

## Rollback
`git checkout v4-phase1` (tag before pushing), or revert the Phase 2 commit. The new records and table are ignored by older code.
