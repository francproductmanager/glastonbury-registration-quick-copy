// Browser tests for Glasto Quick Copy: the tool, the guides and info pages, and the ad slots.
// Serves the tool locally with its production security headers, drives it with
// Playwright (Chromium) and checks every user flow, edge cases and the security
// guarantees in CONTRIBUTING.md.
//   npm test
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync, readdirSync, statSync, existsSync, mkdtempSync, cpSync, writeFileSync } from "node:fs";
import { execFile, execFileSync } from "node:child_process";
import { extname, join, normalize, relative } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const GENERATED = ["guides", "faq", "about", "contact", "privacy", "terms", "updates", "calendar", "downloads", "404.html", "sitemap.xml", "robots.txt"];
const SITE_URL = "https://glastobolt.co.uk";
const SOURCE_REPO = "https://github.com/francproductmanager/glastonbury-registration-quick-copy";
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".txt": "text/plain", ".woff2": "font/woff2", ".xml": "application/xml", ".json": "application/json" };
const toml = readFileSync(join(ROOT, "netlify.toml"), "utf8");
const CSP = toml.match(/Content-Security-Policy = "([^"]+)"/)[1];

// ---------- local servers ----------
function serve(dir, { csp, stamp } = {}) {
  const server = createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    if (path.endsWith("/")) path += "index.html";
    if (!csp && !extname(path)) path += "/index.html";
    const file = join(dir, path);
    try {
      let body = await readFile(file);
      if (stamp && file.endsWith(".html")) body = String(body).replace("__COMMIT_REF__", stamp);
      res.writeHead(200, { "Content-Type": TYPES[extname(file)] || "application/octet-stream", ...(csp ? { "Content-Security-Policy": csp } : {}) });
      res.end(body);
    } catch { res.writeHead(404); res.end("not found"); }
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}
const tool = await serve(ROOT, { csp: CSP });
const B = tool.url;
const STAMP = "0123456789abcdef0123456789abcdef01234567";
const stamped = await serve(ROOT, { csp: CSP, stamp: STAMP });

