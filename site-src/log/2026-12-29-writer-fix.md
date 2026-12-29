# Writer fix run, 29 December 2026

Pull request #157 (`seo-agent/2026-12-29-am`), commit 7c99f4a. Reviewer a passed it; reviewer b failed it on one point.

## Reviewer b, point 1: campervans guide, bedding

Reviewer b was right. I downloaded the festival's information page again and searched all of it for bedding, airbed, bell tent, yurt and tipi. The "already booked" line says only: "If you have already booked a bell tent at Pylon Field or Holt Farm, it is now possible to add airbeds and bedding to your order". Holt Farm also sells yurts and a tipi tent, so "even if you have already booked" went too far.

Fixed: the sentence now says you can add airbeds or bedding to your booking at Pylon Field and Holt Farm (the page's note under both price lists: "you will have the opportunity to add these to your booking, or you can bring your own from home"), and that if you have already booked a bell tent there, you can add them to it now.

## Whole pull request check

- Searched the same downloaded page for the other changed claims (12 May and 30 April access deadlines, the coach wheelchair date, the Digital Access Pass details, the PA ticket, assistance dogs, the registration closing date and reopening, the registration link, photo size and 48 hours, Holt Farm's Pedestrian Gate A and the Action Fraud number). All are still on the page as written.
- `check-sources.mjs --slug` on all 29 guides whose pages change: 42 pages, 0 dead or moved, 6 blocked (See Tickets registration, lookup and customer service, ITV, WhatsApp's FAQ and WaterAid, the same six as before). None is the only support for a new claim.
- The guide's `updated` date was already today, so it is unchanged.

## For the auditor

Reviewer a's note: the key dates row for 30 April uses the campsite fact for the coach deadline too. Both are 30 April today, but a separate coach fact would stop the two drifting apart.

# Second fix, 29 December 2026 (10:37am)

Commit d7f03cb. Both reviewers failed it on the same point: the first half of the bedding sentence still covered every Holt Farm option.

## Reviewers a and b, point 1: campervans guide, bedding

Both were right. I downloaded the information page again in full and searched it for bedding, airbed, yurt, tipi and the asterisk. The note "If required, you will have the opportunity to add these to your booking, or you can bring your own from home" is a footnote to starred prices. At Pylon Field both tents are starred; at Holt Farm only "4 person Bell Tent" (priced "for 5 nights*") is. The Holt Farm yurts and tipi tent section says "offered unadorned, to keep prices to a minimum ... Please note bedding is not provided."

Fixed: the sentence now says that at Pylon Field, and for the bell tent at Holt Farm, you can add airbeds or bedding to your booking (including one you have already made), or bring your own, and that Holt Farm's yurts and tipi tent come without bedding.

## Whole pull request check

- Searched the guide for every other mention of bedding and Holt Farm: none says bedding can be added to a yurt or tipi tent. The Holt Farm section already says the yurts and tents come unadorned.
- Rechecked on today's information page: the 12 May and 30 April access deadlines, "no later than 30th April" (coach), Pedestrian Gate A, "£70 per vehicle" and the Action Fraud number. All still there.
- This pull request has now failed review on two commits (7c99f4a and d7f03cb). One more FAIL closes it.
