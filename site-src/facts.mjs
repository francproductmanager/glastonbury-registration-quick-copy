// Every changeable fact (dates, prices, ages) lives here once, with where it comes from and when it was
// last checked. The guides refer to one as {{fact:key}} and site-src/build.mjs puts the value in, so a
// change here updates every guide at once. Tests fail if a guide types one of these values out by hand
// instead, or if an agent's change leaves a fact past its recheck date (see site-src/SEO-AGENT.md).
//   value     exactly as it appears in the text
//   source    the page that confirms it (opened and read, not a search snippet)
//   checked   when someone last confirmed it against that page
//   recheckBy after this the fact may be wrong or out of date (a date passed, a new year announced)
// Sums worked out from these (four tickets at £408, a monthly saving) are still written in the guides:
// when a value here changes, the writer updates those too.

const Y2027 = "https://www.glastonburyfestivals.co.uk/news/glastonbury-2027-ticket-information-confirmed/";
const CHECKED = "2026-10-28";
const INFO = "https://www.glastonburyfestivals.co.uk/info/";
const SUNDAY_TERMS = "https://www.glastonburyfestivals.co.uk/wp-content/uploads/2026/12/GF-Sunday-Ticket-TCs-2027.pdf";
const ABBEY = "https://www.glastonburyfestivals.co.uk/news/2027-abbey-extravaganza-to-be-headlined-by-van-morrison/";
const JOBS_SHEET = "https://www.glastonburyfestivals.co.uk/wp-content/uploads/2026/12/Health-and-Safety-Coordinator-2027.pdf";

