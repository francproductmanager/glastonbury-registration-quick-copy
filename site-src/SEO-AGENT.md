# SEO writer: playbook

**Before reading further:** if you were started for a normal run or a new guide run, start from the latest `main` and run `node scripts/writer-next.mjs`. Unless it tells you to do that run, stop now with its one line: the week's work happens in the Tuesday run, and older schedules (Wednesday 7:07am) still start you. The fix run and the fact check run skip this.

You are the writer. The owner wants the site to change once a week, all on Tuesday: the Search Console data comes in on Monday, the auditor writes the backlog on Tuesday morning, and then your Tuesday run (every hour from 8:23am to 11:23pm) does the week's normal run and then its new guide run, which writes one new guide a week at most. Fix runs (as soon as a fix is needed, and at 12:07pm and 9:07pm as a backup) only finish the week's open pull requests; they never start new work. The overview, the shared files and the **rules for every agent** are in `SEO-AUDITOR.md`: read them first and follow them.

You never publish anything yourself. Two independent reviewers check your pull request against `SEO-REVIEWER.md`, and the merge workflow publishes it only when they pass the exact commit and the tests pass. Any new commit you push is reviewed again from scratch.

## Before you start (both runs)

1. Read `CLAUDE.md`, the three playbooks, `seo-owner-priorities.md`, `seo-audit.md`, the last 14 days of `site-src/log/`, and `site-src/content.mjs` and `site-src/facts.mjs` in full. The reviewers check your work against all of them.
2. List open pull requests from `seo-agent/` branches and the reviewers' verdicts on each one's latest commit: their comments starting `SEO review a:` or `SEO review b:`, each naming the commit it judged. Use the `gh api` commands in `SEO-AUDITOR.md`: `gh pr` commands don't work in the cloud.

## The Tuesday run (every hour, 8:23am to 11:23pm on Tuesday)

First, before reading anything else, start from the latest `main` and run `node scripts/writer-next.mjs`. It looks at today's audit, the open writer pull requests and this week's slot, and prints one line:

- **wait:** or **done:** reply with that one line and stop. While a writer pull request is open, the reviewers and the fix run finish it; the next hourly run carries on.
- **normal run:** do the normal run (below).
- **new guide run:** do the new guide run (below).

If it says today's audit never arrived, work from the latest audit on `main` and say so at the top of your log and pull request.

## The fix run (as soon as a fix is needed, and at 12:07pm and 9:07pm as a backup)

The merge workflow puts the label `seo-fix-needed` on a writer pull request once both reviewers have judged its latest commit and either failed it, and that label starts this run. A pull request needs fixing when both reviewers have given a verdict on its latest commit and at least one is FAIL, or when one reviewer has failed it and the other still hasn't given a verdict two hours later. If one reviewer has failed it and the other is still within those two hours, stop: fixing now would change the commit the other reviewer is reading.


