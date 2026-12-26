// When the SEO writer may publish a new guide (see site-src/SEO-AGENT.md).
// From WEEKLY_FROM on, the owner wants the site to change once a week, at most one new guide a week.
// From WEEKLY_FROM to the day before TUESDAY_FROM, weeks ran Wednesday to Tuesday, with the slot on the Wednesday
// and Thursday. From TUESDAY_FROM, everything happens on one day: weeks run Tuesday to Monday, and the slot is the
// Tuesday from 7am UK time, after that morning's audit and the writer's normal run (scripts/writer-next.mjs).
// Before that, new guides went up 20 times a month at random times drawn from a hash of the month; those
// slots are kept so the history still checks out.
//   node scripts/new-guide-slots.mjs                 "due: ..." if a new guide may be written now, or "not due: ..."
//   node scripts/new-guide-slots.mjs --list [YYYY-MM]  every slot in a month (this month by default)
// A slot can be used on its own day only: one missed (an open pull request, a ticket moment, no backlog item
// ready) is not made up later, so missed slots never turn into a burst of guides.
// The one exception is CATCH_UP, below: extra slots the owner approved for a named week.
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

export const START = "2026-10-30"; // the first day of the monthly schedule
export const PER_MONTH = 20;
export const WEEKLY_FROM = "2026-11-25"; // a Wednesday: one new guide a week from this week on
export const WEEKLY_DAYS = 2; // Wednesday and Thursday, until TUESDAY_FROM
export const TUESDAY_FROM = "2026-12-08"; // a Tuesday: from this week on, the slot is Tuesday only
// One-off catch-up, approved by the owner on 26 December 2026. No new guide went live in the four weeks from
// 30 November: the Tuesday tasks had no access to GitHub, and three expired facts blocked every pull request.
// So the week from 22 December may carry four extra new guides, on any day of that week. Add a week here only
// when the owner asks for it.
export const CATCH_UP = { "2026-12-22": 4 }; // the day a week starts: extra new guides that week
// How many new guides may go live in the week that starts on a given day
export const weekLimit = (start) => 1 + (CATCH_UP[start] || 0);
const daysOf = (start) => (start >= TUESDAY_FROM ? 1 : WEEKLY_DAYS);
const FIRST_HOUR = 7, LAST_HOUR = 23; // UK time: slots from 7.00am to 10.59pm
const SEED = "glastobolt new guide slots";
const TZ = "Europe/London";
const DAY = 24 * 60 * 60 * 1000;

const ukDate = (t) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
const ukTime = (t) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(t);
// The instant when it is <date> <hour>:<minute> in the UK
function ukInstant(date, hour, minute) {
  const guess = Date.parse(`${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00Z`);
  const shown = Date.parse(`${ukDate(guess)}T${ukTime(guess)}:00Z`);
  return guess - (shown - guess);
}
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
// The day that starts a date's week (dates as "YYYY-MM-DD"): a Tuesday from TUESDAY_FROM, a Wednesday before
export const weekStartOf = (date) => addDays(date, -((new Date(`${date}T12:00:00Z`).getUTCDay() + (date >= TUESDAY_FROM ? 5 : 4)) % 7));
const daysIn = (month) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();

// The month's slots, earliest first, as { at: instant in ms, date: "YYYY-MM-DD" (UK), time: "HH:MM" (UK) }
export function slots(month) {
  const starts = Array.from({ length: daysIn(month) }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)
    .filter((d) => d >= WEEKLY_FROM && weekStartOf(d) === d).map((date) => ({ at: ukInstant(date, FIRST_HOUR, 0), date, time: "07:00" }));
  return [...randomSlots(month).filter((s) => s.date < WEEKLY_FROM), ...starts];
}

function randomSlots(month) {
  const total = daysIn(month), first = month === START.slice(0, 7) ? +START.slice(8, 10) : 1;
  if (`${month}-${String(total).padStart(2, "0")}` < START) return [];
  const count = Math.round(PER_MONTH * (total - first + 1) / total);
  let n = 0; // a stream of random numbers from the month's hash
  const random = () => createHash("sha256").update(`${SEED}:${month}:${n++}`).digest().readUInt32BE(0) / 2 ** 32;
  return Array.from({ length: count }, () => {
    const day = first + Math.floor(random() * (total - first + 1));
    const minute = Math.floor(random() * (LAST_HOUR - FIRST_HOUR) * 60);
    const date = `${month}-${String(day).padStart(2, "0")}`, at = ukInstant(date, FIRST_HOUR + Math.floor(minute / 60), minute % 60);
    return { at, date, time: ukTime(at) };
  }).sort((a, b) => a.at - b.at);
}

// How many new guides may have a given published date (UK): the slots on that day, or from WEEKLY_FROM
// one on the first day or two of each week (the weekly limit is checked separately, per week), plus any
// catch-up slots for that week, which can be used on any of its days
export const slotsOn = (date) => date >= WEEKLY_FROM
  ? (addDays(weekStartOf(date), daysOf(weekStartOf(date))) > date ? 1 : 0) + (CATCH_UP[weekStartOf(date)] || 0)
  : slots(date.slice(0, 7)).filter((s) => s.date === date).length;

// Whether a new guide may be written now. Weekly: it's the week's slot day from 7am (UK), and no new guide
// has been published since the week started. Before WEEKLY_FROM: a slot today has passed, and fewer guides
// were published today.
export function due(guides, now = Date.now()) {
  const today = ukDate(now);
  if (today >= WEEKLY_FROM) {
    const start = weekStartOf(today), opens = ukInstant(start, FIRST_HOUR, 0), closes = addDays(start, daysOf(start));
    const used = guides.filter((g) => !g.draft && g.published >= start && g.published <= today).length;
    const open = now >= opens && today < closes;
    const nextStart = now < opens ? start : weekStartOf(addDays(start, 7));
    const next = { at: ukInstant(nextStart, FIRST_HOUR, 0), date: nextStart, time: "07:00" };
    return { due: open && used === 0, today, passed: open ? 1 : 0, used, next, weekly: true };
  }
  const all = slots(today.slice(0, 7));
  const passed = all.filter((s) => s.date === today && s.at <= now).length;
  const used = guides.filter((g) => !g.draft && g.published === today).length;
  const next = all.find((s) => s.at > now) || slots(ukDate(new Date(now).setUTCDate(28) + 7 * DAY).slice(0, 7))[0];
  return { due: passed > used, today, passed, used, next };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [arg, value] = process.argv.slice(2);
  if (arg === "--list") {
    const month = value || ukDate(Date.now()).slice(0, 7), list = slots(month);
    console.log(`${list.length} slots in ${month}:`);
    for (const s of list) console.log(`  ${s.date} ${s.time}`);
  } else {
    const { GUIDES } = await import("../site-src/content.mjs");
    const d = due(GUIDES), next = d.next ? `${d.next.date} ${d.next.time} UK time` : "none scheduled";
    if (d.weekly) console.log(d.due ? "due: this week's new guide slot is open and no new guide is published yet this week, so write one"
      : `not due: ${d.used ? "this week's new guide is already published" : "this week's slot isn't open now (Tuesday from 7am, UK time)"}. Next slot: ${next}`);
    else console.log(d.due ? `due: ${d.passed} slot(s) today have passed and ${d.used} new guide(s) are published today, so write one`
      : `not due: ${d.passed} slot(s) today have passed, ${d.used} new guide(s) published today. Next slot: ${next}`);
  }
}