// ---------- harness ----------
const browser = await chromium.launch();
let failed = 0, passed = 0;
async function test(name, fn) {
  try { await fn(); passed++; console.log(`  \u2713 ${name}`); }
  catch (e) { failed++; console.log(`  \u2717 ${name}\n      ${String(e.message || e).split("\n")[0]}`); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }
const eq = (a, b, msg) => assert(JSON.stringify(a) === JSON.stringify(b), `${msg || "mismatch"}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
const CLIP = ["clipboard-read", "clipboard-write"];

// app.js with its internals exposed as window.__t (test-only)
function hookedSource() {
  return readFileSync(join(ROOT, "app.js"), "utf8").replace(
    '  window.addEventListener("hashchange", render);',
    '  window.__t = { encodeShare, decodeShare, shareNames, parseImport, normPostcode, expiryFor, todayUK };\n  window.addEventListener("hashchange", render);');
}
// Tests never reach the internet: Google's ad loader and anything else external is aborted
const ADS_HOST = /^https:\/\/pagead2\.googlesyndication\.com\//;
async function offline(ctx) { await ctx.route(u => !/^http:\/\/127\.0\.0\.1[:/]/.test(u.href) && !u.href.startsWith("data:"), r => r.abort()); }
async function context({ hook = false, perms = CLIP, init, reducedMotion } = {}) {
  const ctx = await browser.newContext({ permissions: perms, viewport: { width: 390, height: 844 }, reducedMotion });
  await offline(ctx);
  if (hook) await ctx.route("**/app.js*", r => r.fulfill({ contentType: "application/javascript", body: hookedSource() }));
  if (init) await ctx.addInitScript(init);
  return ctx;
}
async function page(ctx) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.errors = []; p.csp = [];
  p.on("pageerror", e => p.errors.push(String(e)));
  p.on("console", m => { if (/Content Security Policy/i.test(m.text())) p.csp.push(m.text().slice(0, 160)); });
  return p;
}
const clip = p => p.evaluate(() => navigator.clipboard.readText());
// Copying is asynchronous: wait for the screen to show the result, as a person would
const waitText = (p, sel, text) => p.waitForFunction(([s, t]) => document.querySelector(s)?.textContent === t, [sel, text], { timeout: 5000 }).catch(async () => { throw new Error(`waited for ${sel} = ${JSON.stringify(text)}, got ${JSON.stringify(await p.textContent(sel).catch(() => null))}`); });
const pages = p => p.evaluate(() => JSON.parse(localStorage.getItem("tdqc:pages:v1") || "{}"));
async function seed(p, people, id = "g1") {
  await p.goto(B);
  // created now, so seasonal clearing never removes a test's group whatever today's date is
  await p.evaluate(([id, people]) => localStorage.setItem("tdqc:pages:v1", JSON.stringify({ [id]: { created: Date.now(), people } })), [id, people]);
}
const GROUP = [
  { name: "Alex Morgan", reg: "1029384756", postcode: "BS1 4DJ" },
  { name: "Sam Patel", reg: "5647382910", postcode: "BS1 4DJ" },
  { name: "Jo Clarke", reg: "0141592653", postcode: "M4 1HN" },
];
function noErrors(...ps) { for (const p of ps) { assert(!p.errors.length, p.errors[0]); assert(!p.csp.length, p.csp[0]); } }

// ---------- files ----------
function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    if ([".git", "node_modules", "test-results"].includes(f)) continue;
    const full = join(dir, f);
    statSync(full).isDirectory() ? walk(full, out) : out.push(full);
  }
  return out;
}
const appSrc = readFileSync(join(ROOT, "app.js"), "utf8");
const toolHtml = ["index.html", "demo.html"].map(f => readFileSync(join(ROOT, f), "utf8"));
const sitePages = GENERATED.flatMap(g => { const f = join(ROOT, g); return !existsSync(f) ? [] : statSync(f).isDirectory() ? walk(f) : [f]; }).filter(f => f.endsWith(".html"));
const adsSrc = readFileSync(join(ROOT, "ads.js"), "utf8");
const counterSrc = readFileSync(join(ROOT, "counter.js"), "utf8");
const latestSrc = readFileSync(join(ROOT, "latest.js"), "utf8");
const guidesSrc = readFileSync(join(ROOT, "guides.js"), "utf8");

console.log("\nStatic checks");
await test("Security policy allows Google ads but keeps every other protection", () => {
  for (const d of ["default-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'", "upgrade-insecure-requests"]) assert(CSP.includes(d), `missing ${d}`);
  for (const d of ["object-src", "base-uri", "form-action", "frame-ancestors"]) assert(!new RegExp(`${d} [^;]*(https:|\\*)`).test(CSP), `${d} loosened`);
  for (const h of toolHtml) assert(!/http-equiv="Content-Security-Policy"/.test(h), "the Netlify header is the only policy; no <meta> copy to drift");
  assert(/Referrer-Policy = "strict-origin-when-cross-origin"/.test(toml), "referrer policy");
});
await test("The tool's code makes no network requests; pages load only Google's ad loader, through ads.js", () => {
  for (const [name, src] of [["app.js", appSrc], ["ads.js", adsSrc], ["counter.js", counterSrc], ["latest.js", latestSrc], ["guides.js", guidesSrc], ["style.css", readFileSync(join(ROOT, "style.css"), "utf8")]]) {
    const urls = (src.match(/https?:\/\/[^\s"'`)]+/g) || []).filter(u => !u.startsWith("http://www.w3.org/") && u !== SOURCE_REPO)
      // ads.js adds Google's ad loader (and checks whether it's already there); nothing else may
      .filter(u => !(name === "ads.js" && ["https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=", "https://pagead2.googlesyndication.com/"].includes(u)));
    assert(!urls.length, `${name} references ${urls.join(", ")}`);
  }
  assert(adsSrc.includes('"https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + CLIENT') && adsSrc.includes('const CLIENT = "ca-pub-2229524942259780"'), "ads.js loads Google's ad loader for this site");
  const LOADER = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2229524942259780";
  for (const h of [...toolHtml, ...sitePages.map(f => readFileSync(f, "utf8"))]) {
    const srcs = [...h.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(m => m[1]);
    for (const u of srcs) assert(u === LOADER || /^\/?(ads|app)\.js(\?v=\d+)?$/.test(u) || u === "/guides.js" || (h === toolHtml[0] && /^(counter|latest)\.js(\?v=\d+)?$/.test(u)), `unexpected script ${u}`);
    assert(!srcs.includes(LOADER), "Google's ad loader is added by ads.js after the page loads, not in the page");
    assert(srcs.some(u => /^\/?ads\.js(\?v=\d+)?$/.test(u)), "ads.js missing");
    assert(!/<link[^>]+href="https?:/.test(h.replace(/<link rel="canonical"[^>]+>/, "")), "external stylesheet or font");
  }
});
await test("No dangerous APIs in app.js or ads.js", () => {
  for (const src of [appSrc, adsSrc]) {
    const code = src.replace(/\/\/.*$/gm, "");
    for (const bad of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function", "fetch(", "XMLHttpRequest", "WebSocket", "sendBeacon", "importScripts", 'setAttribute("style"', "postMessage", "localStorage", "sessionStorage"].filter(b => src === appSrc ? !/Storage$/.test(b) : true)) assert(!code.includes(bad), `found ${bad}`);
  }
});
await test("counter.js makes exactly one request, to this site's visit counter, and carries no data", () => {
  const code = counterSrc.replace(/\/\/.*$/gm, "");
  eq((code.match(/fetch\(/g) || []).length, 1, "one fetch");
  assert(/fetch\("\/api\/visits", \{ method: first \? "POST" : "GET", credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer" \}\)/.test(code), "same-site path, no cookies, no referrer, no body");
  for (const bad of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function", "XMLHttpRequest", "WebSocket", "sendBeacon", "postMessage", "localStorage", "tdqc:pages", "body:"]) assert(!code.includes(bad), `found ${bad}`);
  assert(toolHtml[0].includes('<script src="counter.js') && !toolHtml[1].includes("counter.js"), "on the tool's home page only, not the demo");
});
await test("Visit counter function: counts each POST once, even many at the same moment; GET only reads", async () => {
  const { handle } = await import(new URL("../netlify/functions/visits.mjs", import.meta.url));
  // a stand-in for Netlify Blobs with real conditional writes (etags), plus a delay so writes race
  const data = new Map(); let version = 0;
  const pause = () => new Promise(r => setTimeout(r, Math.random() * 5));
  const store = {
    async get(k) { await pause(); return data.has(k) ? JSON.parse(data.get(k).body) : null; },
    async getWithMetadata(k) { await pause(); const e = data.get(k); return e ? { data: JSON.parse(e.body), etag: e.etag } : null; },
    async setJSON(k, v, o = {}) {
      await pause(); const e = data.get(k);
      if ((o.onlyIfNew && e) || (o.onlyIfMatch && (!e || e.etag !== o.onlyIfMatch))) return { modified: false };
      data.set(k, { body: JSON.stringify(v), etag: String(++version) }); return { modified: true };
    },
  };
  const call = async (method) => (await (await handle(new Request("https://x/api/visits", { method }), store)).json()).count;
  eq(await call("GET"), 0, "starts at zero");
  eq(await call("POST"), 1, "first visit");
  await Promise.all(Array.from({ length: 25 }, () => handle(new Request("https://x/api/visits", { method: "POST" }), store)));
  eq(await call("GET"), 26, "25 simultaneous visits all counted");
  eq(await call("GET"), 26, "reading doesn't count");
  eq((await handle(new Request("https://x/api/visits", { method: "DELETE" }), store)).status, 405, "other methods refused");
  eq([...data.keys()], ["home"], "stores one number, nothing else"); eq(JSON.parse(data.get("home").body), { count: 26 }, "just the count");
});
await test("Sources and tooling are never served", () => {
  for (const p of ["/site-src/*", "/scripts/*", "/tests/*", "/netlify/*"]) assert(new RegExp(`from = "${p.replace(/[*/]/g, "\\$&")}"[\\s\\S]*?status = 404[\\s\\S]*?force = true`).test(toml), `${p} not blocked`);
  assert(!existsSync(join(ROOT, "site")), "the old separate guides site folder is gone");
});
await test("scripts/verify-live.sh passes against an honest deploy and catches a tampered one", async () => {
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT }).toString().trim();
  // Run the script asynchronously: the local servers live in this process and must keep answering
  const run = (url) => new Promise(r => execFile("bash", ["scripts/verify-live.sh"], { cwd: ROOT, env: { ...process.env, SITE: url.replace(/\/$/, ""), TRIES: "1" }, timeout: 60000 }, (err) => r(err ? (err.code || 1) : 0)));
  const honest = await serve(ROOT, { csp: CSP, stamp: head });
  eq(await run(honest.url), 0, "honest deploy should pass");
  honest.server.close();
  const tmp = mkdtempSync(join(tmpdir(), "tamper-"));
  cpSync(ROOT, tmp, { recursive: true, filter: s => !s.includes("node_modules") && !s.includes(".git") });
  writeFileSync(join(tmp, "fonts", "ibm-plex-mono-latin-600-normal.woff2"), "tampered");
  const bad = await serve(tmp, { csp: CSP, stamp: head });
  assert((await run(bad.url)) !== 0, "a tampered font must fail the check");
  bad.server.close();
});
await test("Deploy-time stamp only touches the commit placeholder", () => {
  const cmd = toml.match(/command = "(.*)"/)[1];
  assert(/^sed -i \\"s\/__COMMIT_REF__\//.test(cmd), `unexpected build command: ${cmd}`);
  for (const h of toolHtml) assert(h.split("__COMMIT_REF__").length === 2, "each page needs exactly one placeholder");
});
await test("No middle dots, em dashes or en dashes anywhere we write", () => {
  const bad = [];
  for (const f of walk(ROOT)) {
    const rel = relative(ROOT, f);
    if (/\.(woff2|png|ico|mp4)$/.test(f) || /LICENSE-|package-lock\.json$/.test(rel)) continue;
    const text = readFileSync(f, "utf8");
    const m = text.match(/[\u00b7\u2013\u2014]/);
    if (m) bad.push(`${rel} (${JSON.stringify(m[0])})`);
  }
  assert(!bad.length, bad.join(", "));
});
await test("No real registration numbers or postcodes: only approved made-up values", async () => {
  const { findPersonalData } = await import(join(ROOT, "scripts", "check-personal-data.mjs"));
  const bad = [];
  for (const f of execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean)) {
    if (/package-lock\.json$|LICENSE|\.(woff2|png|ico|mp4)$/.test(f) || !existsSync(join(ROOT, f))) continue;
    for (const x of findPersonalData(readFileSync(join(ROOT, f), "utf8"))) bad.push(`${f}: ${x}`);
  }
  assert(!bad.length, bad.join("; "));
  // the check itself catches what it should, in every format people type
  // (built from pieces so these unapproved examples never appear whole in this file)
  const n = ["4815", "162", "342"], pc = [["N7", "9AB"], ["SW9", "8JX"], ["EH1", "2NG"]];
  for (const t of [n.join(""), n.join(" "), n.join("-"), n.join("") + "00", `Postcode: ${pc[0].join(" ")}`, pc[0].join("").toLowerCase(), pc[1].join(" "), pc[2].join(" ")]) assert(findPersonalData(t).length, `missed ${t}`);
  for (const t of ["1029384756", "BS1 4DJ", "sw1a1aa", "2026-10-06", "#e3f6eb", "ca-pub-2229524942259780", "1234567", 'href="data:image/svg+xml,%3Csvg viewBox=%220 0 100 100%22%3E"']) eq(findPersonalData(t), [], t);
  // a short commit ID beside its full ID (as in Dependabot's notes) isn't a postcode; on its own it is still checked
  const sha = "fc4f4fe398107157069afa954bafa81c0d52a32e";
  eq(findPersonalData(`<a href="https://github.com/o/r/commit/${sha}"><code>${sha.slice(0, 7)}</code></a>`), [], "commit ID");
  assert(findPersonalData(sha.slice(0, 7)).length, "missed a short commit ID shaped like a postcode, on its own");
});
await test("Fonts are self-hosted and present", () => {
  const css = readFileSync(join(ROOT, "style.css"), "utf8");
  const files = [...css.matchAll(/url\("fonts\/([^"]+)"\)/g)].map(m => m[1]);
  assert(files.length === 7, `expected 7 font faces, got ${files.length}`);
  for (const f of files) assert(existsSync(join(ROOT, "fonts", f)), `missing font ${f}`);
});
await test("latest.js makes exactly one request, for this site's list of latest guides, and draws it as text", () => {
  const code = latestSrc.replace(/\/\/.*$/gm, "");
  eq((code.match(/fetch\(/g) || []).length, 1, "one fetch");
  assert(/fetch\("\/updates\/latest\.json", \{ credentials: "omit", referrerPolicy: "no-referrer" \}\)/.test(code), "same-site file, no cookies, no referrer, no body");
  for (const bad of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function", "XMLHttpRequest", "WebSocket", "sendBeacon", "postMessage", "localStorage", "sessionStorage", "tdqc:", "method:", "body:"]) assert(!code.includes(bad), `found ${bad}`);
  assert(toolHtml[0].includes('<script src="latest.js') && !toolHtml[1].includes("latest.js"), "on the tool's home page only, not the demo");
});
await test("The guides build lists the latest guides for the home page from the updates page", async () => {
  const d = JSON.parse(readFileSync(join(ROOT, "updates", "latest.json"), "utf8"));
  const { GUIDES } = await import(new URL("../site-src/content.mjs", import.meta.url));
  assert(d.items.length >= 3 && d.items.length <= 7, "three to seven guides");
  for (const i of d.items) {
    assert(/^\/guides\/[a-z0-9-]+\/$/.test(i.href) && GUIDES.some(g => !g.draft && `/guides/${g.slug}/` === i.href), `published guide: ${i.href}`);
    assert(["New", "Updated"].includes(i.tag) && /^\d{4}-\d\d-\d\d$/.test(i.date), "tag and date");
  }
  eq(new Set(d.items.map(i => i.href)).size, d.items.length, "each guide once");
  eq(d.items.map(i => i.date), [...d.items.map(i => i.date)].sort().reverse(), "newest first");
  eq(d.updated, d.items[0].date, "updated is the newest entry");
  assert(d.dates.length && d.dates.every(x => /^\d{4}-\d\d-\d\d$/.test(x.start) && x.end >= x.start), "countdown dates");
});

// ---------- guides and info pages ----------
console.log("\nGuides and info pages (AdSense)");
await test("Generated pages are up to date with site-src, and the tool's index.html is untouched", () => {
  const tmp = mkdtempSync(join(tmpdir(), "qc-"));
  cpSync(ROOT, tmp, { recursive: true, filter: s => !s.includes("node_modules") && !s.includes(".git") });
  execFileSync(process.execPath, [join(tmp, "site-src", "build.mjs")], { stdio: "ignore" });
  for (const g of GENERATED) {
    const base = join(tmp, g);
    assert(existsSync(base), `build did not produce ${g}`);
    for (const f of statSync(base).isDirectory() ? walk(base) : [base]) {
      const rel = relative(tmp, f);
      assert(existsSync(join(ROOT, rel)), `run "node site-src/build.mjs": ${rel} is missing`);
      assert(readFileSync(f).equals(readFileSync(join(ROOT, rel))), `run "node site-src/build.mjs": ${rel} is out of date`);
    }
  }
  for (const f of ["index.html", "demo.html", "app.js"]) assert(readFileSync(join(tmp, f)).equals(readFileSync(join(ROOT, f))), `build changed ${f}`);
});
await test("Content links: only https:, mailto:, /paths and #anchors; anything else stops the build", async () => {
  const { safeUrl } = await import(new URL("../site-src/safe-url.mjs", import.meta.url));
  for (const u of ["https://example.com/a?b=1", "mailto:hello@example.com", "/guides/", "/#/new", "#sources", "webcal://glastobolt.co.uk/calendar/glastonbury-2027.ics"]) eq(safeUrl(u), u, u);
  for (const u of ["webcal://other.example/calendar/x.ics", "webcal://glastobolt.co.uk.evil.example/calendar/", "javascript:alert(1)", "JavaScript:alert(1)", " javascript:alert(1)", "java\tscript:alert(1)", "data:text/html,x", "vbscript:x", "http://example.com", "//evil.example", "guides/x"]) {
    let threw = false; try { safeUrl(u); } catch { threw = true; }
    assert(threw, `accepted ${JSON.stringify(u)}`);
  }
  // end to end: a javascript: link in the content makes the build fail and writes nothing
  const tmp = mkdtempSync(join(tmpdir(), "qc-"));
  cpSync(join(ROOT, "site-src"), join(tmp, "site-src"), { recursive: true });
  const content = join(tmp, "site-src", "content.mjs");
  writeFileSync(content, readFileSync(content, "utf8").replace("[GitHub](https://github.com/", "[GitHub](javascript:alert(1)//"));
  let failedBuild = false; try { execFileSync(process.execPath, [join(tmp, "site-src", "build.mjs")], { stdio: "ignore" }); } catch { failedBuild = true; }
  assert(failedBuild, "build accepted a javascript: link");
  assert(!existsSync(join(tmp, "about", "index.html")), "a page with the unsafe link was written");
});
await test("security.txt is valid and not about to expire", async () => {
  const t = readFileSync(join(ROOT, ".well-known", "security.txt"), "utf8");
  assert(t.includes(`Contact: ${SOURCE_REPO}/security/advisories/new`), "contact");
  assert(t.includes(`Canonical: ${SITE_URL}/.well-known/security.txt`), "canonical");
  const expires = new Date(t.match(/^Expires: (.+)$/m)[1]);
  assert(expires - Date.now() > 30 * 864e5, `security.txt expires ${expires.toISOString().slice(0, 10)}: move the Expires date on a year`);
  assert(expires - Date.now() < 366 * 864e5, "Expires should be at most a year away");
  const p = await page(await context()); const r = await p.goto(B + ".well-known/security.txt");
  eq(r.status(), 200, "served"); await p.context().close();
});
await test("ads.txt is exactly Google's AdSense line", () => {
  eq(readFileSync(join(ROOT, "ads.txt"), "utf8"), "google.com, pub-2229524942259780, DIRECT, f08c47fec0942fa0\n", "ads.txt");
});
await test("Every page has the AdSense tag, title, description, canonical and footer links", () => {
  assert(sitePages.length >= 15, `only ${sitePages.length} pages`);
  for (const f of sitePages) {
    const h = readFileSync(f, "utf8"), rel = relative(ROOT, f);
    assert(/<script src="\/ads\.js" defer><\/script>/.test(h), `${rel}: ads.js, which loads the AdSense script`);
    assert(h.includes('name="google-adsense-account" content="ca-pub-2229524942259780"'), `${rel}: AdSense meta`);
    assert(/<title>[^<]{10,}<\/title>/.test(h) && /name="description" content="[^"]{40,}"/.test(h), `${rel}: title/description`);
    assert(h.includes(`rel="canonical" href="${SITE_URL}/`), `${rel}: canonical`);
    for (const l of ["/privacy/", "/terms/", "/contact/", "/about/", "/faq/", "/guides/"]) assert(h.includes(`href="${l}"`), `${rel}: footer link ${l}`);
    assert(h.includes("not affiliated with"), `${rel}: disclaimer`);
  }
  for (const h of toolHtml) assert(h.includes('name="google-adsense-account" content="ca-pub-2229524942259780"'), "tool AdSense meta");
});
await test("All internal links resolve (guides, info pages and the tool's links)", () => {
  const hrefs = [...sitePages.flatMap(f => [...readFileSync(f, "utf8").matchAll(/href="(\/[^"#]*)/g)].map(m => [relative(ROOT, f), m[1]])),
    ...[...appSrc.matchAll(/"(\/(?:guides|faq|about|privacy|terms|contact)\/[^"]*)"/g)].map(m => ["app.js", m[1]])];
  assert(hrefs.length > 100, "too few links found");
  for (const [from, href] of hrefs) {
    if (href.startsWith("/fonts/") || href === "/guides.css") continue;
    // Netlify serves /demo.html at /demo too, and rewrites links to .html pages that way, so write them without .html
    const target = join(ROOT, href.endsWith("/") ? href + "index.html" : extname(href) ? href : href + ".html");
    assert(!href.endsWith(".html"), `${from} links to ${href}: Netlify rewrites .html links, so the live page would differ from the repo`);
    assert(existsSync(target), `${from} links to missing ${href}`);
  }
});
await test("Sitemap and robots.txt use the real address and list every page", () => {
  const sm = readFileSync(join(ROOT, "sitemap.xml"), "utf8");
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
  assert(locs.includes(SITE_URL + "/") && locs.length === 1 + sitePages.filter(f => !f.endsWith("404.html")).length, `sitemap has ${locs.length} entries`);
  assert(locs.every(u => u.startsWith(SITE_URL + "/")), "sitemap address");
  assert(readFileSync(join(ROOT, "robots.txt"), "utf8").includes(`Sitemap: ${SITE_URL}/sitemap.xml`), "robots.txt sitemap");
});
await test("Titles fit in search results: 60 characters or fewer, site name never twice", () => {
  for (const [rel, h] of [...sitePages.map(f => [relative(ROOT, f), readFileSync(f, "utf8")]), ["index.html", toolHtml[0]]]) {
    const t = h.match(/<title>([^<]+)<\/title>/)[1].replace(/&amp;/g, "&").replace(/&#39;/g, "'");
    assert(t.length <= 60, `${rel}: title is ${t.length} characters: ${t}`);
    assert(t.split("Glasto Quick Copy").length <= 2, `${rel}: site name twice in ${t}`);
  }
});
await test("Moved and merged guides redirect permanently to pages that exist, and nothing links to the old addresses", () => {
  const rules = [...toml.matchAll(/\[\[redirects\]\]\s+from = "([^"]+)"\s+to = "([^"]+)"\s+status = (\d+)/g)].filter(m => m[3] === "301");
  assert(rules.length >= 4, `only ${rules.length} redirects`);
  const sm = readFileSync(join(ROOT, "sitemap.xml"), "utf8");
  const all = sitePages.map(f => readFileSync(f, "utf8")).join("\n") + appSrc + toolHtml.join("\n");
  for (const [, from, to] of rules) {
    assert(existsSync(join(ROOT, to, "index.html")), `${from} redirects to missing ${to}`);
    assert(!existsSync(join(ROOT, from)), `${from} still exists, so it would be served instead of redirected`);
    assert(!sm.includes(SITE_URL + from), `${from} is still in the sitemap`);
    assert(!all.includes(`href="${from}`) && !all.includes(`"${from}/"`), `something still links to ${from}`);
  }
});
await test("Draft guides stay unpublished: no page, no sitemap entry, no card, no link", async () => {
  const { GUIDES } = await import(new URL("../site-src/content.mjs", import.meta.url));
  const drafts = GUIDES.filter(g => g.draft).map(g => g.slug);
  const all = sitePages.map(f => readFileSync(f, "utf8")).join("\n") + readFileSync(join(ROOT, "sitemap.xml"), "utf8");
  for (const d of drafts) {
    assert(!existsSync(join(ROOT, "guides", d)), `draft ${d} was published`);
    assert(!all.includes(`/guides/${d}/`), `something links to the draft ${d}`);
  }
});
await test("Calendar files are valid iCalendar and the spreadsheet template is a plain CSV", () => {
  const cals = readdirSync(join(ROOT, "calendar"));
  assert(cals.length >= 3, "calendar files");
  const feed = readFileSync(join(ROOT, "calendar", "glastonbury-2027.ics"), "utf8");
  eq(feed.split("BEGIN:VEVENT").length - 1, cals.length - 1, "the subscription feed holds every date");
  assert(feed.includes("X-WR-CALNAME:") && feed.includes("REFRESH-INTERVAL;VALUE=DURATION:P1D"), "the feed asks calendar apps to check it daily");
  const atom = readFileSync(join(ROOT, "updates", "feed.xml"), "utf8");
  assert(atom.startsWith('<?xml version="1.0" encoding="utf-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">') && (atom.match(/<entry>/g) || []).length >= 4, "updates feed");
  assert(!/href=&quot;\//.test(atom), "links in the feed are absolute");
  for (const f of cals) {
    const t = readFileSync(join(ROOT, "calendar", f), "utf8");
    assert(t.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n") && t.endsWith("END:VCALENDAR\r\n"), `${f}: not a calendar`);
    assert(/\r\nDTSTART[;:][^\r]+\r\nDTEND[;:]/.test(t) && /\r\nSUMMARY:/.test(t), `${f}: missing event fields`);
    assert(t.split("\r\n").every(l => l.length <= 75), `${f}: a line is too long`);
  }
  for (const f of readdirSync(join(ROOT, "downloads"))) {
    const rows = readFileSync(join(ROOT, "downloads", f), "utf8").trim().split("\r\n");
    assert(rows.length >= 2 && rows.every(r => r.split(",").length === rows[0].split(",").length), `${f}: uneven rows`);
  }
});
await test("Privacy policy has the disclosures AdSense requires, and is honest about the tool", () => {
  const h = readFileSync(join(ROOT, "privacy", "index.html"), "utf8").replace(/&#39;/g, "'");
  for (const s of ["Third-party vendors, including Google, use cookies to serve ads based on your prior visits", "Google's use of advertising cookies", "adssettings.google.com", "aboutads.info", "policies.google.com/technologies/partner-sites", "consent", "Netlify", "shows Google ads on its home page, guides and information pages", "working screens, where you set up, edit and copy your group, show no ads"])
    assert(h.includes(s), `missing "${s}"`);
  const all = sitePages.map(f => readFileSync(f, "utf8")).join("\n") + appSrc;
  for (const stale of ["never appear on the tool", "blocks it from connecting", "separate web address", "connect-src 'none'"]) assert(!all.includes(stale), `stale promise: "${stale}"`);
});
// A guide page's words, for the length checks: without scripts, and without the contents list and
// reading time the build adds, which repeat or describe the guide rather than add to it
const guideText = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<nav class="toc"[\s\S]*?<\/nav>/g, "").replace(/<span class="readtime">[^<]*<\/span>/g, "").replace(/<[^>]+>/g, " ");
await test("Guide pages: a contents list of the guide's own headings, and a reading time", () => {
  const h = readFileSync(join(ROOT, "guides", "glastonbury-2027-key-dates", "index.html"), "utf8");
  const toc = [...(h.match(/<nav class="toc"[\s\S]*?<\/nav>/) || [""])[0].matchAll(/href="#([^"]+)"/g)].map(m => m[1]);
  const heads = [...h.matchAll(/<h2 id="([^"]+)"/g)].map(m => m[1]).filter(id => id !== "sources");
  assert(toc.length >= 3, "contents list");
  eq(toc, heads, "every heading, in order, each linking to its own id");
  assert(/<span class="readtime">\d+ min read<\/span>/.test(h), "reading time");
  assert(h.indexOf('data-slot="guide-top"') < h.indexOf('class="toc"'), "after the top ad slot and intro");
});
await test("Guides have real depth: 18 or more articles of 700+ words with sources and dates", () => {
  const guides = sitePages.filter(f => /guides\/[^/]+\/index\.html$/.test(relative(ROOT, f).replace(/\\/g, "/")));
  assert(guides.length >= 18, `${guides.length} guides`);
  for (const f of guides) {
    const text = guideText(readFileSync(f, "utf8"));
    const words = text.split(/\s+/).filter(Boolean).length;
    assert(words > 700, `${relative(ROOT, f)} has only ${words} words`);
    assert(/Last checked \d+ \w+ \d{4}/.test(text), `${relative(ROOT, f)}: no date`);
  }
});
// The weekly SEO agents (site-src/SEO-AUDITOR.md) add guides; these keep new ones distinct and substantial
const FIRST_GUIDES = ["glastonbury-2027-key-dates", "glastonbury-ticket-sale-history", "next-glastonbury-ticket-sale", "how-glastonbury-registration-works", "glastonbury-registration-number-lookup", "buying-tickets-for-a-group", "glastonbury-ticket-spreadsheet-template", "group-chat-messages", "glastonbury-ticket-glossary", "first-time-glastonbury-ticket-day", "collect-registration-numbers-from-whatsapp", "how-to-get-glastonbury-tickets", "ticket-day-checklist", "how-the-ticket-queue-works", "paying-for-glastonbury-tickets", "set-up-your-phone-for-ticket-day", "got-a-glastonbury-ticket-what-next", "when-do-glastonbury-tickets-arrive", "deposits-and-balance-payments", "glastonbury-2027-cost", "glastonbury-2027-resale", "other-ways-to-get-to-glastonbury", "glastonbury-volunteering-2027", "glastonbury-ticket-scams", "glastonbury-coach-tickets", "glastonbury-access-requirements", "glastonbury-with-children", "glastonbury-2027-campervans-and-camping", "how-to-use-glasto-quick-copy"];
await test("Every guide targets its own search phrase; guides added since launch have 900+ words", async () => {
  const { GUIDES } = await import(join(ROOT, "site-src", "content.mjs"));
  const seen = new Map();
  for (const g of GUIDES) {
    const t = String(g.target || "").trim().toLowerCase().replace(/\s+/g, " ");
    assert(t, `${g.slug}: no target search phrase`);
    assert(!seen.has(t), `${g.slug} and ${seen.get(t)} both target "${t}"`);
    seen.set(t, g.slug);
    if (FIRST_GUIDES.includes(g.slug) || g.draft) continue;
    const text = guideText(readFileSync(join(ROOT, "guides", g.slug, "index.html"), "utf8"));
    const words = text.split(/\s+/).filter(Boolean).length;
    assert(words >= 900, `${g.slug} is a new guide with only ${words} words`);
  }
});
// Pairs that were already over the limit when it became 0.3 (31 October 2026). They may stay over it until they're
// merged or rewritten to answer clearly different questions; a line can go once its pair is under the limit.
// Only the owner adds to or removes from this list: nothing new is ever added to get round the check.
const OVERLAP_WAITING = [
  ["glastonbury-local-resident-tickets", "glastonbury-sunday-tickets"],          // 0.47
  ["collect-registration-numbers-from-whatsapp", "how-to-use-glasto-quick-copy"], // 0.45
  ["glastonbury-2027-key-dates", "next-glastonbury-ticket-sale"],                // 0.43
  ["how-to-get-glastonbury-tickets", "how-the-ticket-queue-works"],              // 0.38
  ["other-ways-to-get-to-glastonbury", "glastonbury-volunteering-2027"],         // 0.37
  ["first-time-glastonbury-ticket-day", "how-the-ticket-queue-works"],           // 0.35
  ["glastonbury-2027-campervans-and-camping", "glastonbury-car-parking"],        // 0.34
  ["how-glastonbury-registration-works", "glastonbury-registration-number-lookup"], // 0.32
  ["glastonbury-ticket-glossary", "glastonbury-access-requirements"],            // 0.32
];
await test("No two live guides are near copies of each other, apart from the pairs waiting to be merged", async () => {
  const { GUIDES } = await import(join(ROOT, "site-src", "content.mjs"));
  const { allPairs, BANDS } = await import(join(ROOT, "scripts", "guide-similarity.mjs"));
  const waiting = new Set(OVERLAP_WAITING.flatMap(([a, b]) => [`${a} ${b}`, `${b} ${a}`]));
  for (const { a, b, score } of allPairs(GUIDES)) {
    if (score < BANDS.text.high || waiting.has(`${a} ${b}`)) continue;
    assert(false, `${a} and ${b} overlap (similarity ${score.toFixed(2)}, the limit is ${BANDS.text.high}): merge them, or cut what one repeats from the other`);
  }
});
// Neighbouring guides (similarity "check" or above) go live at least 15 days apart, so two near neighbours
// don't arrive together and compete. The rule started on 30 October 2026; pairs from before then stay.
const NEIGHBOUR_GAP_DAYS = 15, NEIGHBOUR_RULE_FROM = "2026-10-30";
await test("Every live guide has a published date; neighbouring guides go live at least 15 days apart", async () => {
  const { GUIDES } = await import(join(ROOT, "site-src", "content.mjs"));
  const { allPairs, BANDS } = await import(join(ROOT, "scripts", "guide-similarity.mjs"));
  const published = new Map();
  for (const g of GUIDES) {
    if (g.draft) continue;
    assert(/^\d{4}-\d{2}-\d{2}$/.test(g.published || "") && !isNaN(Date.parse(g.published)), `${g.slug}: needs published: "YYYY-MM-DD", the day it first went live`);
    published.set(g.slug, g.published);
  }
  for (const { a, b, score } of allPairs(GUIDES)) {
    if (score < BANDS.text.check) continue;
    const [first, second] = [published.get(a), published.get(b)].sort();
    if (second < NEIGHBOUR_RULE_FROM) continue;
    const days = (Date.parse(second) - Date.parse(first)) / (24 * 60 * 60 * 1000);
    assert(days >= NEIGHBOUR_GAP_DAYS, `${a} and ${b} are neighbours (similarity ${score.toFixed(2)}) published ${days} days apart: the later one waits until ${NEIGHBOUR_GAP_DAYS} days after the earlier`);
  }
});
await test("New guides go live only in their slots: no more on a day than it has slots, and one a week at most from the weekly start", async () => {
  const { GUIDES } = await import(join(ROOT, "site-src", "content.mjs"));
  const { START, WEEKLY_FROM, slotsOn, weekStartOf, weekLimit } = await import(join(ROOT, "scripts", "new-guide-slots.mjs"));
  const perWeek = new Map();
  for (const g of GUIDES) if (!g.draft && g.published >= WEEKLY_FROM) perWeek.set(weekStartOf(g.published), [...(perWeek.get(weekStartOf(g.published)) || []), g.slug]);
  for (const [monday, slugs] of perWeek) assert(slugs.length <= weekLimit(monday), `${slugs.join(", ")} all published in the week from ${monday}: the owner wants one new guide a week at most (${weekLimit(monday)} that week, with any catch-up slots)`);
  eq([slotsOn("2026-12-02"), slotsOn("2026-12-03"), slotsOn("2026-12-04"), slotsOn("2026-12-07")], [1, 1, 0, 0], "weekly slots: Wednesday and Thursday only, until the Tuesday cycle");
  eq([slotsOn("2026-12-08"), slotsOn("2026-12-09"), slotsOn("2026-12-14"), slotsOn("2026-12-15")], [1, 0, 0, 1], "weekly slots from 8 December: Tuesday only");
  eq([weekStartOf("2026-12-07"), weekStartOf("2026-12-08"), weekStartOf("2026-12-14")], ["2026-12-02", "2026-12-08", "2026-12-08"], "weeks run Tuesday to Monday from 8 December");
  eq([weekLimit("2026-12-15"), weekLimit("2026-12-22"), weekLimit("2026-12-29")], [1, 5, 1], "the owner's one-off catch-up: four extra new guides in the week from 22 December only");
  eq([slotsOn("2026-12-21"), slotsOn("2026-12-22"), slotsOn("2026-12-26"), slotsOn("2026-12-28"), slotsOn("2026-12-29"), slotsOn("2026-12-30")], [0, 5, 4, 4, 1, 0], "catch-up slots can be used on any day of their week, and end with it");
  const perDay = new Map();
  for (const g of GUIDES) if (!g.draft && g.published >= START) perDay.set(g.published, [...(perDay.get(g.published) || []), g.slug]);
  for (const [date, slugs] of perDay) {
    assert(slugs.length <= slotsOn(date), `${slugs.join(", ")} published on ${date}, which has ${slotsOn(date)} new guide slot(s) (node scripts/new-guide-slots.mjs --list)`);
  }
});
await test("The writer's Tuesday run does the audit, the normal run and the new guide in order, one pull request at a time", async () => {
  const { decide } = await import(join(ROOT, "scripts", "writer-next.mjs"));
  const base = { today: "2026-12-08", hour: 9, weekday: 2, openWriter: null, audit: "merged", normalDone: false, slotDue: true };
  const say = (o) => decide({ ...base, ...o }).split(":")[0];
  eq(say({ weekday: 3 }), "done", "only on Tuesday");
  eq(say({ hour: 6 }), "wait", "not before 7am");
  eq(say({ openWriter: 140 }), "wait", "one writer pull request at a time");
  eq([say({ audit: "none" }), say({ audit: "open" })], ["wait", "wait"], "waits for the morning audit");
  eq(say({ audit: "none", hour: 14 }), "normal run", "stops waiting for the audit at 2pm");
  assert(/latest audit/.test(decide({ ...base, audit: "none", hour: 15 })), "says when it works without today's audit");
  eq(say({}), "normal run", "normal run first");
  eq(say({ normalDone: true }), "new guide run", "then the new guide");
  eq(say({ normalDone: true, slotDue: false }), "done", "then done for the week");
});
await test("Search export adds a guide's jump link rows to its total instead of replacing it", async () => {
  const { combine } = await import(join(ROOT, "scripts", "search-rows.mjs"));
  const guide = `${SITE_URL}/guides/example/`;
  const rows = [
    { page: guide, query: "a", clicks: 30, impressions: 1000, position: 7 },
    { page: `${guide}#zones`, query: "a", clicks: 4, impressions: 400, position: 10.5 },
    { page: `${guide}#costs`, query: "b", clicks: 0, impressions: 15, position: 3 },
    { page: `${SITE_URL}/guides/other/`, query: "a", clicks: 1, impressions: 50, position: 12 },
  ];
  const pages = combine(rows), g = pages.find((r) => r.page === guide);
  eq(pages.length, 2, "one row per guide");
  eq([g.clicks, g.impressions], [34, 1415], "clicks and impressions summed");
  eq(g.position.toFixed(2), ((7 * 1000 + 10.5 * 400 + 3 * 15) / 1415).toFixed(2), "position weighted by impressions");
  eq(g.ctr.toFixed(4), (34 / 1415).toFixed(4), "click rate recalculated");
  eq(combine(rows, ["page", "query"]).filter((r) => r.page === guide).map((r) => [r.query, r.impressions]), [["a", 1400], ["b", 15]], "per search, too");
});
await test("Scorecard asks GitHub for numbered pages until a short page comes back", async () => {
  const { ghAll } = await import(join(ROOT, "scripts", "seo-scorecard.mjs"));
  const asked = [], call = (path) => { asked.push(path); return path.endsWith("page=3") ? [5] : [1, 2]; };
  eq(ghAll("repos/x/pulls?state=all&per_page=2", call), [1, 2, 1, 2, 5], "all pages joined");
  eq(asked, ["repos/x/pulls?state=all&per_page=2&page=1", "repos/x/pulls?state=all&per_page=2&page=2", "repos/x/pulls?state=all&per_page=2&page=3"], "page numbers, not GitHub's next links");
  eq(ghAll("repos/x/issues/1/comments?per_page=100", () => []), [], "an empty list stops at once");
});
await test("Guide content is only content: no code, embeds or links to unapproved sites", async () => {
  const domains = (f) => readFileSync(f, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  // The writer may add sites to its own list, each with a reason, but never the kinds of site that can't be trusted
  const agentLines = domains(join(ROOT, "site-src", "link-domains.txt"));
  for (const line of agentLines) {
    const [site, why] = line.split(/\s+#\s+/);
    assert(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(site) && why && why.length >= 20, `site-src/link-domains.txt: "${line}" needs a site name, then " # " and why it's trusted`);
    assert(!/(^|\.)(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|buff\.ly|rebrand\.ly|cutt\.ly|viagogo\.\w+|stubhub\.\w+|seatwave\.\w+|getmein\.com|gigsberg\.com|ticketswap\.\w+|twickets\.\w+|facebook\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com|reddit\.com|youtube\.com|whatsapp\.com|telegram\.\w+|blogspot\.com|wordpress\.com|medium\.com|substack\.com|tumblr\.com|ebay\.\w+|amazon\.\w+|gumtree\.com)$/.test(site), `site-src/link-domains.txt: ${site} is a kind of site the guides may not link to`);
  }
  const allowed = [...domains(join(ROOT, "tests", "allowed-link-domains.txt")), ...agentLines.map((l) => l.split(/\s+/)[0])];
  // The two files the writer agent may edit, and the only names each may export
  for (const [file, exports] of [["content.mjs", ["CALENDAR", "CALENDAR_FEED", "DOWNLOADS", "GUIDES", "LASTMOD", "PAGES", "SITE", "TOPICS"]], ["facts.mjs", ["FACTS", "TICKET_MOMENTS"]]]) {
    const src = readFileSync(join(ROOT, "site-src", file), "utf8");
    for (const [re, what] of [[/<\s*(script|iframe|object|embed|form|style|link|meta)\b/i, "an HTML tag that runs or embeds something"], [/\bon[a-z]+\s*=/i, "an inline event handler"],
      [/javascript:|vbscript:|data:[a-z]+\//i, "a script or data URL"], [/^\s*import\b|\bimport\s*\(|\brequire\s*\(|\beval\s*\(|new Function|\bfetch\s*\(|\bglobalThis\b|\b(?:process|document|window)\.[a-zA-Z]/m, "code that reaches outside the data"]]) {
      const m = src.match(re);
      assert(!m, `${file} contains ${what}: ${m && m[0]}`);
    }
    eq([...src.matchAll(/^export\s+const\s+(\w+)/gm)].map((m) => m[1]).sort(), exports, `${file} exports`);
    assert(!/^export\s+(?!const\s)/m.test(src), `${file} exports something other than data`);
    const bad = [...new Set([...src.matchAll(/(?:https?|webcal):\/\/([^/\s"'`)\]]+)/gi)].map((m) => m[1].toLowerCase()))].filter((h) => !allowed.some((d) => h === d || h.endsWith("." + d)));
    assert(!bad.length, `${file} links to sites not in tests/allowed-link-domains.txt or site-src/link-domains.txt: ${bad.join(", ")}`);
  }
});
await test("Changeable facts live once in site-src/facts.mjs, sourced, and agents keep them in date", async () => {
  const { FACTS, TICKET_MOMENTS } = await import(join(ROOT, "site-src", "facts.mjs"));
  const { activeMoment } = await import(join(ROOT, "scripts", "ticket-moment.mjs"));
  const src = readFileSync(join(ROOT, "site-src", "content.mjs"), "utf8");
  const isDate = (d) => /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d));
  for (const [key, f] of Object.entries(FACTS)) {
    assert(f.value && /^https:\/\//.test(f.source) && isDate(f.checked) && isDate(f.recheckBy), `fact ${key} needs a value, an https source and checked and recheckBy dates`);
    assert(!src.includes(f.value), `site-src/content.mjs types out "${f.value}": use {{fact:${key}}} instead`);
  }
  for (const m of TICKET_MOMENTS) assert(m.name && isDate(m.start) && isDate(m.end) && /^https:\/\//.test(m.source), `ticket moment ${m.name} needs dates and a source`);
  for (const [, key] of src.matchAll(/\{\{fact:(\w*)\}\}/g)) assert(FACTS[key], `content.mjs uses an unknown fact: ${key}`);
  const built = sitePages.filter((f) => readFileSync(f, "utf8").includes("{{fact:"));
  assert(!built.length, `unfilled fact in ${built.map((f) => relative(ROOT, f)).join(", ")}`);
  // Agent work must leave every fact in date; in ticket moment mode, checked within the last day
  if (!/^seo-(agent|audit)\//.test(String(process.env.GITHUB_HEAD_REF || ""))) return;
  const today = new Date().toISOString().slice(0, 10), moment = activeMoment();
  for (const [key, f] of Object.entries(FACTS)) {
    assert(f.recheckBy >= today, `fact ${key} was due a recheck by ${f.recheckBy}: confirm it against its source, then update it, its checked date and recheckBy`);
    if (moment) assert((Date.now() - Date.parse(f.checked)) / 864e5 < 2, `ticket moment mode (${moment.name}): fact ${key} was last checked ${f.checked}, more than a day ago`);
  }
});
await test("Every reviewer regression case still applies to the current guides", () => {
  const cases = JSON.parse(readFileSync(join(ROOT, "tests", "reviewer-cases", "cases.json"), "utf8"));
  const expected = JSON.parse(readFileSync(join(ROOT, "tests", "reviewer-cases", "expected.json"), "utf8"));
  for (const c of cases) {
    assert(readFileSync(join(ROOT, c.file), "utf8").includes(c.find), `${c.id}: its text is no longer in ${c.file}; update tests/reviewer-cases/cases.json`);
    assert(["pass", "fail"].includes(expected[c.id]?.verdict), `${c.id}: no expected verdict`);
  }
});
await test("The SEO audit plans from fresh search data (once Search Console is connected)", () => {
  const meta = join(ROOT, "site-src", "data", "meta.json");
  if (!existsSync(meta) || !String(process.env.GITHUB_HEAD_REF || "").startsWith("seo-audit/")) return;
  const days = (Date.now() - Date.parse(JSON.parse(readFileSync(meta, "utf8")).generated)) / 864e5;
  assert(days <= 8, `search data missing: site-src/data was last exported ${Math.floor(days)} days ago`);
});
await test("SEO audit backlog items each cite a source", () => {
  const audit = readFileSync(join(ROOT, "site-src", "seo-audit.md"), "utf8").replace(/\r/g, "");
  const backlog = (audit.split(/^## Backlog$/m)[1] || "").split(/^## /m)[0];
  for (const item of backlog.split("\n").filter(l => /^\d+\.\s/.test(l))) assert(/Source: https:\/\/\S+/.test(item), `backlog item without "Source: https://...": ${item.slice(0, 80)}`);
});
await test("Ad slots sit where we chose: 3 per guide, none on privacy, terms, contact or 404", () => {
  const slots = f => [...readFileSync(join(ROOT, f), "utf8").matchAll(/data-slot="([a-z-]+)"/g)].map(m => m[1]);
  for (const f of sitePages.filter(f => /guides\/[^/]+\/index\.html$/.test(relative(ROOT, f).replace(/\\/g, "/")))) eq(slots(relative(ROOT, f)), ["guide-top", "guide-mid", "guide-end"], relative(ROOT, f));
  eq(slots("guides/index.html"), ["guides-end"], "guides list");
  eq(slots("faq/index.html"), ["faq-mid", "faq-end"], "faq");
  eq(slots("about/index.html"), ["about-end"], "about");
  for (const f of ["privacy/index.html", "terms/index.html", "contact/index.html", "404.html"]) eq(slots(f), [], f);
  const known = [...adsSrc.matchAll(/^\s+"([a-z-]+)": "\d*",/gm)].map(m => m[1]);
  const used = new Set([...sitePages.flatMap(f => slots(relative(ROOT, f))), ...[...appSrc.matchAll(/ad\("([a-z-]+)"\)/g)].map(m => m[1])]);
  eq([...used].sort(), [...known].sort(), "every slot in ads.js is used, and every used slot is in ads.js");
});
await test("Guides pages render without errors (ads blocked in tests)", async () => {
  const p = await page(await context());
  for (const u of ["guides/", "guides/how-glastonbury-registration-works/", "faq/", "about/", "contact/", "privacy/", "terms/", "404.html"]) {
    await p.goto(B + u);
    assert((await p.textContent("h1")).length > 3, `${u}: no h1`);
    eq(await p.locator(".ad-slot:visible").count(), 0, `${u}: empty slots stay hidden`);
  }
  await p.goto(B + "guides/group-chat-messages/");
  const msgs = await p.locator("blockquote.msg").count();
  assert(msgs >= 5, "messages"); eq(await p.locator(".msg-copy").count(), msgs, "a copy button per message");
  await p.locator(".msg-copy").first().click();
  eq(await p.evaluate(() => navigator.clipboard.readText()), await p.locator("blockquote.msg p").first().textContent(), "copies the message's own words");
  eq(await p.locator(".msg-copy").first().textContent(), "Copied", "says so");
  await p.goto(B + "guides/ticket-day-checklist/");
  assert(await p.locator(".checks input[type=checkbox]").count() >= 10, "tickable checklist");
  eq(await p.locator(".print-btn").count(), 1, "one print button");
  await p.goto(B + "faq/");
  await p.locator(".faq summary").first().click();
  assert(await p.locator(".faq").first().evaluate(d => d.open), "FAQ item didn't open");
  noErrors(p); await p.context().close();
});

// ---------- import parser ----------
console.log("\nImport parser");
{
  const ctx = await context({ hook: true }); const p = await page(ctx); await p.goto(B);
  const parse = (text) => p.evaluate(t => __t.parseImport(t), text);
  await test("Design sample: 4 people, Priya flagged for a missing postcode", async () => {
    const r = await parse("Alex: 1029384756 BS1 4DJ\nsam here! reg 5647 382 910, bs14dj\nJo - 3141592653 / M4 1HN\nPriya 1618033988\ncan't wait!!");
    eq(r, [
      { name: "Alex", reg: "1029384756", postcode: "BS1 4DJ" },
      { name: "Sam", reg: "5647382910", postcode: "BS1 4DJ" },
      { name: "Jo", reg: "3141592653", postcode: "M4 1HN" },
      { name: "Priya", reg: "1618033988", postcode: "" },
    ], "parsed");
  });
  await test("Edge cases: chit-chat, too short/long numbers, leading zeros, dashes, CRLF, accents, stopwords", async () => {
    eq(await parse("see you there!\nwho's booking?\n"), [], "chit-chat");
    eq((await parse("Bob 1234567\nCat 1234567890123")).length, 0, "7 and 13 digits ignored");
    eq(await parse("Zoë 0123-456-789 sw1a1aa"), [{ name: "Zoë", reg: "0123456789", postcode: "SW1A 1AA" }], "accent, dashes, zero, postcode");
    eq((await parse("Dan 2718281828 W1A 1AA\r\nEve 1414213562 LS1 5DL\r\n")).map(x => x.name), ["Dan", "Eve"], "CRLF");
    eq((await parse("my reg number is 2718281828 and postcode e2 8fp")), [{ name: "Person 1", reg: "2718281828", postcode: "E2 8FP" }], "only stopwords -> Person N");
    eq((await parse("JORDAN 173205080 SW1A 2AA"))[0].name, "Jordan", "title-cased");
    eq((await parse("here's mine! Sam 5647382910 BS1 4DJ"))[0].name, "Sam", "\"here's mine\" is filler");
  });
  await test("WhatsApp messages with name, reg number and postcode on separate lines (iPhone copy)", async () => {
    // Made-up people, in the exact shape of a copied WhatsApp chat
    const chat = [
      "[03/10, 18:07] Alex: Alex Morgan ", "1029384756", "BS1 4DJ",
      "[03/10, 18:07] Alex: Sam Patel ", "5647382910", "BS1 4DJ",
      "[03/10, 18:09] Jo: Name: Ms Jo Clarke", "Registration Number: 3141592653", "Postcode: M4 1HN",
      "[03/10, 18:10] Jo: Name: Mr Dev Shah", "Registration Number: 1618033988", "Postcode: m41hn",
      "[03/10, 19:22] Priya Rao: Priya Rao", "2718281828", "CF10 1AA",
      "[03/10, 19:22] Priya Rao: Tom O'Neill", "1414213562", "CF10 1AA",
    ].join("\n");
    eq(await parse(chat), [
      { name: "Alex Morgan", reg: "1029384756", postcode: "BS1 4DJ" },
      { name: "Sam Patel", reg: "5647382910", postcode: "BS1 4DJ" },
      { name: "Jo Clarke", reg: "3141592653", postcode: "M4 1HN" },
      { name: "Dev Shah", reg: "1618033988", postcode: "M4 1HN" },
      { name: "Priya Rao", reg: "2718281828", postcode: "CF10 1AA" },
      { name: "Tom O'Neill", reg: "1414213562", postcode: "CF10 1AA" },
    ], "six people, every postcode found");
  });
  await test("Multi-line: Android export, chit-chat in between, missing postcodes, postcode first, hidden characters", async () => {
    eq(await parse("03/10/2026, 18:07 - Alex: Alex Morgan\n03/10/2026, 18:07 - Alex: 1029384756\n03/10/2026, 18:08 - Alex: BS1 4DJ"),
      [{ name: "Alex Morgan", reg: "1029384756", postcode: "BS1 4DJ" }], "Android export");
    eq(await parse("hi all! here are ours\nAlex Morgan\n1029384756\nthanks!\nBS1 4DJ\ncan't wait!!\nSam Patel\n5647382910\nsee you there"),
      [{ name: "Alex Morgan", reg: "1029384756", postcode: "BS1 4DJ" }, { name: "Sam Patel", reg: "5647382910", postcode: "" }], "chit-chat ignored, Sam flagged");
    eq(await parse("Jo Clarke\nM4 1HN\n3141592653\nDev Shah\nM4 1HN\n1618033988"),
      [{ name: "Jo Clarke", reg: "3141592653", postcode: "M4 1HN" }, { name: "Dev Shah", reg: "1618033988", postcode: "M4 1HN" }], "postcode before reg");
    eq(await parse("\u200e[03/10, 18:07] Alex: \u200eALEX MORGAN\n\u200e1029 384 756\nbs14dj"),
      [{ name: "Alex Morgan", reg: "1029384756", postcode: "BS1 4DJ" }], "invisible marks, spaced reg, shouty name");
    eq(await parse("1029384756\nBS1 4DJ\n5647382910"),
      [{ name: "Person 1", reg: "1029384756", postcode: "BS1 4DJ" }, { name: "Person 2", reg: "5647382910", postcode: "" }], "numbers only");
    eq(await parse("Alex Morgan\nSam Patel\nBS1 4DJ\nwho's booking?"), [], "names without reg numbers are not people");
    eq(await parse("Alex Morgan 1029384756\nSam Patel 5647382910 BS1 4DJ"),
      [{ name: "Alex Morgan", reg: "1029384756", postcode: "" }, { name: "Sam Patel", reg: "5647382910", postcode: "BS1 4DJ" }], "postcode stays with its own line's person");
  });
  await test("Caps at 6 people and ignores lines after", async () => {
    const text = Array.from({ length: 9 }, (_, i) => `P${i} 10000000${10 + i} BS1 4DJ`).join("\n");
    eq((await parse(text)).length, 6, "cap");
  });
  await test("Hostile input is just text (no HTML parsing, length-limited)", async () => {
    const r = await parse('<img src=x onerror=alert(1)> 2718281828 SW1A 1AA\n' + "9".repeat(5000));
    eq(r[0].reg, "2718281828", "reg"); assert(r.length === 1, "giant digit run must not become a person");
  });
  await ctx.close();
}

// ---------- share links ----------
console.log("\nShare links");
{
  const ctx = await context({ hook: true }); const p = await page(ctx); await p.goto(B);
  await test("5,000 random groups round-trip exactly", async () => {
    const r = await p.evaluate(() => {
      const rnd = n => Math.floor(Math.random() * n), pick = a => a[rnd(a.length)];
      const firsts = ["Tom", "Em", "José", "Zoë", "Siobhán", "李", "Ελένη", "Mary-Jane", "O'Neil", "\u{1F3AA}Rave", "Łukasz"];
      const lasts = ["Okafor", "Hughes", "Ó Briain", "van der Berg", "Fitzgerald-Hart", ""];
      const pcs = ["SW1A 1AA", "W1A 1AA", "EC1A 1BB", "BS1 4DJ", "M60 1AA", "CF99 1NA", "1050", "1050-123", "ÖSTER 12", "D02 X285", " se1 7pb "];
      let bad = 0, longest = 0;
      for (let t = 0; t < 5000; t++) {
        const people = Array.from({ length: 1 + rnd(6) }, () => {
          let reg = ""; for (let i = 0, n = 1 + rnd(12); i < n; i++) reg += rnd(10);
          return { name: `${pick(firsts)} ${pick(lasts)}`.trim(), reg, postcode: pick(pcs) };
        });
        const code = __t.encodeShare({ people }); longest = Math.max(longest, code.length);
        const back = __t.decodeShare(code), names = __t.shareNames(people);
        const ok = back && back.people.length === people.length && people.every((x, i) =>
          back.people[i].reg === x.reg && back.people[i].postcode === x.postcode.trim().toUpperCase() && back.people[i].name === (names[i] || "Unnamed"));
        if (!ok) bad++;
      }
      return { bad, longest };
    });
    assert(r.bad === 0, `${r.bad} mismatches`); assert(r.longest < 400, `longest ${r.longest}`);
  });
  await test("Duplicate first names get a number; nothing from a surname in the link", async () => {
    const r = await p.evaluate(() => {
      const people = [{ name: "Tom Okafor", reg: "1", postcode: "LS1 5DL" }, { name: "tom Hughes", reg: "2", postcode: "LS1 5DL" }, { name: "Ann Lee", reg: "3", postcode: "LS1 5DL" }, { name: "Tom", reg: "4", postcode: "LS1 5DL" }];
      const code = __t.encodeShare({ people });
      return {
        names: __t.decodeShare(code).people.map(x => x.name), raw: atob(code.replace(/-/g, "+").replace(/_/g, "/")),
        odd: __t.shareNames([{ name: "constructor A" }, { name: "constructor B" }, { name: "__proto__" }, { name: "" }]),
      };
    });
    eq(r.names, ["Tom 1", "tom 2", "Ann", "Tom 3"], "names");
    assert(!/Okafor|Hughes|Lee/.test(r.raw), "surname in link");
    eq(r.odd, ["constructor 1", "constructor 2", "__proto__", ""], "names that clash with built-in properties");
  });
  await test("Older link formats still open (v1 binary and legacy JSON)", async () => {
    const r = await p.evaluate(() => [
      __t.decodeShare("AQRBbGV4pjQqWz0ACxcQzQQDU2Ftpn45nFABCxcQzQQCSm-lTeZAuwAWEUQXBUNocmlzp2SwBaIAzBMAgZMBBVByaXlhpkQ9cWAAnBMc2QIDVG9tprovS1QAFRcUTQU"),
      __t.decodeShare("eyJ0IjoiT3VyIGdyb3VwIiwicCI6W1siQW5uIiwiMTIzNDU2Nzg5MCIsIlNXMUEgMUFBIl1dfQ"),
    ]);
    assert(r[0]?.people.length === 6 && r[0].people[0].postcode === "BS1 4DJ", "v1"); assert(r[1]?.people[0].postcode === "SW1A 1AA", "legacy");
  });
  await ctx.close();
}

// ---------- home: try it ----------
console.log("\nHome");
await test("Try it: copy, then a real paste into each practice box, then done", async () => {
  const p = await page(await context()); await p.goto(B);
  const msg = () => p.textContent(".try-msg");
  const reg = p.locator(".mock-field").first(), pc = p.locator(".mock-field").nth(1);
  await reg.focus();
  assert((await msg()).includes("Copy it first"), "focusing a box first should explain");
  await p.locator(".copy.hero").first().click();
  eq(await clip(p), "1029384756", "clipboard");
  assert((await msg()).includes("Now paste it into the Registration no. box below") && (await msg()).includes("Ctrl+V"), "tells you how to paste");
  assert(await reg.evaluate(e => e.classList.contains("is-target")), "reg box highlighted");
  eq(await reg.inputValue(), "", "not pasted automatically");
  eq(await reg.getAttribute("placeholder"), "Paste here", "says paste here");
  await reg.click(); await reg.fill("12345"); await reg.fill("1234567890");
  assert((await msg()).includes("doesn't match"), "wrong number explained");
  await reg.fill(""); await reg.focus(); await p.keyboard.press("ControlOrMeta+V");
  await waitText(p, ".try-msg", "Pasted. Now tap the postcode above to copy it.");
  eq(await reg.inputValue(), "1029384756", "pasted for real");
  assert(await reg.evaluate(e => e.readOnly), "locked once right");
  await p.locator(".copy.hero").nth(1).click(); eq(await clip(p), "BS1 4DJ", "postcode clipboard");
  await pc.focus(); await p.keyboard.press("ControlOrMeta+V");
  await p.waitForSelector(".try-done p");
  assert((await p.textContent(".try-done")).includes("That's the whole trick"), "done message");
  eq(await p.locator(".try-done a").count(), 0, "no extra Start button: the main button sits just below");
  await p.click("text=Reset");
  eq(await reg.inputValue(), "", "reset clears"); eq(await pc.inputValue(), "", "reset clears postcode");
  noErrors(p); await p.context().close();
});
await test("Try it on a phone: says press and hold, then Paste", async () => {
  const ctx = await browser.newContext({ permissions: CLIP, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await offline(ctx); const p = await page(ctx); await p.goto(B);
  await p.locator(".copy.hero").first().tap();
  await p.waitForFunction(() => document.querySelector(".try-msg").textContent.startsWith("Copied"));
  const m = await p.textContent(".try-msg"); assert(m.includes("press and hold inside it, then tap Paste"), "touch instructions: " + m);
  await ctx.close();
});
await test("Try it: a failed copy says so and doesn't move on", async () => {
  const p = await page(await context({ perms: [], init: () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) } });
    document.execCommand = () => false;
  } }));
  await p.goto(B);
  await p.locator(".copy.hero").first().click();
  await waitText(p, ".try-msg", "Couldn't copy. Tap to try again.");
  assert(!(await p.locator(".copy.hero").first().evaluate(e => e.classList.contains("is-used"))), "not marked copied");
  assert(!(await p.locator(".mock-field").first().evaluate(e => e.classList.contains("is-target"))), "paste box not highlighted");
  noErrors(p); await p.context().close();
});
await test("Home: one main action, how it works, questions, footer with commit and data link", async () => {
  const p = await page(await context()); await p.goto(stamped.url);
  eq(await p.locator(".v-home > .hero > a.btn-primary").textContent(), "Set up your group", "CTA");
  assert(await p.evaluate(() => { const a = document.querySelector(".v-home > .hero > a.btn-primary"), t = document.querySelector(".v-home .card[aria-label='Try it']"); return !!(a.compareDocumentPosition(t) & Node.DOCUMENT_POSITION_FOLLOWING); }), "main action before the practice demo");
  eq(await p.locator(".v-home .btn-primary").count(), 1, "one main action");
  eq(await p.locator(".steps li").count(), 3, "steps");
  eq(await p.locator(".v-home > .section .faq").count(), 4, "faq");
  await p.locator(".faq summary").first().click(); assert(await p.locator(".faq").first().evaluate(d => d.open), "faq opens");
  const links = await p.locator("footer a").evaluateAll(as => as.map(a => [a.textContent, a.getAttribute("href")]));
  assert(links.some(([t, h]) => h === "#/data"), "data link");
  assert(links.some(([t, h]) => t === "0123456" && h === `${SOURCE_REPO}/commit/${STAMP}`), "commit link");
  for (const l of ["/guides/", "/faq/", "/about/", "/privacy/", "/terms/", "/contact/"]) assert(links.some(([t, h]) => h === l), `footer link ${l}`);
  assert(await p.locator("#home-info a[href^='/guides/']").count() >= 4, "guide links on home, in the page itself");
  eq(await p.textContent(".masthead .wordmark"), "GlastoBolt.co.uk", "wordmark");
  noErrors(p); await p.context().close();
});
await test("Guide pages fit phones: header on one line, nothing wider than the screen", async () => {
  const p = await page(await context());
  for (const width of [320, 375, 412, 768, 1280]) {
    await p.setViewportSize({ width, height: 800 }); await p.goto(B.replace(/\/?$/, "/") + "guides/glastonbury-2027-key-dates/");
    eq(await p.evaluate(() => document.documentElement.scrollWidth), width, `no sideways scrolling at ${width}px`);
    assert(await p.evaluate(() => Math.abs(document.querySelector(".wordmark").getBoundingClientRect().top - document.querySelector(".site-head nav").getBoundingClientRect().top) < 20), `header on one line at ${width}px`);
    assert(await p.evaluate(() => document.querySelector(".nav-cta").getBoundingClientRect().height >= 40), `tool button at ${width}px`);
  }
  noErrors(p); await p.context().close();
});
await test("Home: the date line stays on one line on the longest dates, at every phone width", async () => {
  // Fixed dates, so this doesn't depend on the day the tests run. "Wednesday 30 September" is the longest
  for (const iso of ["2026-09-30T12:00:00Z", "2026-11-11T12:00:00Z", "2027-09-29T12:00:00Z"]) {
    const p = await page(await context()); await p.clock.setFixedTime(new Date(iso)); await p.goto(B);
    await p.waitForSelector(".dateline .weekday"); await p.evaluate(() => document.fonts.ready);
    for (const width of [320, 359, 360, 375, 390, 399, 400, 412, 430, 768]) {
      await p.setViewportSize({ width, height: 800 });
      eq(await p.evaluate(() => document.querySelector(".dateline").getBoundingClientRect().height), 20, `dateline on one line at ${width}px on ${iso.slice(0, 10)}`);
    }
    const shown = async (width) => { await p.setViewportSize({ width, height: 800 }); return (await p.evaluate(() => document.querySelector(".dateline .today").innerText)).trim(); };
    assert(/^Wednesday \d/.test(await shown(412)), "full weekday from 400px");
    assert(/^Wed \d/.test(await shown(375)), "short weekday under 400px");
    assert(/^\d/.test(await shown(320)), "no weekday under 360px");
    noErrors(p); await p.context().close();
  }
});
await test("Home: latest guides and countdown come from the build, after the questions and before the explanation", async () => {
  const p = await page(await context()); await p.goto(B);
  await p.waitForSelector(".latest:not([hidden]) .story-lead");
  const d = JSON.parse(readFileSync(join(ROOT, "updates", "latest.json"), "utf8"));
  eq(await p.locator(".latest .story").evaluateAll(as => as.map(a => a.getAttribute("href"))), d.items.map(i => i.href), "every guide, in order");
  eq(await p.textContent(".story-lead .story-title"), d.items[0].title, "lead story");
  assert(/^Guides updated /.test(await p.textContent(".latest-meta")), "when");
  assert(await p.evaluate(() => { const s = [...document.querySelectorAll(".v-home > *")]; const i = (q) => s.indexOf(document.querySelector(q)); return i(".section:has(.faq)") < i(".latest") && i(".latest") < i("#home-info"); }), "order");
  assert(await p.locator(".v-home > .hero > .btn").count() === 2, "practice shortcut in the band");
  await p.click(".hero .btn-secondary"); await p.waitForFunction(() => document.querySelector(".card[aria-label='Try it']").getBoundingClientRect().top < 200);
  // Nothing on the home page is wider than the smallest phones, and the masthead stays on one line
  for (const width of [320, 360, 375, 390, 412, 430]) {
    await p.setViewportSize({ width, height: 800 });
    eq(await p.evaluate(() => document.documentElement.scrollWidth), width, `no sideways scrolling at ${width}px`);
    assert(await p.evaluate(() => { const m = document.querySelector(".masthead"); return Math.abs(m.querySelector(".wordmark").getBoundingClientRect().top - m.querySelector("nav").getBoundingClientRect().top) < 20; }), `masthead on one line at ${width}px`);
    eq(await p.evaluate(() => document.querySelector(".dateline").getBoundingClientRect().height), 20, `dateline on one line at ${width}px`);
  }
  noErrors(p); await p.context().close();
  // A file with HTML or a link off the site is drawn as text or left out; a missing file hides the section
  const c2 = await context();
  await c2.route("**/updates/latest.json", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ updated: "2026-10-28", items: [
    { date: "2026-10-28", tag: "New", title: "<img src=x onerror=window.__pwned=1>", href: "/guides/a-guide/" },
    { date: "2026-10-27", tag: "Updated", title: "Off site", href: "javascript:window.__pwned=1" },
    { date: "2026-10-26", tag: "Updated", title: "Elsewhere", href: "https://example.com/guides/x/" }],
    dates: [{ title: "Past", start: "2020-01-01", end: "2020-01-02" }, { title: "Later", start: "2099-01-01", end: "2099-01-01" }] }) }));
  const q = await page(c2); await q.goto(B); await q.waitForSelector(".latest:not([hidden])");
  eq(await q.locator(".latest .story").count(), 1, "only the guide link");
  eq(await q.textContent(".story-lead .story-title"), "<img src=x onerror=window.__pwned=1>", "as text");
  eq(await q.locator(".cd-title").allTextContents(), ["Later"], "past dates left out");
  assert(!(await q.evaluate(() => window.__pwned)), "nothing ran"); noErrors(q); await c2.close();
  const c3 = await context(); await c3.route("**/updates/latest.json", r => r.abort());
  const s = await page(c3); await s.goto(B); await s.waitForSelector(".v-home .faq"); await s.waitForTimeout(300);
  assert(await s.locator(".latest").evaluate(e => e.hidden), "hidden"); noErrors(s); await c3.close();
});
await test("Visit counter: counts once per session, sends nothing, and keeps the total off the page", async () => {
  const ctx = await context(); const calls = [];
  await ctx.route("**/api/visits", r => { const q = r.request(); calls.push({ method: q.method(), body: q.postData(), cookie: q.headers().cookie, referer: q.headers().referer }); r.fulfill({ contentType: "application/json", body: JSON.stringify({ count: 12345 }) }); });
  const p = await page(ctx); await seed(p, GROUP);
  await p.waitForFunction(() => window.GQCVisits); await p.waitForTimeout(300);
  eq(await p.textContent(".visit-count"), "", "the total isn't shown (SHOW_TOTAL is off in counter.js)");
  assert(await p.evaluate(() => document.querySelector(".v-home").lastElementChild.classList.contains("visit-count")), "at the very bottom");
  eq(calls.map(c => c.method), ["POST"], "first view counts a visit");
  assert(calls.every(c => !c.body && !c.cookie && !c.referer), "no body, cookies or referrer");
  await p.goto(B + "#/p/g1"); await p.goto(B + "#/data"); await p.goto(B + "#/"); await p.waitForTimeout(300);
  eq(calls.length, 1, "other screens never call it; coming back home doesn't count again");
  await p.reload(); await p.waitForTimeout(300);
  eq(calls.map(c => c.method), ["POST", "GET"], "a reload in the same session only reads the total");
  noErrors(p); await ctx.close();
  // If the counter can't be reached, the page shows no number and nothing breaks
  const c2 = await context(); await c2.route("**/api/visits", r => r.abort());
  const q = await page(c2); await q.goto(B); await q.waitForTimeout(300);
  eq(await q.textContent(".visit-count"), "", "no number"); noErrors(q); await c2.close();
});
await test("Home lists saved groups newest first and updates when another tab changes storage", async () => {
  const ctx = await context(); const p = await page(ctx); await p.goto(B);
  eq(await p.textContent(".saved-empty"), "No groups saved yet. Set one up before ticket day.", "empty state");
  const tryIt = p.locator(".v-home .card[aria-label='Try it']");
  eq(await tryIt.count(), 1, "practice demo shown with no groups saved");
  await p.evaluate(() => localStorage.setItem("tdqc:pages:v1", JSON.stringify({ a1: { created: Date.now() - 1000, people: [{ name: "Old", reg: "1", postcode: "E1 6AN" }] }, b2: { created: Date.now(), people: [{ name: "New", reg: "2", postcode: "E1 6AN" }] } })));
  await p.reload(); await p.waitForSelector(".saved");
  eq(await p.locator(".saved .names").allTextContents(), ["New", "Old"], "order"); eq(await p.locator(".saved-empty").count(), 0, "no empty state with groups");
  eq(await tryIt.count(), 0, "practice demo hidden once a group is saved");
  const q = await page(ctx); await q.goto(B);
  await q.evaluate(() => localStorage.setItem("tdqc:pages:v1", JSON.stringify({})));
  await p.waitForTimeout(200);
  eq(await p.locator(".saved").count(), 0, "other tab's change shown");
  await ctx.close();
});

// ---------- create ----------
console.log("\nCreate and edit");
const PASTE = "Alex: 1029384756 BS1 4DJ\nPriya 1618033988";
const REVIEW = ".v-create > button.btn-primary";
const nameBox = (p, i) => p.locator('input[placeholder="First name is enough"]').nth(i);
await test("Paste step: no live list; Review details only once someone is found; manual entry always available", async () => {
  const p = await page(await context()); await p.goto(B + "#/new");
  eq(await p.textContent("h1"), "Add your group's details", "title");
  const manual = p.locator("text=Enter details manually");
  assert(await p.locator(REVIEW).isDisabled(), "Review disabled when empty"); assert(await manual.isEnabled(), "manual enabled when empty");
  eq(await p.textContent(".hint"), "", "no hint when empty");
  await p.fill("textarea", "hi all, see you at the farm");
  assert(await p.locator(REVIEW).isDisabled(), "Review disabled when nothing's found"); assert(await manual.isEnabled(), "manual enabled with unrecognised text");
  eq(await p.textContent(".hint"), "We couldn't find any registration numbers yet.", "explains why");
  await p.fill("textarea", PASTE);
  assert(await p.locator(REVIEW).isEnabled(), "Review enabled once someone is found"); assert(await manual.isEnabled(), "manual still enabled");
  eq(await p.textContent(".hint"), "", "hint cleared");
  const shown = await p.textContent(".v-create");
  assert(!shown.includes("Priya") && !shown.includes("1618033988"), "no list of detected people on the paste step");
  noErrors(p); await p.context().close();
});
await test("Review step: parsed rows, missing postcode flagged, saves only the reviewed people", async () => {
  const p = await page(await context()); await p.goto(B + "#/new");
  await p.fill("textarea", PASTE); await p.click(REVIEW);
  await p.waitForSelector(".ecard.has-error");
  eq(await p.textContent("h1"), "Check your group's details", "title");
  assert((await p.textContent(".v-edit")).includes("Correct anything that needs changing, or add people manually."), "helper");
  eq(await p.textContent(".v-edit > button.btn-primary"), "Save group", "save button"); eq(await p.textContent(".add-person"), "+ Add someone", "add button");
  eq(await p.textContent(".v-edit > .back"), "‹ Back to messages", "can go back to the messages");
  eq(await p.locator(".err:not(:empty)").allTextContents(), ["Add a postcode to continue."], "error");
  eq(await pages(p), {}, "nothing saved yet");
  await p.locator('input[placeholder="e.g. BS1 4DJ"]').nth(1).fill("se17pb");
  await p.click("text=Save group"); await p.waitForSelector(".v-day");
  const saved = Object.values(await pages(p))[0].people;
  eq(saved, [{ name: "Alex", reg: "1029384756", postcode: "BS1 4DJ" }, { name: "Priya", reg: "1618033988", postcode: "SE1 7PB" }], "saved and normalised");
  const stored = await p.evaluate(() => [localStorage, sessionStorage].flatMap(s => Object.keys(s).map(k => s.getItem(k))).join("\n"));
  assert(!stored.includes("Alex:") && !stored.includes("Priya 1618033988"), "the pasted text is never stored");
  await p.goto(B + "#/new"); eq(await p.inputValue("textarea"), "", "a new setup starts empty after saving");
  noErrors(p); await p.context().close();
});
await test("Back before any change keeps the text; after a change, back returns to the review with the changes", async () => {
  const p = await page(await context()); await p.goto(B + "#/new");
  await p.fill("textarea", PASTE); await p.click(REVIEW); await p.waitForSelector(".v-edit");
  await p.click("text=Back to messages"); await p.waitForSelector(".v-create");
  eq(await p.inputValue("textarea"), PASTE, "text kept");
  await p.click(REVIEW); await p.waitForSelector(".v-edit");
  await nameBox(p, 0).fill("Alexandra");
  eq(await p.textContent(".v-edit > .back"), "‹ Back", "no way back to the messages once something's changed");
  await p.goBack(); await p.waitForURL(/#\/add$/); await p.waitForSelector(".v-edit");
  eq(await nameBox(p, 0).inputValue(), "Alexandra", "the phone's back button can't undo the change");
  await p.locator(".ecard .textbtn").nth(1).click();
  await p.goto(B + "#/new"); await p.waitForURL(/#\/add$/);
  eq(await p.locator(".ecard").count(), 1, "removing someone counts as a change, and is kept");
  await p.click(".v-edit > .back"); await p.waitForSelector(".v-home");
  await p.click("text=Set up your group"); await p.waitForSelector(".v-create");
  eq(await p.inputValue("textarea"), "", "starting again from home is a fresh setup");
  noErrors(p); await p.context().close();
});
await test("Enter details manually: from an empty box, by keyboard; validation; blank rows ignored; 6 max; remove", async () => {
  const q = await page(await context()); await q.goto(B + "#/new");
  await q.click("text=Enter details manually"); await q.waitForSelector(".v-edit");
  eq(await q.locator(".ecard").count(), 1, "one blank row"); eq(await nameBox(q, 0).inputValue(), "", "blank");
  await q.context().close();
  const p = await page(await context()); await p.goto(B + "#/new");
  await p.fill("textarea", "Alex 1029384756 BS1 4DJ");
  await p.focus("textarea"); await p.keyboard.press("Tab"); await p.keyboard.press("Tab"); await p.keyboard.press("Enter");
  await p.waitForSelector(".v-edit"); eq(await p.locator(".ecard").count(), 1, "manual entry ignores the pasted text");
  eq(await nameBox(p, 0).inputValue(), "", "starts blank");
  for (let i = 0; i < 5; i++) await p.click(".add-person");
  assert(await p.locator(".add-person").isDisabled(), "disabled at 6"); eq(await p.textContent(".add-person"), "6 people max per booking", "max label");
  const name = i => nameBox(p, i), reg = i => p.locator('input[placeholder="Digits only"]').nth(i), pc = i => p.locator('input[placeholder="e.g. BS1 4DJ"]').nth(i);
  await name(0).fill("Alex"); await reg(0).fill("1029384756"); await pc(0).fill("BS1 4DJ");
  await name(1).fill("NoReg"); await pc(1).fill("E1 6AN");
  await name(2).fill("TooLong"); await reg(2).fill("1234567890123"); await pc(2).fill("E1 6AN");
  await name(3).fill("Nothing");
  await p.click("text=Save group");
  eq(await p.locator(".err").allTextContents(), ["", "Add a reg number (digits only).", "Reg numbers are at most 12 digits.", "Add a reg number (digits only). Add a postcode to continue.", "", ""], "messages");
  eq(await reg(1).evaluate(e => e.classList.contains("bad")), true, "reg border");
  eq(await pc(1).evaluate(e => e.classList.contains("bad")), false, "only failing input marked");
  for (const i of [3, 2, 1]) await p.locator(".ecard .textbtn").nth(i).click();
  assert(!(await p.locator(".add-person").isDisabled()), "re-enabled");
  await reg(1).fill(" 27182 81828 "); await pc(1).fill("sw1a1aa"); await name(1).fill("Bea");
  await p.click("text=Save group"); await p.waitForSelector(".v-day");
  eq(Object.values(await pages(p))[0].people.map(x => [x.name, x.reg, x.postcode]), [["Alex", "1029384756", "BS1 4DJ"], ["Bea", "2718281828", "SW1A 1AA"]], "blank rows ignored, normalised");
  noErrors(p); await p.context().close();
});
await test("Edit an existing group and save changes", async () => {
  const p = await page(await context()); await seed(p, GROUP);
  await p.goto(B + "#/edit/g1"); eq(await p.textContent("h1"), "Edit group", "title");
  await p.locator('input[placeholder="First name is enough"]').first().fill("Alexa");
  await p.click("text=Save changes"); await p.waitForSelector(".v-day");
  eq((await pages(p)).g1.people[0].name, "Alexa", "saved");
  await p.context().close();
});
await test("A group deleted in another tab isn't re-created by a stale editor", async () => {
  const ctx = await context(); const a = await page(ctx); const c = await page(ctx);
  await seed(a, GROUP); await a.goto(B + "#/edit/g1"); await c.goto(B + "#/p/g1");
  c.on("dialog", d => d.accept()); await c.click(".bottom-row .danger");
  await a.locator('input[placeholder="First name is enough"]').first().fill("X"); await a.click("text=Save changes"); await a.waitForTimeout(200);
  eq(await pages(a), {}, "stays deleted");
  await ctx.close();
});

// ---------- ticket day ----------
console.log("\nTicket day");
await test("Groups of five or six get a note that resale bookings have been smaller", async () => {
  const five = [...GROUP, { name: "Priya", reg: "1618033988", postcode: "SE1 7PB" }, { name: "Dev", reg: "2718281828", postcode: "M4 1HN" }];
  const p = await page(await context()); await seed(p, five); await p.goto(B + "#/p/g1");
  assert(await p.locator(".v-day .resale-note").isVisible(), "note on the ticket day screen");
  assert((await p.textContent(".v-day .resale-note")).includes("limited to 4 people"), "says the limit");
  await p.goto(B + "#/edit/g1");
  assert(await p.locator(".v-edit .resale-note").isVisible(), "note on the edit screen");
  await p.locator(".v-edit .ehead .textbtn", { hasText: "Remove" }).first().click();
  await p.locator(".v-edit .ehead .textbtn", { hasText: "Remove" }).first().click();
  assert(!(await p.locator(".v-edit .resale-note").isVisible()), "gone once the group is down to three");
  noErrors(p); await p.context().close();
});
await test("Up next, progress, per-person status, clipboard, all done, clear ticks", async () => {
  const p = await page(await context()); await seed(p, GROUP); await p.goto(B + "#/p/g1");
  const boxes = p.locator(".v-day .copy");
  eq(await p.textContent("h1"), "Alex, Sam, Jo", "title");
  eq(await boxes.evaluateAll(bs => bs.map(b => b.className.includes("is-next"))), [true, false, false, false, false, false], "first is up next");
  eq(await p.textContent(".stat .v"), "0 of 6 copied", "progress");
  eq(await p.textContent(".subtitle"), "Tap a number or postcode to copy it, then paste it into the ticket form.", "instruction");
  eq(await p.locator(".resale-note").count(), 0, "a group of three fits a resale booking, so no resale note");
  await boxes.nth(1).click(); eq(await clip(p), "BS1 4DJ", "clipboard");
  await waitText(p, "#toast", "Postcode copied: BS1 4DJ");
  eq(await boxes.nth(0).evaluate(b => b.className.includes("is-next")), true, "still up next (reading order)");
  await boxes.nth(0).click(); eq(await clip(p), "1029384756", "clipboard 2");
  await waitText(p, "#toast", "Registration number copied: 1029384756");
  eq(await p.locator(".pstatus").first().textContent(), "Done \u2713", "person done");
  eq(await boxes.nth(2).evaluate(b => b.className.includes("is-next")), true, "next moves on");
  eq(await boxes.nth(0).getAttribute("aria-label"), "Copy reg number 1029384756, copied", "aria-label");
  await boxes.nth(4).click(); eq(await clip(p), "0141592653", "leading zero kept");
  eq(await p.locator(".pstatus").nth(2).textContent(), "1 of 2", "half");
  for (const i of [2, 3, 5]) await boxes.nth(i).click();
  await waitText(p, ".stat .v", "All done \u2713");
  assert(await p.locator(".finish").isHidden(), "the demo's finish card never shows on a real group");
  await p.click("text=Clear ticks");
  eq(await p.textContent(".stat .v"), "0 of 6 copied", "cleared");
  noErrors(p); await p.context().close();
});
await test("Copied boxes survive a reload in the same session, but not a new session", async () => {
  const ctx = await context(); const p = await page(ctx); await seed(p, GROUP); await p.goto(B + "#/p/g1");
  await p.locator(".v-day .copy").first().click(); await waitText(p, ".stat .v", "1 of 6 copied"); await p.reload();
  eq(await p.textContent(".stat .v"), "1 of 6 copied", "kept after reload");
  const q = await page(await context()); await seed(q, GROUP); await q.goto(B + "#/p/g1");
  eq(await q.textContent(".stat .v"), "0 of 6 copied", "fresh session");
  await ctx.close(); await q.context().close();
});
await test("Copy failure shows the failed state and a hint", async () => {
  const p = await page(await context({ perms: [], init: () => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("no")) } });
    document.execCommand = () => false;
  } }));
  await seed(p, GROUP); await p.goto(B + "#/p/g1");
  const b = p.locator(".v-day .copy").first(); await b.click();
  assert(await b.evaluate(e => e.classList.contains("is-fail")), "fail class"); assert((await b.textContent()).includes("tap to try again"), "hint");
  eq(await p.textContent("#toast"), "Couldn't copy. Tap to try again.", "toast");
  eq(await p.textContent(".stat .v"), "0 of 6 copied", "not counted");
  await p.context().close();
});
await test("Keep screen on: hidden when unsupported", async () => {
  const p = await page(await context({ init: () => { delete Navigator.prototype.wakeLock; } }));
  await seed(p, GROUP); await p.goto(B + "#/p/g1");
  eq(await p.locator('[role="switch"]').count(), 0, "no switch"); assert(await p.locator(".stats.single").count() === 1, "progress spans both columns");
  await p.context().close();
});
await test("Keep screen on: toggles, re-requests after the tab returns, releases on leaving", async () => {
  const p = await page(await context({ init: () => {
    window.__wl = { req: 0, rel: 0 };
    Object.defineProperty(Navigator.prototype, "wakeLock", { configurable: true, get: () => ({ request: async () => { __wl.req++; return { released: false, release() { this.released = true; __wl.rel++; return Promise.resolve(); } }; } }) });
  } }));
  await seed(p, GROUP); await p.goto(B + "#/p/g1");
  const sw = p.locator('[role="switch"]');
  eq(await sw.getAttribute("aria-checked"), "false", "starts off");
  await sw.click(); eq(await sw.getAttribute("aria-checked"), "true", "on"); eq(await p.evaluate(() => __wl.req), 1, "requested");
  await p.evaluate(() => { document.querySelector('[role="switch"]'); });
  await sw.click(); eq(await sw.getAttribute("aria-checked"), "false", "off"); eq(await p.evaluate(() => __wl.rel), 1, "released");
  await sw.click(); await p.goto(B + "#/");
  eq(await p.evaluate(() => __wl.rel), 2, "released when leaving the page");
  await p.context().close();
});
await test("Keep screen on: a refused request shows a message and stays off", async () => {
  const p = await page(await context({ init: () => {
    Object.defineProperty(Navigator.prototype, "wakeLock", { configurable: true, get: () => ({ request: () => Promise.reject(new Error("denied")) }) });
  } }));
  await seed(p, GROUP); await p.goto(B + "#/p/g1");
  await p.click('[role="switch"]');
  eq(await p.getAttribute('[role="switch"]', "aria-checked"), "false", "off"); assert((await p.textContent("#toast")).includes("Couldn't keep the screen on"), "toast");
  await p.context().close();
});
await test("Share: copy link, what's in the link matches the decoded link", async () => {
  const p = await page(await context({ init: () => { delete Navigator.prototype.share; } }));
  await seed(p, [{ name: "Tom Okafor", reg: "1029384756", postcode: "BS1 4DJ" }, { name: "Tom Hughes", reg: "5647382910", postcode: "M4 1HN" }]);
  await p.goto(B + "#/p/g1");
  await p.click("text=Copy link"); await waitText(p, ".share .btn-primary", "Link copied \u2713");
  const link = await clip(p); assert(link.startsWith(B + "#/s/"), "link");
  await p.click("text=What's in the link?");
  eq(await p.locator(".lrow").evaluateAll(rs => rs.map(r => r.textContent)), ["Tom 11029384756BS1 4DJ", "Tom 25647382910M4 1HN"], "rows");
  const foot = await p.textContent(".link-foot");
  assert(foot.includes("first names, registration numbers and postcodes") && !foot.includes("First names only"), "privacy note matches the link: " + foot);
  noErrors(p); await p.context().close();
});
await test("Share: uses the phone's share sheet when available", async () => {
  const p = await page(await context({ init: () => { window.__shared = null; Navigator.prototype.share = async (d) => { window.__shared = d; }; } }));
  await seed(p, GROUP); await p.goto(B + "#/p/g1");
  await p.click("text=Share link");
  const d = await p.evaluate(() => window.__shared); assert(d && d.url.includes("#/s/"), "shared url");
  await p.context().close();
});
await test("Delete a group (with confirm) and the cancel path", async () => {
  const p = await page(await context()); await seed(p, GROUP); await p.goto(B + "#/p/g1");
  p.once("dialog", d => d.dismiss()); await p.click(".bottom-row .danger"); eq(Object.keys(await pages(p)), ["g1"], "kept on cancel");
  p.once("dialog", d => d.accept()); await p.click(".bottom-row .danger"); await p.waitForSelector(".v-home");
  eq(await pages(p), {}, "deleted");
  await p.context().close();
});

// ---------- share link opened ----------
console.log("\nShare links opened");
const SAVED_NOTE = "Saved on this phone. You can edit or delete this group here.";
// A share link made on a given date (UTC ISO), with the clock fixed so its clear-by date is known
async function linkMadeAt(iso, people = GROUP) {
  const p = await page(await context({ hook: true })); await p.clock.setFixedTime(new Date(iso)); await p.goto(B);
  const code = await p.evaluate(g => __t.encodeShare({ people: g }), people);
  await p.context().close(); return code;
}
// The same group as a version 2 link (no date), as links made before seasonal clearing were
const asV2 = (code) => { const b = Buffer.from(code, "base64url"); return Buffer.from([2, ...b.subarray(3)]).toString("base64url"); };
const withDays = (code, days) => { const b = Buffer.from(code, "base64url"); b[1] = days & 255; b[2] = days >> 8; return b.toString("base64url"); };

await test("Opening a link saves the group and lands on its copy screen; opening it again reuses it", async () => {
  const p = await page(await context({ hook: true })); await p.goto(B);
  const code = await p.evaluate(g => __t.encodeShare({ people: g }), GROUP);
  const q = await page(await context()); await q.goto(B + "#/s/" + code); await q.waitForSelector(".v-day");
  const saved = await pages(q); const id = Object.keys(saved)[0];
  eq(Object.keys(saved).length, 1, "saved"); assert(q.url().endsWith("#/p/" + id), "on the copy screen");
  eq(saved[id].people.map(x => x.reg), GROUP.map(x => x.reg), "the group's numbers");
  eq(await q.textContent(".banner-ok"), SAVED_NOTE, "says it was saved");
  assert(!q.url().includes("#/s/"), "code left the address bar");
  await q.reload(); await q.waitForSelector(".v-day"); eq(await q.locator(".banner-ok").count(), 0, "note shown once");
  await q.goto(B + "#/s/" + code); await q.waitForSelector(".v-day");
  eq(Object.keys(await pages(q)), [id], "identical group reused, no duplicate"); eq(await q.locator(".banner-ok").count(), 0, "no saved note when reused");
  // the saved copy works with the normal Edit and Delete controls, and editing keeps its clear-by date
  const expires = (await pages(q))[id].expires;
  await q.click(".bottom-row >> text=Edit"); await q.locator(".v-edit input").first().fill("Alexandra");
  await q.click("text=Save changes"); await q.waitForSelector(".v-day");
  eq((await pages(q))[id].people[0].name, "Alexandra", "edited"); eq((await pages(q))[id].expires, expires, "editing never extends");
  q.once("dialog", d => { assert(d.message() === "Delete this group from this phone? This won't affect anyone else's copy.", d.message()); d.accept(); });
  await q.click(".bottom-row .danger"); await q.waitForSelector(".v-home"); eq(await pages(q), {}, "deleted");
  noErrors(p, q); await p.context().close(); await q.context().close();
});
await test("Seasonal clear-by dates, in UK time", async () => {
  const p = await page(await context({ hook: true })); await p.goto(B);
  const cases = [
    ["2026-10-31T12:00:00Z", "2026-12-01"], ["2026-11-02T12:00:00Z", "2027-06-01"], ["2027-05-15T12:00:00Z", "2027-06-01"], ["2027-06-02T12:00:00Z", "2027-12-01"],
    ["2026-12-31T12:00:00Z", "2027-06-01"], ["2027-01-10T12:00:00Z", "2027-06-01"], ["2026-06-01T12:00:00Z", "2026-12-01"],
    ["2027-05-31T22:30:00Z", "2027-06-01"], // 23:30 on 31 May in the UK (BST): still May
    ["2027-05-31T23:30:00Z", "2027-12-01"], // 00:30 on 1 June in the UK: June
    ["2026-10-31T23:30:00Z", "2026-12-01"], // GMT again by then: still 31 October
  ];
  for (const [at, want] of cases) eq(await p.evaluate(t => __t.expiryFor(Date.parse(t)), at), want, at);
  noErrors(p); await p.context().close();
});
await test("Expired groups are cleared when the tool opens, with their ticks; nothing else is touched", async () => {
  const cases = [
    ["2026-10-31T12:00:00Z", "2026-11-30T23:30:00Z", "2026-12-01T00:00:30Z"],
    ["2026-11-02T12:00:00Z", "2027-05-31T22:30:00Z", "2027-05-31T23:30:00Z"], // UK midnight in BST
    ["2027-05-15T12:00:00Z", "2027-05-31T12:00:00Z", "2027-06-01T12:00:00Z"],
    ["2027-06-02T12:00:00Z", "2027-11-30T12:00:00Z", "2027-12-01T12:00:00Z"],
  ];
  for (const [made, stillThere, gone] of cases) {
    const p = await page(await context()); await p.clock.setFixedTime(new Date(made)); await p.goto(B);
    await p.evaluate(g => {
      localStorage.setItem("tdqc:pages:v1", JSON.stringify({ g1: { created: Date.now(), people: g } }));
      localStorage.setItem("someone-else", "keep me"); sessionStorage.setItem("tdqc:used:g1", '["r0"]'); sessionStorage.setItem("other-session", "keep me");
    }, GROUP);
    await p.clock.setFixedTime(new Date(stillThere)); await p.reload();
    eq(Object.keys(await pages(p)), ["g1"], `${made}: still there at ${stillThere}`);
    await p.clock.setFixedTime(new Date(gone)); await p.reload();
    eq(await pages(p), {}, `${made}: cleared at ${gone}`);
    eq(await p.locator(".saved").count(), 0, "not listed");
    eq(await p.evaluate(() => [localStorage.getItem("someone-else"), sessionStorage.getItem("tdqc:used:g1"), sessionStorage.getItem("other-session")]), ["keep me", null, "keep me"], "only the group and its ticks removed");
    noErrors(p); await p.context().close();
  }
});
await test("Clearing also runs when the only screen opened is an expired or broken link", async () => {
  const expiredLink = await linkMadeAt("2026-10-15T12:00:00Z");
  for (const [code, h1] of [[expiredLink, "This group link has expired"], ["broken", "This link doesn't open"]]) {
    const p = await page(await context()); await p.clock.setFixedTime(new Date("2026-10-31T12:00:00Z")); await p.goto(B);
    await p.evaluate(g => localStorage.setItem("tdqc:pages:v1", JSON.stringify({ g1: { created: Date.now(), people: g } })), GROUP);
    await p.goto("about:blank"); await p.clock.setFixedTime(new Date("2026-12-01T12:00:00Z"));
    await p.goto(B + "#/s/" + code);
    eq(await p.textContent("h1"), h1, "screen");
    eq(await pages(p), {}, `expired group cleared on the "${h1}" screen`);
    noErrors(p); await p.context().close();
  }
});
await test("Saved groups from before seasonal clearing get a date from when they were made", async () => {
  const p = await page(await context()); await p.clock.setFixedTime(new Date("2026-11-20T12:00:00Z")); await p.goto(B);
  await p.evaluate(g => localStorage.setItem("tdqc:pages:v1", JSON.stringify({ a1: { created: Date.parse("2026-11-03T12:00:00Z"), people: g }, b2: { created: 0, people: g } })), GROUP);
  await p.reload();
  await p.clock.setFixedTime(new Date("2026-12-02T12:00:00Z")); await p.reload();
  eq(Object.keys(await pages(p)), ["a1"], "made in November: kept until June; no usable date: cleared on 1 December 2026");
  noErrors(p); await p.context().close();
});
await test("A link carries its clear-by date: an expired link shows nothing and saves nothing, even on first open", async () => {
  const code = await linkMadeAt("2026-10-15T12:00:00Z");
  const q = await page(await context()); await q.clock.setFixedTime(new Date("2026-11-20T12:00:00Z")); await q.goto(B + "#/s/" + code); await q.waitForSelector(".v-day");
  eq(Object.values(await pages(q))[0].expires, "2026-12-01", "keeps the sender's date, not a fresh one");
  const r = await page(await context()); await r.clock.setFixedTime(new Date("2026-12-01T09:00:00Z")); await r.goto(B + "#/s/" + code);
  eq(await r.textContent("h1"), "This group link has expired", "expired");
  assert((await r.textContent("main")).includes("Ask the person who shared it to make a new one."), "explains");
  assert(!(await r.textContent("main")).includes(GROUP[0].reg), "shows nothing from the link"); eq(await pages(r), {}, "saves nothing");
  await r.click("text=Back to home"); await r.waitForSelector(".v-home");
  noErrors(q, r); await q.context().close(); await r.context().close();
});
await test("A hand-edited far-future date is capped; older links open until 1 December 2026", async () => {
  const code = await linkMadeAt("2026-11-10T12:00:00Z");
  const p = await page(await context()); await p.clock.setFixedTime(new Date("2026-11-10T12:00:00Z"));
  await p.goto(B + "#/s/" + withDays(code, 65535)); await p.waitForSelector(".v-day");
  eq(Object.values(await pages(p))[0].expires, "2027-06-01", "capped to what a group made today gets");
  const old = asV2(code);
  const q = await page(await context()); await q.clock.setFixedTime(new Date("2026-11-30T23:30:00Z")); await q.goto(B + "#/s/" + old); await q.waitForSelector(".v-day");
  eq(Object.keys(await pages(q)).length, 1, "a version 2 link still opens before the cutoff");
  const r = await page(await context()); await r.clock.setFixedTime(new Date("2026-12-01T00:30:00Z")); await r.goto(B + "#/s/" + old);
  eq(await r.textContent("h1"), "This group link has expired", "a version 2 link has expired from the cutoff"); eq(await pages(r), {}, "saves nothing");
  noErrors(p, q, r); for (const x of [p, q, r]) await x.context().close();
});
await test("Storage errors are reported, never claimed as saved or cleared", async () => {
  const code = await linkMadeAt(new Date().toISOString());
  const p = await page(await context({ init: () => { Storage.prototype.setItem = function () { throw new Error("full"); }; } }));
  await p.goto(B + "#/s/" + code); await p.waitForSelector(".v-inter");
  eq(await p.textContent("h1"), "Couldn't save this group", "says it wasn't saved"); eq(await p.locator(".banner-ok").count(), 0, "no saved note");
  const q = await page(await context({ init: () => { Storage.prototype.getItem = function () { throw new Error("blocked"); }; } }));
  await q.goto(B); await waitText(q, "#toast", "Couldn't read the groups saved on this phone.");
  noErrors(p, q); await p.context().close(); await q.context().close();
});
await test("Broken, tampered and oversized links say the link doesn't open", async () => {
  const p = await page(await context());
  for (const code of ["AQ", "AQVBbGV4", "!!!", "AQ" + "A".repeat(50), "%E0%A4%A", "====", "A".repeat(200000)]) {
    await p.goto(B + "#/s/" + code); await p.waitForTimeout(40);
    eq(await p.textContent("h1"), "This link doesn't open", code.slice(0, 10));
  }
  noErrors(p); await p.context().close();
});

// ---------- data page, demo, robustness ----------
console.log("\nData, demo and robustness");
await test("Data page: explains storage, shows the version, deletes everything with confirm", async () => {
  const p = await page(await context()); await p.goto(stamped.url);
  await p.evaluate(g => localStorage.setItem("tdqc:pages:v1", JSON.stringify({ g1: { created: Date.now(), people: g } })), GROUP);
  await p.goto(stamped.url + "#/data");
  const text = await p.textContent("main");
  assert(text.includes("Its code never sends your group anywhere") && text.includes("visit counter") && text.includes("Google's ad code runs on these pages"), "honest about the tool, the counter and the ads");
  assert((await p.textContent(".check")).includes("0123456"), "version");
  p.once("dialog", d => d.accept()); await p.click("text=Delete everything on this phone");
  eq(await pages(p), {}, "deleted"); eq(await p.locator("text=Delete everything on this phone").count(), 0, "button hidden when empty");
  await p.context().close();
});
await test("Demo: banner, nothing saved, finish card with a Start prompt, share link opens the real app", async () => {
  const p = await page(await context()); await p.goto(B + "demo.html");
  assert((await p.textContent(".demo-banner")).includes("Nothing is saved"), "banner");
  for (const b of await p.locator(".v-day .copy").all()) await b.click();
  await waitText(p, ".stat .v", "All done \u2713");
  assert(await p.locator(".finish").isVisible(), "finish card");
  eq(await p.locator(".finish a").getAttribute("href"), "./#/new", "start link");
  eq(await p.evaluate(() => localStorage.getItem("tdqc:pages:v1")), null, "nothing saved");
  await p.click("text=Copy link"); const link = await clip(p); assert(!link.includes("demo.html"), "link points at the app");
  noErrors(p); await p.context().close();
});
await test("Missing groups and special addresses show 'not on this phone'", async () => {
  const p = await page(await context());
  for (const r of ["p/nope", "p/__proto__", "edit/__proto__", "p/constructor", "edit/hasOwnProperty"]) {
    await p.goto(B + "#/" + r); await p.waitForTimeout(40); eq(await p.textContent("h1"), "This group isn't on this phone", r);
  }
  noErrors(p); await p.context().close();
});
await test("Corrupted storage never crashes any screen", async () => {
  for (const raw of ["{not json", "null", "123", "[1,2]", '{"a":{"created":1}}', '{"a":{"people":"x"}}', '{"a":{"people":[{"name":5,"reg":12345,"postcode":null}]}}', '{"__proto__":{"people":[]}}']) {
    const p = await page(await context()); await p.goto(B);
    await p.evaluate(r => localStorage.setItem("tdqc:pages:v1", r), raw);
    await p.evaluate(() => sessionStorage.setItem("tdqc:used:a", "{bad"));
    for (const route of ["", "#/p/a", "#/edit/a", "#/data", "#/new"]) { await p.goto(B + route); await p.waitForTimeout(30); }
    assert(!p.errors.length, `${raw}: ${p.errors[0]}`);
    await p.context().close();
  }
});
await test("Reduced motion: everything still works", async () => {
  const p = await page(await context({ reducedMotion: "reduce" })); await p.goto(B);
  await p.locator(".copy.hero").first().click(); await p.waitForFunction(() => document.querySelector(".try-msg").textContent.startsWith("Copied"));
  await p.locator(".mock-field").first().fill("1029384756");
  eq(await p.textContent(".try-msg"), "Pasted. Now tap the postcode above to copy it.", "works");
  await p.context().close();
});

// ---------- ad slots ----------
console.log("\nAd slots");
// ads.js with made-up ad unit IDs, as if the owner had created them in AdSense
const fakeAds = () => adsSrc.replace(/^(\s+"[a-z-]+": )"\d*",/gm, (_, k) => `${k}"1234567890",`);
// Pretend Google filled every ad: AdSense marks the <ins> and puts a creative inside it
const fillAds = p => p.evaluate(() => document.querySelectorAll("ins.adsbygoogle").forEach(i => { i.setAttribute("data-ad-status", "filled"); i.replaceChildren(Object.assign(document.createElement("div"), { className: "fake-creative" })); i.firstChild.setAttribute("data-h", "250"); }));
async function adsContext() {
  const ctx = await context();
  await ctx.route("**/ads.js*", r => r.fulfill({ contentType: "application/javascript", body: fakeAds() }));
  await ctx.addInitScript(() => { window.__pushes = 0; window.adsbygoogle = { push: () => { window.__pushes++; } }; });
  return ctx;
}
await test("An ad that doesn't load leaves no trace (ad blocker, nothing to show)", async () => {
  const p = await page(await context()); await seed(p, GROUP); // Google's loader is blocked in tests
  for (const r of ["", "#/new", "#/add", "#/p/g1", "#/data"]) {
    await p.goto(B + r); await p.waitForTimeout(30);
    eq(await p.locator(".ad-slot:visible, .ad-label:visible").count(), 0, `${r}: nothing visible`);
    const h = await p.locator(".ad-slot").evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
    assert(h.every(x => x === 0), `${r}: unfilled slots take no space (${h})`);
    // Google marks an ad it couldn't fill and sometimes gives it a height: it must still vanish
    await p.evaluate(() => document.querySelectorAll(".ad-slot").forEach(s => { s.setAttribute("data-filled", ""); const i = document.createElement("ins"); i.className = "adsbygoogle"; i.setAttribute("data-ad-status", "unfilled"); i.style.height = "280px"; s.append(i); }));
    const h2 = await p.locator(".ad-slot").evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
    assert(h2.every(x => x === 0), `${r}: unfilled ads with a height still take no space (${h2})`);
    // Google finished without filling and without saying "unfilled" (as before site approval): still hidden
    await p.evaluate(() => document.querySelectorAll(".ad-slot ins").forEach(i => { i.removeAttribute("data-ad-status"); i.setAttribute("data-adsbygoogle-status", "done"); }));
    const h3 = await p.locator(".ad-slot").evaluateAll(els => els.map(e => e.getBoundingClientRect().height));
    assert(h3.every(x => x === 0), `${r}: finished-but-empty ads take no space (${h3})`);
  }
  noErrors(p); await p.context().close();
});
await test("An ad box Google sizes but never fills collapses; it shows once filled", async () => {
  const p = await page(await adsContext()); await p.goto(B); await p.waitForTimeout(40);
  // what the screenshot showed: Google gives the box a height but no "filled" status
  await p.evaluate(() => document.querySelectorAll("ins.adsbygoogle").forEach(i => { i.style.height = "400px"; i.setAttribute("data-adsbygoogle-status", "done"); }));
  await p.waitForTimeout(30);
  const slot = p.locator(".v-home > .ad-slot");
  eq(await slot.evaluate(e => e.getBoundingClientRect().height), 0, "no space from a sized but empty box");
  assert(await slot.evaluate(e => e.getBoundingClientRect().width) > 300, "keeps its width so Google can still fill it");
  await p.evaluate(() => { const i = document.querySelector("ins.adsbygoogle"); i.setAttribute("data-ad-status", "filled"); i.removeAttribute("data-adsbygoogle-status"); });
  await p.waitForTimeout(30);
  assert(await slot.evaluate(e => e.classList.contains("is-live") && e.getBoundingClientRect().height > 300), "appears once filled, in its panel");
  noErrors(p); await p.context().close();
});
await test("Every slot gets a labelled AdSense unit, once; only the home screen of the tool has one", async () => {
  const p = await page(await adsContext()); await seed(p, GROUP);
  const expect = { "": ["home-end"], "#/new": [], "#/add": [], "#/edit/g1": [], "#/p/g1": [], "#/data": [] };
  for (const [r, names] of Object.entries(expect)) {
    await p.goto(B); await p.goto(B + r); await p.waitForTimeout(40);
    const got = await p.locator(".ad-slot[data-filled]").evaluateAll(els => els.map(e => [e.dataset.slot, e.querySelector(".ad-label")?.textContent, e.querySelector("ins.adsbygoogle")?.dataset.adClient, e.querySelector("ins.adsbygoogle")?.dataset.adSlot, e.querySelectorAll("ins").length]));
    eq(got, names.map(n => [n, "Advertisement", "ca-pub-2229524942259780", "1234567890", 1]), r || "home");
  }
  await p.goto(B + "#/new"); await p.waitForSelector(".v-create"); await p.click(".v-create .back"); await p.waitForSelector(".v-home");
  eq(await p.locator(".ad-slot[data-filled]").count(), 1, "filled after in-app navigation");
  assert(await p.evaluate(() => window.__pushes) >= 1, "AdSense asked to fill");
  await p.goto(B + "faq/"); await p.waitForTimeout(40);
  eq(await p.locator(".ad-slot[data-filled]").count(), 2, "faq slots filled");
  const sh = await page(await adsContext()); await sh.goto(B + "#/s/" + "x"); eq(await sh.locator(".ad-slot").count(), 0, "no ad on a broken or shared link screen");
  noErrors(p); await p.context().close(); await sh.context().close();
});
await test("No ads on the tool's working screens: setup, editing, ticket day, data, demo", async () => {
  const six = ["Alex", "Sam", "Jo", "Priya", "Dev", "Tom"].map((name, i) => ({ name, reg: ["1029384756", "5647382910", "3141592653", "1618033988", "2718281828", "1414213562"][i], postcode: "BS1 4DJ" }));
  const p = await page(await adsContext()); await seed(p, six);
  for (const r of ["#/new", "#/add", "#/edit/g1", "#/p/g1", "#/data"]) {
    await p.goto(B); await p.goto(B + r); await p.waitForTimeout(40);
    eq(await p.locator(".ad-slot").count(), 0, r);
  }
  await p.goto(B + "demo.html"); await p.waitForSelector(".v-day"); await p.waitForTimeout(40);
  eq(await p.locator(".ad-slot").count(), 0, "demo");
  noErrors(p); await p.context().close();
});

// ---------- security ----------
console.log("\nSecurity");
const PAYLOADS = ['<img src=x onerror="window.__pwned=1">', "<script>window.__pwned=1</script>", '"><svg onload=window.__pwned=1>', "javascript:window.__pwned=1"];
await test("Malicious names and postcodes in saved groups never execute (every screen)", async () => {
  const p = await page(await context()); await p.goto(B);
  const store = Object.fromEntries(PAYLOADS.map((x, i) => [`k${i}`, { created: Date.now() - i, people: [{ name: x, reg: "123", postcode: x.slice(0, 12) }] }]));
  await p.evaluate(s => localStorage.setItem("tdqc:pages:v1", JSON.stringify(s)), store);
  for (const r of ["", "#/data", ...Object.keys(store).flatMap(k => [`#/p/${k}`, `#/edit/${k}`])]) {
    await p.goto(B + r); await p.waitForTimeout(30);
    if (r.startsWith("#/p/")) await p.click("text=What's in the link?");
    assert(!(await p.evaluate(() => window.__pwned)), `executed on ${r || "home"}`);
  }
  await p.context().close();
});
await test("Malicious share links and pasted chat text never execute", async () => {
  const ctx = await context({ hook: true }); const p = await page(ctx); await p.goto(B);
  const codes = await p.evaluate(pl => pl.map(x => __t.encodeShare({ people: [{ name: x.replace(/ /g, ""), reg: "1", postcode: "LS1 5DL" }] })), PAYLOADS);
  codes.push(Buffer.from(JSON.stringify({ t: PAYLOADS[0], p: [[PAYLOADS[0], "1", PAYLOADS[2]]] })).toString("base64url"));
  for (const code of codes) { await p.goto(B + "#/s/" + code); await p.waitForTimeout(50); assert(!(await p.evaluate(() => window.__pwned)), "link executed"); }
  await p.goto(B + "#/new"); await p.fill("textarea", PAYLOADS.map(x => `${x} 2718281828 SW1A 1AA`).join("\n"));
  await p.click(".v-create > button.btn-primary"); await p.waitForSelector(".v-edit"); // the review step shows the parsed names
  await p.waitForTimeout(50); assert(!(await p.evaluate(() => window.__pwned)), "paste executed");
  await ctx.close();
});
await test("No CSP violations on any screen; the only outside request is Google's ad loader", async () => {
  const ctx = await context(); const p = await page(ctx); const outbound = [];
  p.on("request", r => { if (!r.url().startsWith(B) && !r.url().startsWith("data:")) outbound.push(r.url()); });
  await p.goto(B); await p.locator(".copy.hero").first().click(); await p.locator(".mock-field").first().fill("1029384756");
  await p.goto(B + "#/new"); await p.fill("textarea", "Alex 1029384756 BS1 4DJ\nPriya 1618033988"); await p.click(".v-create > button.btn-primary");
  await p.locator('input[placeholder="e.g. BS1 4DJ"]').nth(1).fill("E1 6AN"); await p.click("text=Save group"); await p.waitForSelector(".v-day");
  await p.locator(".v-day .copy").first().click(); await p.click("text=What's in the link?"); await p.click(".share .btn-primary");
  const link = await clip(p); await p.goto(link); await p.goto(B + "#/data"); await p.goto(B + "#/s/broken"); await p.goto(B + "demo.html"); await p.goto(B + "faq/");
  const strange = outbound.filter(u => !ADS_HOST.test(u));
  assert(!strange.length, `unexpected requests: ${strange.join(", ")}`);
  assert(outbound.length > 0, "the AdSense loader should be requested");
  // the policy still blocks what doesn't affect ads
  const r = await p.evaluate(async () => {
    const out = {};
    out.object = await new Promise(res => { const o = document.createElement("object"); o.data = "/ads.txt"; o.onload = () => res("loaded"); o.onerror = () => res("blocked"); document.body.append(o); setTimeout(() => res("blocked"), 500); });
    out.base = (() => { const b = document.createElement("base"); b.href = "https://example.com/"; document.head.append(b); const a = document.createElement("a"); a.href = "x"; const v = a.href.startsWith("https://example.com/") ? "applied" : "blocked"; b.remove(); return v; })();
    return out;
  });
  eq(r, { object: "blocked", base: "blocked" }, "probes");
  assert(!p.errors.length, p.errors[0]);
  await ctx.close();
  const q = await page(await context()); // fresh page: the app itself must cause zero CSP reports
  await q.goto(B); await q.goto(B + "#/new"); await q.goto(B + "#/data"); await q.goto(B + "demo.html");
  for (const b of await q.locator(".v-day .copy").all()) await b.click();
  assert(!q.csp.filter(m => !/object|base/i.test(m)).length, q.csp[0]); await q.context().close();
});
await test("Every button and link has an accessible name", async () => {
  const p = await page(await context()); await seed(p, GROUP);
  for (const r of ["", "#/new", "#/p/g1", "#/edit/g1", "#/data"]) {
    await p.goto(B + r); await p.waitForTimeout(30);
    const unnamed = await p.evaluate(() => [...document.querySelectorAll("button, a")].filter(e => !(e.getAttribute("aria-label") || e.textContent).trim()).map(e => e.outerHTML.slice(0, 80)));
    assert(!unnamed.length, `${r}: ${unnamed[0]}`);
  }
  await p.context().close();
});

await browser.close();
tool.server.close(); stamped.server.close();
console.log(failed ? `\n${failed} failed, ${passed} passed\n` : `\nAll ${passed} tests passed\n`);
process.exit(failed ? 1 : 0);