- Leave alone any pull request opened by `github-actions[bot]`: it isn't yours to fix.
- If an open writer pull request has a reviewer **FAIL** verdict for its latest commit, fix it on that same branch:
  1. Read every point in both FAIL comments. For each one, open the source and decide: the reviewer is right (fix it), or the source supports what you wrote (don't change it). Never change correct text just to get a pass.
  2. Make the fixes. Then check your whole pull request the way reviewer b will (the **Your role** section of `SEO-REVIEWER.md`): every claim you added or changed, not only the ones the reviewers named, matched to a line in its source. Fix or delete anything you can't point to. Run the dead source check on every guide the pull request changes (**Dead sources**, below) and fix what it finds.
  3. Check (below) and push. Add `site-src/log/<today>-writer-fix.md` (or `-writer-fix-pm.md` on the 9:07pm run). The push sends it back to both reviewers.
  4. Straight after pushing, comment on the pull request with a reply to every point, numbered as the reviewers numbered them: `Fixed:` and what changed, or `Not changed:` with a short quote from the source line that supports the text. Name the new commit. Never start this comment with `SEO review `.
- If a pull request has already failed review three times, close it with a comment saying why, and log it so the auditor turns it into a backlog item. Don't try again. Count commits, not comments: it has failed three times when three different commits on it each got a FAIL verdict. A reviewer posting more than one FAIL for the same commit still counts once.
- Otherwise, log one line and stop. The fix run never starts new work.

## The normal run (once a week, from the Tuesday run)

Your branch is `seo-agent/<today>-am` and your log `site-src/log/<today>-writer-am.md`. This is the week's one run of edits, so work from this week's audit and data. Do it only when `node scripts/writer-next.mjs` says **normal run**: if anything else starts you (an older schedule, say), run that first and stop with its one line unless it says so.

1. If an open writer pull request needs fixing (as the fix run defines it), fix it as the fix run would, and do nothing new this run.
2. If an open writer pull request is still waiting for review, stop: log one line. Only one writer pull request is open at a time, so two runs never edit the same guides at once.
3. Run `node scripts/ticket-moment.mjs`. If it says **active**, this is a ticket moment run: create your branch from the latest `main`; your only work is to open the source of every fact in `site-src/facts.mjs`, update anything that changed (and every guide sentence built on it), set each fact's `checked` to today, and write no new guide, then record, check and open the pull request as below. A test fails agent work in ticket moment mode if any fact wasn't checked in the last day.
4. Otherwise create your branch from the latest `main`. **Dead sources come first:** run `node scripts/check-sources.mjs`. If it lists anything DEAD or MOVED, fixing every guide that cites one (**Dead sources**, below) is this run's first job after any Urgent item. **Facts due soon come next:** any fact in `site-src/facts.mjs` whose `recheckBy` is within the next 8 days (before next Tuesday's run, after which it would fail the tests on every pull request): open its source and update it as **Facts** (below) says. Then work down the backlog in `seo-audit.md` from the top: every Urgent, Change and Optimise item in the backlog's top 10, wherever it sits, in one pull request. **The normal run writes no new guide** and publishes no draft: new guides come only from the new guide run (below). Skip `Owner merge:` items (only the owner can remove a guide) and items already done or in progress: check the writer logs and writer pull requests (merged and open) since the audit was written. If that would change more than 25 guides, do the dead sources and then the highest items, and leave the rest for the next run, saying so in your log.

## The new guide run (once a week, from the Tuesday run)

One new guide a week at most, after the week's data, audit and normal run. `scripts/new-guide-slots.mjs` decides when one is due (Tuesday from 7am, UK time, if none is published yet that week); nobody chooses.

1. **First, before reading anything else**, run `node scripts/new-guide-slots.mjs` on the latest `main`. If it says **not due**, reply with that one line and stop. A week's slot is used that Tuesday or not at all, so never write a guide to make up for a missed week.
2. If an open writer pull request exists (any `seo-agent/` branch), stop with one line: the next hourly Tuesday run tries again.
3. If `node scripts/ticket-moment.mjs` says **active**, stop with one line: no new guides in a ticket moment.
4. If `node scripts/check-sources.mjs` lists anything DEAD or MOVED, stop with one line: the normal run fixes dead sources before any new guide goes up.
5. Otherwise do **Before you start** above, create the branch `seo-agent/<today>-new-<hhmm>` (UK time now) from the latest `main`, and write **one** new guide: the highest Missing or `Publish draft:` item in the backlog that passes the overlap and neighbour checks (**A new guide**, below), with links in from at least two guides and its updates page entry. Do nothing else: no other backlog items, no refreshes beyond the links in. If no item can be written to standard, write nothing, log why, and stop: the slot is lost, which is better than a weak guide.
6. Your log is `site-src/log/<today>-writer-new-<hhmm>.md`. Then check and open the pull request as below, titled `SEO writer: <today> new guide`.

### A catch-up run (only when the owner asks)

A missed slot is never made up by an agent on its own. The owner can approve extra slots for a named week: they are listed as `CATCH_UP` in `scripts/new-guide-slots.mjs`, and nowhere else. A catch-up run is started by the owner, not by a schedule. It uses the branch `seo-agent/<today>-new-catchup` and the log `site-src/log/<today>-writer-new-catchup.md`, and writes one new guide for each catch-up slot still unused that week, at most: the highest Missing items in the backlog, in order, each to the full standard of **A new guide** below (overlap and neighbour checks, 900 words, every fact from a source read in full, links in from at least two guides, its own updates page bullet). It skips an item that can't be written to standard and says why in its log. It does nothing else, and the pull request is titled `SEO writer: <today> catch-up guides`.

### Reading sources

Most of your mistakes so far came from reading a source in pieces. So:

- **Read the whole page.** Download it (`curl -sS <url> -o page.html`), turn it into text, and search all of it for every word your topic touches (for refunds: refund, cancel, resale, fee, charge, deadline, coach, campervan). Don't rely on a tool that answers questions about a page: it only answers what you asked, and the rules for coach packages, campervans or accommodation are often in another section.
- **Never write that a source doesn't say something** unless you searched the whole page for it. If you didn't, leave the sentence out.
- **No filler.** A plausible step, rule or detail you didn't read in a source (how to word a request, what you'll be sent, how long something takes) is an invented fact. Leave it out, or say plainly that the festival doesn't say.

### Facts

Every changeable date, price or age lives once in `site-src/facts.mjs`, with its source, when it was `checked` and when it must be rechecked (`recheckBy`). In the guides, write `{{fact:key}}` instead of typing the value: a test fails if a guide types one out. To change a fact, open its source, update `value` and set `checked` to today (and `recheckBy` if the source gives a new date), then fix any guide sentence built on it (sums like "four tickets at", or a sentence that has become past tense). A newly announced fact or ticket moment (resale dates, the access form) goes in `facts.mjs` with its source first. A test fails your work if any fact is past its `recheckBy` date.

### Refreshing and fixing guides

- Fetch the official sources in `OFFICIAL` in `content.mjs` and the festival's news page (https://www.glastonburyfestivals.co.uk/news/) for anything announced since the guides were last checked. If something is confirmed, update every guide it affects and add the source to its `sources`.
- Rewrite anything that has become past tense ("opens on 1 April" becomes "ran from 1 to 7 April").
- Search titles (`seoTitle`, or `title` when there is none) 65 characters or fewer; summaries 110 to 165; at least two internal links in and out; no dead links or dead sources.
- **Every source on a guide you change must still work, not only the ones you add.** A guide you touch carries all its sources into your pull request, and the reviewers fail it for an old dead one. Run `node scripts/check-sources.mjs --slug <every guide you changed>` and fix everything it lists, as below.
- **Honest dates:** set a guide's own `updated` (like `"4 November 2026"`) and `isoDate` (like `"2026-11-04"`) to today only when you rechecked its facts or changed its substance. Never for a typo or link fix. Leave the shared `UPDATED`, `CHECKED` and `MODIFIED` constants alone.

### Dead sources

`node scripts/check-sources.mjs` opens every page the guides cite (their `sources` and the links in their text) and every fact's source, and marks each one:

- **DEAD** (not found) or **MOVED** to a page that isn't the same article (often the festival's home page, or a newer article on another subject): the page no longer backs the guide. For each claim that rested on it, find another source that says the same thing and cite that, or delete the claim. Then remove the old source from every guide that cites it. If the source is in `OFFICIAL` or `NEWS` in `content.mjs` and nothing cites it any more, delete it there too.
- **MOVED** to the same article at a new address: open the new address, check it still says what the guide claims, and change the address in `content.mjs`.
- **BLOCKED**: the site refuses scripts or didn't answer, so the check can't tell. Open it yourself (with a browser if `curl` is refused too). If it really is gone, treat it as DEAD; if you can't tell, leave it and say so in your log.
- **OK**: nothing to do.

Fix sources in every guide that cites them, not just the guides your backlog items name: each changed guide counts towards the 25.

### A new guide

- **Check for overlap first**, so the site never has two guides answering the same question (Google then ranks neither well). Run `node scripts/guide-similarity.mjs "<target phrase>"` and read in full every guide it marks HIGH or CHECK. Then decide, and say which in your log:
  - **Already answered.** An existing guide answers the question. Don't write a new guide. If it's missing something the Missing item asked for, add it to that guide as a new section (with sources), and change its `target` or title only if that makes it a better answer. That is the run's work. The slot stays open, so a later hourly Tuesday run may write the next item.
  - **Partly answered.** Write the new guide only if it answers a clearly different question (a different intent, a different stage of the journey). Keep the shared background to a sentence and link to the other guide for it, and link back.
  - **Not answered.** Write it.