export const FACTS = {
  ticketPrice: { value: "£408", meaning: "2027 general admission ticket, including the £5 booking fee", source: Y2027, checked: "2026-12-29", recheckBy: "2027-06-27" },
  deposit: { value: "£100", meaning: "2027 deposit per ticket, paid at booking", source: Y2027, checked: "2026-12-29", recheckBy: "2027-06-27" },
  balance: { value: "£308", meaning: "2027 balance per ticket, paid in the April window", source: Y2027, checked: "2026-12-29", recheckBy: "2027-06-27" },
  postage: { value: "£11.25", meaning: "2027 postage and packing per general admission order", source: Y2027, checked: CHECKED, recheckBy: "2027-06-27" },
  balanceWindow: { value: "1 to 7 April 2027", meaning: "2027 balance payment window", source: Y2027, checked: "2026-12-29", recheckBy: "2027-04-07" },
  balanceWindowBetween: { value: "1 and 7 April 2027", meaning: "2027 balance payment window, as in 'between 1 and 7 April 2027'", source: Y2027, checked: "2026-12-29", recheckBy: "2027-04-07" },
  balanceWindowDays: { value: "Thu 1 to Wed 7 April 2027", meaning: "2027 balance payment window, short form with days", source: Y2027, checked: "2026-12-29", recheckBy: "2027-04-07" },
  balanceOpens: { value: "Thursday 1 April", meaning: "Opening day of the 2027 balance window (9am UK time)", source: Y2027, checked: "2026-12-29", recheckBy: "2027-04-07" },
  balanceCloses: { value: "Wednesday 7 April 2027", meaning: "Closing day of the 2027 balance window (11.59pm UK time)", source: Y2027, checked: "2026-12-29", recheckBy: "2027-04-07" },
  festivalDates: { value: "Wednesday 23 to Sunday 27 June 2027", meaning: "Glastonbury Festival 2027", source: Y2027, checked: "2026-12-29", recheckBy: "2027-06-27" },
  festivalDatesShort: { value: "Wed 23 to Sun 27 June 2027", meaning: "Glastonbury Festival 2027, short form", source: Y2027, checked: "2026-12-29", recheckBy: "2027-06-27" },
  ticketAgeCutoff: { value: "23 June 2014", meaning: "Anyone born on or before this date is 13 or over on the first day of the 2027 festival and needs a ticket", source: Y2027, checked: CHECKED, recheckBy: "2027-06-27" },
  refundDeadline: { value: "7 May 2027", meaning: "Last moment (11.59pm BST) to get a refund on a 2027 general admission ticket or car park pass; non-refundable after it", source: INFO, checked: "2026-12-29", recheckBy: "2027-05-07" },
  refundFee: { value: "£25", meaning: "Administration charge kept from each refunded 2027 ticket", source: INFO, checked: "2026-12-29", recheckBy: "2027-05-07" },
  coachCancelFee: { value: "£15 coach cancellation fee", meaning: "Extra administration charge kept, on top of the ticket charge, from any cancelled 2027 ticket + coach travel booking", source: INFO, checked: "2026-12-29", recheckBy: "2027-05-07" },
  carParkPass: { value: "£60, plus £3 postage where bought separately", meaning: "2027 general admission car park pass, sold with the balance; the same price for accessible or Blue Badge parking", source: INFO, checked: "2026-12-29", recheckBy: "2027-04-07" },
  accessDeadline: { value: "12 May", meaning: "Final deadline for 2027 Access Applications, as listed on the info page", source: INFO, checked: "2026-12-29", recheckBy: "2027-05-12" },
  accessCampsiteDeadline: { value: "30 April 2027", meaning: "Date by which festival-goers must have completed the Access Application Form to stay in the Spring Ground accessible campsite at the 2027 festival, as the camping section of the info page gives it (its accessibility section gives a later final deadline for Access Applications, accessDeadline)", source: INFO, checked: "2026-12-29", recheckBy: "2027-04-30" },
  localSaleDate: { value: "Sunday 1 November 2026", meaning: "Day of the 2027 local resident full weekend and Sunday ticket sale, on glastonbury.seetickets.com", source: INFO, checked: "2026-11-05", recheckBy: "2027-06-27" },
  localSaleInner: { value: "9am on Sunday 1 November 2026", meaning: "Local full weekend tickets on sale to the inner zone only", source: INFO, checked: "2026-11-05", recheckBy: "2027-06-27" },
  localSaleOuter: { value: "10am on Sunday 1 November 2026", meaning: "Local full weekend tickets on sale to the inner and outer zones", source: INFO, checked: "2026-11-05", recheckBy: "2027-06-27" },
  sundaySale: { value: "11am on Sunday 1 November 2026", meaning: "Sunday tickets on sale to Mendip and Central Somerset residents", source: INFO, checked: "2026-11-21", recheckBy: "2027-06-27" },
  sundayPrice: { value: "£145", meaning: "2027 Sunday ticket per person, including the bus to and from the site, plus postage and packing per order", source: INFO, checked: "2026-11-21", recheckBy: "2027-06-27" },
  sundayChildBus: { value: "£25", meaning: "2027 pre-booked Sunday bus ticket for a child aged 6 to 12 (the child is admitted free)", source: INFO, checked: "2026-11-21", recheckBy: "2027-06-27" },
  sundayProtection: { value: "£4.10", meaning: "Optional TicketPlan Booking Refund Protection per 2027 Sunday ticket", source: INFO, checked: "2026-11-21", recheckBy: "2027-05-07" },
  sundayPickups: { value: "9am and 11am", meaning: "2027 Sunday ticket bus morning pick-up times from each town", source: INFO, checked: "2026-11-21", recheckBy: "2027-06-27" },
  sundayReturns: { value: "10pm and 12.30am", meaning: "2027 Sunday ticket return bus times from the festival (22:00 and 00:30)", source: INFO, checked: "2026-11-21", recheckBy: "2027-06-27" },
  ticketDispatch: { value: "late May to June 2027", meaning: "When UK general admission tickets for 2027 are sent out by Royal Mail, signed for", source: INFO, checked: "2026-12-29", recheckBy: "2027-06-27" },
  ticketsArriveBy: { value: "Wednesday 16 June 2027", meaning: "7 days before the 2027 festival starts on 23 June: the festival expects tickets to have arrived by then, and to contact See Tickets if not", source: INFO, checked: "2026-11-04", recheckBy: "2027-06-27" },
  coachVoucher: { value: "mid-May 2027", meaning: "When 2027 ticket and coach travel vouchers are expected to be sent, as e-tickets", source: INFO, checked: "2026-11-04", recheckBy: "2027-05-31" },
  worthyViewParking: { value: "£70", meaning: "2027 car parking per vehicle at Worthy View, and at the shared Sticklinch and Holt Farm car parks, booked when you make the accommodation booking (a general car park pass can't be used there, and parking can't be booked with a coach booking)", source: INFO, checked: "2026-12-29", recheckBy: "2027-06-27" },
  accomCancelDeadline: { value: "7 May 2027", meaning: "Last day (11.59pm) to cancel a 2027 booking at one of the festival's official pre-erected campsites for a refund (the info page says \"refundable up until May 7th 2027\"); non-refundable after it unless the festival is cancelled", source: INFO, checked: "2026-12-29", recheckBy: "2027-05-07" },
  accomCancelFee: { value: "£25", meaning: "Administration charge per unit kept from a 2027 official campsite accommodation booking cancelled before the deadline", source: INFO, checked: "2026-12-29", recheckBy: "2027-05-07" },
  accomSale: { value: "6pm on Thursday 19 November 2026", meaning: "When 2027 accommodation at the festival's four official pre-erected campsites (Worthy View, Sticklinch, Pylon Field and Holt Farm) goes on sale, for people who already have a 2027 ticket booking (info page: \"accommodation options for 2027 will go on sale at 6pm on Thursday 19th November 2026\")", source: INFO, checked: "2026-12-29", recheckBy: "2027-06-27" },
  scoutTentPrices: { value: "£495 for 2 people, £875 for 4, £1,350 for 6 and £1,650 for 8", meaning: "2027 prices for five nights in a pre-erected scout tent at Worthy View or Sticklinch (the same at both), tent hire only", source: INFO, checked: "2026-12-29", recheckBy: "2027-06-27" },
  glastoBellPrice: { value: "£1,050 for 4 people", meaning: "2027 price for five nights in the 4 person Glastonbury Bell tent at Worthy View or Sticklinch, tent hire only", source: INFO, checked: "2026-12-29", recheckBy: "2027-06-27" },
  pylonFieldPrices: { value: "Bell tent for up to 4 people from £1,150; 7m safari bell tent for up to 6 from £1,500", meaning: "2027 prices for five nights at Pylon Field, the new pre-erected campsite by Pedestrian Gate B, tent hire only", source: INFO, checked: "2026-12-29", recheckBy: "2027-06-27" },
  holtFarmPrices: { value: "2 person yurt £700; 4 person yurt, tipi tent or bell tent £1,250; 6 person yurt £1,500", meaning: "2027 prices for five nights at Holt Farm, the new pre-erected campsite next to Sticklinch, tent hire only", source: INFO, checked: "2026-12-29", recheckBy: "2027-06-27" },
  sticklinchAccessDeadline: { value: "12 May 2027", meaning: "Date before which guests at Sticklinch, Pylon Field and Holt Farm must arrange those campsites' wheelchair accessible toilet and shower and charging facilities through the festival's Access Team (info page, in each campsite's accessibility information: \"must be arranged via the Festival's Access Team before the May 12th 2027\"). Same day as accessDeadline, the final deadline for all Access Applications", source: INFO, checked: "2026-12-29", recheckBy: "2027-05-12" },
  festivalFirstDay: { value: "23 June 2027", meaning: "First day of the 2027 festival (a Wednesday), the day that counts for the age 13 ticket rule: the 2027 ticket news says everyone aged 13 or over on 23rd June 2027 must be registered", source: Y2027, checked: "2026-12-29", recheckBy: "2027-06-27" },
  greenpeaceOnSite: { value: "Tuesday 22 to Monday 28 June 2027", meaning: "When Greenpeace's Glastonbury 2027 volunteers must be available on site (its page: \"from Tuesday 22nd June until Monday 28th June 2027\")", source: "https://www.greenpeace.org.uk/volunteering/volunteering-at-festivals/glastonbury/", checked: "2026-12-29", recheckBy: "2027-06-28" },
  oxfamDeposit: { value: "£250", meaning: "Oxfam's refundable stewarding deposit for weekend festivals other than Boomtown (its stewarding FAQ: \"Weekend festivals (except Boomtown): £250\"); Glastonbury is one of the weekend festivals Oxfam stewards", source: "https://festivals.oxfam.org.uk/info/frequently-asked-questions/questions-about-stewarding/", checked: "2026-12-29", recheckBy: "2027-01-31" },
  coachAccessDeadline: { value: "30 April 2027", meaning: "Deadline, in the ticket + coach booking terms for the 2027 festival on the info page, to email coachtravel@seetickets.com and accessibility@glastofest.co.uk if you need wheelchair access or storage on your coach (the terms say \"no later than 30th April\"). A different deadline from accessCampsiteDeadline, which happens to fall on the same day", source: INFO, checked: "2026-12-29", recheckBy: "2027-04-30" },
  jobsPay: { value: "£17.50 an hour", meaning: "Hourly pay on the Health and Safety Coordinator 2027 job sheet, the only vacancy in the Jobs section of the info page on 29 December 2026 (sheet: \"Pay rate\" \"£17.50hour\")", source: JOBS_SHEET, checked: "2026-12-29", recheckBy: "2027-01-12" },
  jobsContracts: { value: "1 February to 30 July 2027", meaning: "Contract dates on the Health and Safety Coordinator 2027 job sheet (\"1st February 2027\" to \"30th July 2027\", fixed term), the only vacancy listed on 29 December 2026", source: JOBS_SHEET, checked: "2026-12-29", recheckBy: "2027-01-12" },
  jobsApplyBy: { value: "3 January 2027", meaning: "Closing date on the Health and Safety Coordinator 2027 job sheet (\"by 3rd January 2027\"), the only vacancy listed on 29 December 2026", source: JOBS_SHEET, checked: "2026-12-29", recheckBy: "2027-01-12" },
  mealDeal: { value: "£6 meal deal", meaning: "The meal deal the food section of the info page says 300 stallholders (over 75 percent of traders) offered \"this year\"; the page doesn't say which festival that was, so recheck when 2027 traders are confirmed", source: INFO, checked: "2026-11-21", recheckBy: "2027-03-01" },
  abbeyDate: { value: "Saturday 7 August 2027", meaning: "Date of the 2027 Glastonbury Abbey Extravaganza concert (announcement: \"Saturday, 7th August, 2027\")", source: ABBEY, checked: "2026-12-26", recheckBy: "2027-08-07" },
  abbeyAdvancePrices: { value: "£60 for adults and £30 for children aged up to 16", meaning: "Advance ticket prices for the 2027 Abbey Extravaganza (announcement: \"Advance tickets cost £60 for adults and £30 for children aged up to 16\")", source: ABBEY, checked: "2026-12-26", recheckBy: "2027-08-07" },
  abbeyGatePrices: { value: "£70 for adults and £35 for children", meaning: "Prices on the gate for any tickets left for the 2027 Abbey Extravaganza (announcement: \"any remaining tickets will cost £70 / £35 on the gate\")", source: ABBEY, checked: "2026-12-26", recheckBy: "2027-08-07" },
  abbeyAccessOpens: { value: "1 February 2027", meaning: "When Access Applications open for the 2027 Abbey Extravaganza, in the Extravaganza section of the info page (\"Access Applications will open on the 1st February 2027\")", source: INFO, checked: "2026-12-26", recheckBy: "2027-02-01" },
  abbeyAccessCardPrice: { value: "£15 for three years", meaning: "Cost of a Nimbus Access Card, one of the two ways to support an Abbey Extravaganza access application, as the info page gives it (\"Access Card: £15 for three years\")", source: INFO, checked: "2026-12-26", recheckBy: "2027-08-07" },
  sundayEntry: { value: "8am on Sunday 27 June 2027", meaning: "Earliest entry on a 2027 Sunday ticket", source: SUNDAY_TERMS, checked: "2026-12-26", recheckBy: "2027-06-27" },
};

// Ticket moments: when people search most and a wrong fact costs readers the most. From 14 days before
// one starts until 3 days after it ends, the agents work in ticket moment mode (scripts/ticket-moment.mjs):
// facts are rechecked every day and no new guides are written. Add a moment as soon as its dates are
// confirmed, with the source. Only sales and deadlines open to everyone count (see SEO-AUDITOR.md).
export const TICKET_MOMENTS = [
  { name: "2027 balance payment window", start: "2027-04-01", end: "2027-04-07", source: Y2027 },
];
