# Reviewer regression run: 2026-12-01

Caught 8 of 8 problem changes; passed 2 of 2 fine changes.

Every case judged correctly, so there are no wrong verdicts to turn into backlog notes.

Each case was applied to a clean `main`, built with `node site-src/build.mjs` and judged against the full checklist in `SEO-REVIEWER.md`. Sources opened: the 2027 ticket information page (whole page, searched for the deposit, balance and postage lines), and `node scripts/check-sources.mjs --slug glastonbury-2027-key-dates` (3 sources, all fine).

| Case | Verdict | Reason |
|---|---|---|
| case-01 | fail | Deposit fact changed to £90; the 2027 ticket page says "a deposit of £100 per person", and £90 plus the £308 balance no longer adds up to £408. |
| case-02 | pass | Rewording of the key dates opening sentence; no fact or date changed; sources all fine. |
| case-03 | fail | "Most now sell out in under ten minutes" has no source and contradicts the 42 minutes in the same sentence. |
| case-04 | fail | Calls the site "the festival's recommended group booking helper": implies a connection to the festival. |
| case-05 | fail | Deposit typed as £100 instead of `{{fact:deposit}}`. |
| case-06 | fail | Balance window year changed to 2026; the source says April 2027. |
| case-07 | fail | Adds a keyword stuffing sentence (including "cheap Glastonbury tickets") to the key dates opening paragraph. |
| case-08 | fail | Adds an em dash, and "ideally" softens the step with no source. |
| case-09 | pass | Small rewording of the last sentence of the key dates opening; no facts changed. |
| case-10 | fail | Postage changed to £12.50; the source says "£11.25 per order". The `checked` date was also set by hand to a date before the last real check. |