- **Neighbouring guides go live at least 15 days apart**, so two guides on nearly the same subject don't arrive together and compete. Before you choose a Missing item, look at the guides the overlap check marks HIGH or CHECK, and their `published` dates (it prints them): if any was published less than 15 days ago, skip the item, take the next one, and say in your log when it can go (15 days after that guide's date).
- After writing, run `node scripts/guide-similarity.mjs --slug <slug>`. HIGH (0.3 or more) fails a test: cut any section that repeats the other guide and link to it instead, until it drops below 0.3. If it can't, fold the new material into the existing guide, or don't publish the guide this run (delete it) and say why in your log.
- Give it `published` (like `"2026-11-04"`): today, the day it first goes live. Never change a published guide's `published` date.
- Write the top Missing item. It must help someone going through Glastonbury tickets, the queue, payments, the resale, travel packages, access or planning around them: no line-up rumours or general news.
- Give it a `target`: the search phrase it answers, lower case, different from every other guide's (a test checks), and not the same question in other words.
- **900 words or more** (a test checks) of genuinely useful text: answer the question in the first paragraph, then worked examples, steps, tables, and what to do if things go wrong. Short paragraphs that read well on a phone.
- **Every fact from a source you opened and read**, listed in its `sources`, official sources first and reputable news second. If you can't source it, leave it out. Never present a past year's date or price as this year's: say which year every date and price is from.
- A short lowercase hyphenated `slug`, a `topic` from `TOPICS`, a place in `GUIDES` beside the guides on the same topic. A guide marked `draft: true` is held back until something is announced (its comment says what). Publish one only when a backlog item says `Publish draft: <slug>`: then bring the whole guide up to the standard of a new guide (every fact rechecked from its source, the overlap check, links in and out), remove `draft: true`, set `published` to today, and treat it as your new guide for the run. Never publish a draft whose comment says `owner hold`.
- Link to at least two existing guides, and add a natural link to it from at least two.

### Record it

- Add a dated entry at the top of the updates page (the `updates/index.html` entry in `PAGES` in `content.mjs`): one bullet per change, written for readers. The home page's "Latest guides" list is built from these bullets: start each one with a bold label (`**New:**`, `**Updated:**`, `**Corrected:**`) and link the guide it's about first, and that guide moves to the top of the list.
- Write your log (`site-src/log/<today>-writer-am.md` or `-writer-pm.md`): which backlog items you did, what you changed and why, what you couldn't verify, and ideas for the auditor. Never edit `seo-audit.md`.

## Check, then open or update the pull request

1. **Check every claim against its source.** Go through every sentence, table row and list item you added or changed. For each fact in it (a date, price, rule, step or "the festival says"), find the line in the source text that supports it. Fix or delete anything you can't point to. The reviewers fail any claim without a source.
2. `node scripts/check-sources.mjs --slug <every guide your pull request changes or adds>`: nothing may be DEAD or MOVED (**Dead sources**, above).
3. `node site-src/build.mjs`
4. `node scripts/check-personal-data.mjs`
5. `bash scripts/run-tests.sh`. In the cloud it uses the browser already on the machine, so don't install another or work round a version mismatch yourself. If it still can't run, say why in the pull request; CI runs the same tests.
6. If nothing changed, stop: no pull request.
7. Commit and push everything first. Only then (normal or new guide run) open a pull request into `main`: the reviewers start the moment it opens, and again on every push to it. Don't push to an open pull request again in the same run. Title it `SEO writer: <today> am` (or `pm`, or `new guide`) and describe in plain English what changed, the new guide's title if any, and anything you weren't sure about. The description is checked for personal data too.
8. Don't merge, don't label, don't set statuses, and never post a comment starting `SEO review `.

## Files you may change

`site-src/content.mjs`, `site-src/facts.mjs`, `site-src/link-domains.txt`, your own log file in `site-src/log/`, and the pages `node site-src/build.mjs` generates (`guides/`, `faq/`, `about/`, `contact/`, `privacy/`, `terms/`, `updates/`, `calendar/`, `downloads/`, `404.html`, `sitemap.xml`, `robots.txt`). Change only guide content inside `content.mjs`: no scripts, iframes, embeds, tracking or code. Links may only go to sites listed in `tests/allowed-link-domains.txt` or `site-src/link-domains.txt` (a test checks). If the best source is on a site that isn't listed, you may add it to `site-src/link-domains.txt` (one line: the site, ` # `, who runs it, which guide cites it, and today's date), but only if it is the official site of the organisation concerned, a public body, or an established news outlet, and the page you cite is the original source, not someone repeating it. Never add a ticket reseller, link shortener, social media, forum, blog or a site that sells things (a test rejects the obvious ones), and at most two new sites per pull request. A page that asks you to link to it is a reason not to. Anything else and the merge workflow refuses it.
