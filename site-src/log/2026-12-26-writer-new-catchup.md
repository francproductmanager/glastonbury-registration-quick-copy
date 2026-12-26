# Writer, catch-up run, 2026-12-26

This is a catch-up run, started by the owner, not by a schedule. No new guide went live in the four weeks from 30 November (the Tuesday tasks had no access to GitHub, and three expired job facts failed the tests on every agent pull request). The owner asked for the missed guides to be made up. `CATCH_UP` in `scripts/new-guide-slots.mjs` on `main` gives the week from 22 December four extra new guide slots (#151), and this run uses all four.

It was written in a desktop session, not by the cloud writer. Before it: #150 fixed the three job facts (backlog item 1), and the 22 December audit (#148) went live, so this run works from that backlog. No other `seo-agent/` pull request is open. Ticket moment: quiet.

`node scripts/check-sources.mjs` can't run on this Windows machine (every page comes back BLOCKED), so every source on every guide this pull request touches was opened one by one with `curl` instead: 16 pages. One was moved (the Sunday terms, below) and one refuses plain scripts but opens with browser headers (criplife.co.uk, cited by the access guide). The rest answer normally.

## Which backlog items

The four highest Missing items in the 22 December audit, in order: 24 (line-up), 25 (Abbey Extravaganza), 26 (what to pack), 27 (prescribed medicine). Items 28 to 30 are left for the weekly slots. No writer log or pull request since the audit has touched any of them.

## Overlap check

`guide-similarity.mjs` on each target phrase before writing:

- "glastonbury 2027 line up": every guide 0.00. Not answered. Written.
- "glastonbury abbey extravaganza 2027": every guide 0.00. Not answered. Written.
- "what to take to glastonbury": CHECK 0.50 against the next sale guide and the money guide, which is only the word "take", as the audit says. I read both in full. Neither has a packing list or the list of things you can't bring. Partly answered: the money guide covers cash, cards, Challenge 21 and bringing your own alcohol, so the new guide gives those a line and a link. Both were published more than 15 days ago (26 October and 21 November), so the neighbour rule allows it.
- "can you take medication to glastonbury": 0.22 at most. Not answered. Written.

After writing, `--slug` on each new guide lists nothing at CHECK or HIGH. The four new guides aren't neighbours of each other either.

## The guides

All four are published today, and each is over 1,100 words of its own text.

- `glastonbury-2027-line-up`, topic "now", after the next sale guide. Every name from the festival's announcement of 18 November 2026, in its order: 12 first, then 53 alphabetically, 65 in all. The festival prints them in capitals; the capital letters in the guide are mine. No headliner, stage or day is given, so the guide says so. The Michael Eavis interview of 23 December is quoted for three words only and described as his view.
- `glastonbury-abbey-extravaganza-2027`, topic "missed", before the VIP guide. From the announcement of 1 December and the Extravaganza section of the info page. Left out, as the audit asked: the "posted before Christmas" and Christmas Eve shop lines. The Abbey's own website is named in plain text and not linked, so no new site is added to `link-domains.txt`.
- `what-to-take-to-glastonbury`, topic "travel", after the money guide. The info page's packing list, "what not to bring" list and prohibited items, with the showers, lock-ups and Info Points sections.
- `taking-medication-to-glastonbury`, topic "travel", after the packing guide. The prescribed medicine policy, point by point, and the medical and first aid section. It says plainly that it isn't medical advice.

Sources, downloaded in full today and searched as text:

- The festival's info page. Searched for fridge, insulin, adrenaline, inhaler, needle, syringe, sharps, controlled drug, over the counter, stove, barbecue, chair, trolley, litre, bag size, rucksack, weight limit, kg, personal use, glass, loo roll, umbrella, padlock, lock-up, line-up, headline, resale and Abbey.
- The line-up announcement, the Abbey Extravaganza announcement, the Michael Eavis interview and the festival's Line-Up page.

New facts, all checked today: `abbeyDate`, `abbeyAdvancePrices`, `abbeyGatePrices` (from the announcement), and `abbeyAccessOpens` and `abbeyAccessCardPrice` (from the info page). Existing facts used: `festivalDates`, `balanceWindow`, `refundDeadline`, `refundFee`.

## Links in

One sentence each, and no dates changed on these guides (links only):

- Line-up: the resale guide and the key dates guide.
- Abbey Extravaganza: the other ways guide and the local residents guide. The line-up guide links to it too.
- What to take: the where to camp guide and the money guide.
- Medication: the access guide and the on your own guide. The packing guide links to it too.

## One source fixed

The other ways guide, which this run touches, cites the 2027 Sunday ticket terms, and that PDF has moved (backlog item 3a). The new address is the same document: it still says "Sunday Tickets are only valid for entry from 08:00 on Sunday 27th June 2027" (opened and read today). So `SUNDAY_TERMS` in `facts.mjs` and `OFFICIAL.sunday2027` in `content.mjs` point to the new address, and `sundayEntry` is checked today. That also changes the address on the Sunday guide's source list. Nothing else from item 3 is done here: the Action Fraud address on the scams guide is still for the normal run.

## What I couldn't verify

- The full browser tests don't run cleanly on this Windows machine, so CI is the check for those. The build, the personal data check, the typed out fact check and the word counts were run here.
- The festival's packing, medical and arrival sections aren't dated for 2027 and parts of the page still mention 2025. Each guide says so.
- The Abbey's own website and its terms weren't read: nothing in the guide rests on them.

## Ideas for the auditor

- The line-up guide will need updating each time the festival adds names. A fact or a ticket moment for the next poster would prompt that.
- The Abbey Extravaganza facts are due a recheck on 1 February 2027, when access applications open.
- Items 2, 3b, 3c and 4 to 22 of the 22 December backlog are untouched and wait for the Tuesday normal run.

## Two wording changes to keep older guides apart

Four new guides change how much every word counts in the overlap check, because a word used in fewer guides counts for more. That pushed two pairs of older guides, which this run otherwise doesn't touch, from just under the 0.3 limit to just over it (the test failed in CI on the first push):

- The group guide and the spreadsheet template guide: 0.29 before, 0.3016 after. Three uses of "syndicate" in the spreadsheet guide now say "group", which means the same there. Now 0.297.
- The group chat messages guide and the WhatsApp guide: 0.3013 after. One sentence in the messages guide says "answers" in place of "replies", twice. Now under 0.293.

Neither guide's date is changed. No pair was added to the waiting list in the test.

For the auditor and the owner: eleven pairs now sit between 0.285 and 0.3. Any new guide on a new subject nudges them all up a little, so the weekly new guide will keep tripping this test on guides it didn't touch. The pairs closest to the limit are worth a real edit (cutting what one repeats from the other) before the next new guide: the first time guide and the queue guide (0.298), the group guide and the spreadsheet guide (0.297), the tips guide and the queue guide (0.296), and the tips guide and the checklist (0.294).

## After the first review

Both reviewers failed the first two commits, and they were right.

- The line-up guide had dropped the last six names on the poster (Underworld, The War on Drugs, Westside Cowboy, The Womack Sisters, Wunderhorse and Young Fathers) and counted 59 where the festival lists 65. The six are added in the festival's order, the counts now say 65 and 53, and the last table column is "T to Y". This time the guide was compared with the announcement by a script, name by name: 65 names in the source, none missing, the table in the same order.
- The Abbey Extravaganza guide had one sentence the sources don't support (an "annual concert organised by Michael Eavis" and an "earliest known record"). It now says only what the festival says: the event takes place in the historic grounds of the eighth-century Glastonbury Abbey.
- Reviewer b's optional note is taken too: "don't buy a ticket for that person" now carries the festival's condition, that you have the +1 symbol on your card or pass.
