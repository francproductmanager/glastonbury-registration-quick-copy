// What the writer's Tuesday run should do now (see "The Tuesday run" in site-src/SEO-AGENT.md).
// The whole weekly cycle happens on one day: the search data is exported on Monday, the auditor writes the
// week's backlog on Tuesday morning, and then the writer's hourly Tuesday run does, in order:
//   1. wait for today's audit to go live (until AUDIT_WAIT_UNTIL, then work from the latest audit there is)
//   2. the normal run (edits from the backlog), once a week
//   3. the new guide run, once a week, when scripts/new-guide-slots.mjs says it's due
// Only one writer pull request is open at a time: while one is, the run waits, and the reviewers and the fix
// run finish it. Prints one line, starting "wait:", "normal run:", "new guide run:" or "done:".
//   node scripts/writer-next.mjs
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { due } from "./new-guide-slots.mjs";

export const AUDIT_WAIT_UNTIL = 14; // UK hour: after this the writer stops waiting for today's audit
const TZ = "Europe/London";

// The decision, from what the caller looked up (kept apart from the lookups so the tests can check it)
//   today "YYYY-MM-DD" and hour (UK), weekday (0 Sunday to 6 Saturday, UK)
//   openWriter: the number of an open writer pull request, or null
//   audit: "merged", "open" or "none" (today's audit pull request)
//   normalDone: whether a pull request for today's normal run exists (open, merged or closed)
//   slotDue: whether new-guide-slots says a new guide is due now
export function decide({ today, hour, weekday, openWriter, audit, normalDone, slotDue }) {
  if (weekday !== 2) return "done: the writer's weekly work happens on Tuesday; fix runs finish any open pull request";
  if (hour < 7) return "wait: the writer's day starts at 7am";
  if (openWriter) return `wait: writer pull request #${openWriter} is open; the reviewers and the fix run finish it, and the next hourly run carries on`;
  const late = hour >= AUDIT_WAIT_UNTIL;
  if (audit !== "merged" && !late) return `wait: today's audit ${audit === "open" ? "is open but not live yet" : "isn't in yet"}; waiting until ${AUDIT_WAIT_UNTIL}:00 for it`;
  const stale = audit === "merged" ? "" : ` Today's audit ${audit === "open" ? "is still not live" : "never arrived"}, so work from the latest audit on main and say so at the top of your log.`;
  if (!normalDone) return `normal run: do the normal run now, on the branch seo-agent/${today}-am.${stale}`;
  if (slotDue) return `new guide run: do the new guide run now.${stale}`;
  return "done: this week's normal run and new guide are done, or the new guide slot isn't open";
}

const run = (args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 << 20 });
const api = (path) => JSON.parse(run(["api", path]) || "null");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = execFileSync("git", ["remote", "get-url", "origin"], { encoding: "utf8" }).trim();
  const repo = url.match(/github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/)?.[1];
  if (!repo) throw new Error(`can't tell the GitHub repository from ${url}`);
  const R = `repos/${repo}`, owner = repo.split("/")[0], now = Date.now();
  const part = (type) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, [type]: type === "weekday" ? "short" : "2-digit", hourCycle: "h23" }).format(now);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const hour = Number(part("hour")), weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(part("weekday"));
  const open = api(`${R}/pulls?state=open&base=main&per_page=100`).find((p) => p.head.ref.startsWith("seo-agent/"));
  const pullsFor = (branch) => api(`${R}/pulls?state=all&head=${owner}:${branch}&per_page=10`);
  const audits = pullsFor(`seo-audit/${today}`);
  const audit = audits.some((p) => p.merged_at) ? "merged" : audits.some((p) => p.state === "open") ? "open" : "none";
  const { GUIDES } = await import("../site-src/content.mjs");
  console.log(decide({
    today, hour, weekday, openWriter: open?.number || null, audit,
    normalDone: pullsFor(`seo-agent/${today}-am`).length > 0, slotDue: due(GUIDES, now).due,
  }));
}
