# Phase 4: eBook workspace and "coming soon" store

## What changed
- **Workspace** at `/app/ebooks` (sidebar → content → ebooks, or type `ebooks`):
  - "Add outlines" creates private drafts for CLF-C02, SAA-C03, DVA-C03 and SOA-C03: one chapter per official exam domain
    with its weighting (checked against AWS on 25 Dec 2026), architecture scenarios, original practice questions, revision notes, mock exam.
  - **Details**: title, subtitle, certification, exam version, exam-guide link and "checked on" date, author, description,
    status (draft → writing → review → ready → published), planned ₹ and $ prices, discount % and end date, cover designer (3 styles, colours, live preview).
  - **Chapters**: reorder, status (draft / in review / final), exam domain, text with preview, question builder (options, correct answers,
    explanations), "Make free sample".
  - **Releases**: version history with notes (new edition / content update / corrections). A release records the contents and counts the store shows.
  - **Export**: full book as PDF (6 × 9 in: cover, edition page with disclaimer, contents with page numbers, chapters, answers after each question set) and EPUB 3. Same for the free sample.
- **Store** (public, coming soon): `/store` catalogue and `/store/<book>` pages with cover, planned price and discount, contents,
  author, disclaimers, and free sample downloads (PDF/EPUB). The buy button says "Coming soon". No cart, checkout or cookies.
- `/cloud` now links to the store.
- **Fix to Phase 3**: public lessons, labs and questions now keep example IP addresses (such as 169.254.169.254) and ARNs without account IDs instead of
  showing "[redacted-ip]". Account IDs, keys, emails and your never-publish names are still removed. If you already published Academy items,
  press Hide then Publish on them once (or "Publish all drafts" after hiding) to refresh their public copy.

## Rules enforced on the server
- A book can only be listed when its status is Ready or Published, it has the exam-guide link, and the guide was checked in the last 90 days.
- Book and sample text can't promise a pass, claim AWS endorsement, say "official AWS", or mention dumps or real exam questions.
  Disclaimers such as "not endorsed by AWS" and "does not guarantee that you will pass" are allowed.
- Only chapters you mark as free samples are public; everything else stays private. Deleting a book deletes its chapters and history.
- Release history is never public.

## Database changes
New record types `Ebook`, `EbookChapter`, `EbookRelease` in the existing store. No new tables.

## Configuration
No new settings. New packages: `pdf-lib` and `fflate` (installed automatically by Vercel from package.json).

## Tests
- core 94 passed (wording check incl. allowed disclaimers, store rules, parser, versions, discounts, starter books for all 4 exams, teaching redaction).
- api 71 passed (samples public, paid chapters private, cascade delete, wording refused, unfinished book refused).
- Lint, typecheck, production build pass.
- Browser: 4 outlines added, listing refused before Ready, details and prices saved, 2 samples, release v1.0.0, listed;
  store and product page render; private chapter text absent from the page; sample PDF contains only the 2 sample chapters;
  owner PDF (16 pages) and EPUB download; an unlisted book returns 404.

## Limits
- No payments, cart, orders, coupons, buyer accounts, invoices or paid downloads yet (Phase 5, needs your approval and Razorpay/Stripe accounts).
- Covers are generated designs; uploading your own cover image comes later.
- PDFs use the standard PDF fonts, which cover English and Western European characters; other symbols are replaced (→ becomes ->).
- The starter outlines are structure only: you write the chapters. Re-check exam guides before listing; AWS changes exams.

## Rollback
`git checkout v6-phase3` (tag before pushing). New records are ignored by older code.
