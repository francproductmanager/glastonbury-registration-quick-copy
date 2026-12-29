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
