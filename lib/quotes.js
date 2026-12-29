// Quote-first business work (2026-11-15, Brandon's decision).
// Business + event clients answer four questions (components/BusinessAsk.js),
// Brandon builds three options in Studio → Billing → Quotes from building
// blocks, and the client picks one, signs and pays at /q/<token>.
//
// Price = time × the hourly rate (shooting AND editing) + flat-fee extras.
// Shared by the browser and the server — no database code in here.

import { stepText } from "./proposal";
import { UPKEEP, UPKEEP_AFTER } from "./agreements";

export const DEFAULT_RATE = 125; // dollars an hour, shooting and editing (Brandon, 2026-11-15)
export const WEBSITE_EXTRA = "A website built for you"; // the website, added onto another proposal
export const QUOTE_DAYS = 30; // a quote is good for 30 days, same as agreements (Brandon, 2026-12-23; was 10)

// Building blocks. A time block carries its usual minutes per one (shoot =
// on site, edit = at the desk) and is priced at the hourly rate; a flat block
// is a set dollar amount each. Brandon changes them in the Command Center and
// every new quote uses his numbers.
//
// 2026-11-30, Brandon set the list himself (the earlier minutes were Claude's
// guesses and made odd prices like $281.25): by the hour $125, half day $450,
// full day $850, reel $100, short film $225, 10 to 25 photos $200; anything
// longer than a short film is a half day or full day. Day rates cover time
// on site and gear only; reels, films and photos are priced on top. The
// client portal's "Services & prices" tab reads this same list.
//
// 2026-11-30 (later), Brandon: "simplify this into just three things and then
// the add-ons." The three SESSIONS are his own numbers added up, time on site
// plus the finished pieces that fit in it:
//   One Hour  = $125 + 2 reels                 = $325
//   Half Day  = $450 + 5 reels                 = $950
//   Full Day  = $850 + 1 short film + 5 reels  = $1,575
// The name says what is in it, because a quote line shows only the name. If
// what a client adds won't fit in the time, an extra hour ("Time on site") is
// $125, set by Brandon in the quote. (The two "filming only" day blocks were
// cut on 2026-12-04; see below.)
export const DEFAULT_BLOCKS = [
  // 2026-12-21, Brandon's set packages, the same for every client: a content
  // day is $450, an event is $600, and both booked together are $850 (one
  // price, not a monthly plan) when the event is known about a month ahead.
  { id: "content-day", name: "Content day", unit: "job", shoot: 0, edit: 0, flat: 450, note: "2 to 3 hours on site with the plan already done · 6 to 8 reels · 20 to 25 edited photos" },
  { id: "event", name: "Event coverage", unit: "job", shoot: 0, edit: 0, flat: 600, note: "Your event, filmed and photographed start to finish" },
  { id: "day-event", name: "Content day + event", unit: "job", shoot: 0, edit: 0, flat: 850, note: "One content day (6 to 8 reels, 20 to 25 edited photos) and one event, paid together on one bill. The event is at least a month out. Added later, an event is its regular price." },
  // 2026-12-04, Brandon: "small project, big project. Small projects are
  // 450. Big projects are 1,100." The three sessions above are gone. A big
  // project is an event like Tioga Downs: 2 cameras, more angles, mics and
  // lighting; highlight content from the day, 15+ reels, 1 to 3 long videos,
  // 75+ photos (his words).
  { id: "project-small", name: "Small project: up to 4 hours on site, 1 camera and a mic, 5+ reels, 25+ photos", unit: "session", shoot: 0, edit: 0, flat: 450, note: "Up to 4 hours on site · 1 camera and a mic · 5+ reels · 25+ photos" },
  { id: "project-big", name: "Big project: up to 8 hours on site, 2 cameras, mics and lighting, 15+ reels, 1 to 3 long videos, 75+ photos", unit: "session", shoot: 0, edit: 0, flat: 1100, note: "Up to 8 hours on site · 2 cameras, more angles, mics and lighting · 15+ reels · 1 to 3 long videos · 75+ photos" },
  // 2026-12-04 (evening), Brandon cut his own buttons way down: "Weave the
  // time on site into the projects, and then get rid of this half-day /
  // full-day nonsense. You can also get rid of photos and videos... Get rid
  // of that one for right now, the raw footage." So the two filming-only
  // days, Reel, Short film, Edited photos and All the raw footage are gone
  // from the list (quotes already sent keep their own lines). Time on site
  // sits with the projects now.
  { id: "coverage", name: "Time on site", unit: "hour", shoot: 60, edit: 0, flat: 0, note: "B-roll, the space, the work, the people" },
  // 2026-12-03, Brandon: "add drone stuff, like drone real estate drone video
  // for 175." One flat price; on the client's list it is an add-on.
  // 2026-12-04: "You can also change it to drone photo video." Photos and video, same $175.
  { id: "drone", name: "Drone photos and video", unit: "job", shoot: 0, edit: 0, flat: 175, note: "Real estate and property, photos and video from the air. Weather permitting." },
  // 2026-12-04, real estate went through a few rounds the same day and ended
  // at six buttons. Brandon: "Now we clearly have too many options inside
  // the real estate, so simplify beaucoup." Three buttons, all his numbers:
  // "Independent drone video: 175. Independent house video: 175." and "a
  // $300 project for everything." No small house / big house split.
  // Later the same evening: "Set the inside of the house to 225 then, if they
  // want the whole property, you can add up the two and then deduct, I don't
  // know, $25 or $50." 175 + 225 = 400, less $50 = $350 (Claude picked the
  // $50; it is a round number he had used before).
  { id: "homevideo", name: "Inside the house: video, photos, or both", unit: "job", shoot: 0, edit: 0, flat: 225, note: "Video, photos, or both, of the inside of the home." },
  // "This should really be called the whole property." (2026-12-04)
  // 2026-12-16, Brandon, quoting a client: "in the real estate area, the whole
  // property is worth $300." Set as its price, not a discount (no % off ever).
  { id: "house-all", name: "The whole property: drone, plus video and photos inside", unit: "job", shoot: 0, edit: 0, flat: 300, note: "The drone photos and video, plus video and photos inside the home." },
  { id: "headshots", name: "Team headshots", unit: "person", shoot: 0, edit: 0, flat: 0, note: "Set your price" },
  { id: "lighting", name: "Extra lighting", unit: "setup", shoot: 0, edit: 0, flat: 0, note: "Set your price" },
  { id: "mics", name: "Extra mics", unit: "setup", shoot: 0, edit: 0, flat: 0, note: "Set your price" },
  { id: "second", name: "Second shooter", unit: "day", shoot: 0, edit: 0, flat: 0, note: "Set your price" },
  { id: "rush", name: "Rush delivery", unit: "job", shoot: 0, edit: 0, flat: 250, note: "In one week" },
  // 2026-11-30 (later), Brandon: ads are $225 per project and that is paid
  // each month; the client pays Facebook for the ad budget on top. The
  // website came down from $2,000 to $900; the $50 a month upkeep stays.
  { id: "ads", name: "Facebook ads + lead generation", unit: "job", shoot: 0, edit: 0, flat: 225, note: "Per project, each month. The ad budget is extra: you pay Facebook for that directly." },
  // 2026-12-04, Brandon: "add ads and website content posting to their
  // media. They just let me have access to their Facebook, and then I put all
  // their content inside of their calendar where it needs to go and post it
  // for them. Make it 225." Paid each month, like ads.
  { id: "posting", name: "Posting your content", unit: "job", shoot: 0, edit: 0, flat: 225, note: "You give me access to your Facebook. I put your content on your calendar and post it for you." },
  // 2026-12-07, Brandon, billing a client from Quick bill: "there's nowhere
  // to put in consistently running their website, maintenance-wise... put
  // website upkeep on there for $225." Paid each month, like ads and posting.
  // What it covers is from the Website Upkeep Agreement (lib/agreements.js).
  { id: "upkeep", name: "Website upkeep", unit: "job", shoot: 0, edit: 0, flat: 50, note: "Keeping your website running, each month. One round of changes a month." },
  // Same day: "change the price of your website being built to $2,000" and
  // the upkeep in its note up from $50. He first said $250 there, then
  // settled it: "Keep it to 225", the same as the Website upkeep button.
  // 2026-12-10, Brandon: "take that 2g price off the table. I need workable
  // numbers for my people I work with, not jaw dropping numbers." Back to
  // his Nov 30 numbers: $900, then $50 a month. Website upkeep above follows.
  // 2026-12-20, Brandon: $450 to build it, then $50 a month, for everyone.
  { id: "website", name: "A website built from your content", unit: "site", shoot: 0, edit: 0, flat: 450, note: `The finished build. Then $${UPKEEP} a month for upkeep, starting ${UPKEEP_AFTER} days after you pay.` },
];

// Does this option include building a website? "only" when nothing else is in
// it, "with" when it comes along with other work, "" when there is none. It
// picks the agreement they sign (lib/agreements.js). Upkeep is not a build.
const isSite = (l) => l.block === "website" || (l.block === "extra" && l.name === WEBSITE_EXTRA);
export function siteKind(o) {
  const lines = o?.lines || [];
  if (o?.ready === "website") return "only";
  if (!lines.some(isSite)) return "";
  return lines.every((l) => isSite(l) || l.block === "upkeep") ? "only" : "with";
}

// 2026-12-04, Brandon about his own price buttons: "Can you at least
// organize these now a little bit for me?" The same groups show in the quote
// form, Quick bill and Your prices. A price he adds himself lands in Extras.
export const BLOCK_GROUPS = [
  ["Packages", ["content-day", "event", "day-event"]],
  ["Projects", ["project-small", "project-big", "coverage"]],
  ["Real estate", ["drone", "homevideo", "house-all"]],
  ["Each month", ["ads", "posting", "upkeep"]],
];
export function groupBlocks(blocks = []) {
  const used = new Set();
  const groups = BLOCK_GROUPS.map(([title, ids]) => {
    const rows = ids.map((id) => blocks.find((b) => b.id === id)).filter(Boolean);
    rows.forEach((b) => used.add(b.id));
    return { title, rows };
  });
  groups.push({ title: "Extras", rows: blocks.filter((b) => !used.has(b.id)) });
  return groups.filter((g) => g.rows.length);
}

// The four questions on the public form. `key` is what's stored.
export const ASK = {
  // 2026-11-30: the first four are the site's theme (more people in, more
  // sales, keep customers, reach more people). Stored as plain text on the lead.
  goals: [
    "Bring more people through the door",
    "Make more sales",
    "Keep my customers coming back",
    "Reach more people nearby",
    "Launch something new",
    "Cover an event",
    "Fill a job opening",
    "Look legit online",
    "Something else",
  ],
  where: ["Instagram & Facebook", "TikTok", "My website", "Paid ads", "Not sure yet"],
  often: ["A one-time shoot", "Come back every month", "Not sure yet"],
  budget: ["Under $500", "$500 – $1,000", "$1,000 – $2,500", "$2,500 and up", "Not sure yet"],
};

const num = (v, max = 100000) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0;
};

// One line on an option: a block, how many, and its minutes / flat price
// (copied from the block so a later block change never moves a sent quote).
export function cleanLine(l = {}) {
  return {
    block: String(l.block || "").slice(0, 40),
    // 160, not 80: "Big project: up to 8 hours on site, 2 cameras…" is 106
    // letters and was being cut off in the quote and the agreement.
    name: String(l.name || "").trim().slice(0, 160) || "Item",
    // What they get, in a few words (the price's own note, or his words for
    // this one quote). Shown under the line in the cart and on the quote.
    note: String(l.note || "").trim().slice(0, 200),
    unit: String(l.unit || "").slice(0, 30),
    qty: Math.round(num(l.qty, 500) * 100) / 100,
    shoot: Math.round(num(l.shoot, 6000)),
    edit: Math.round(num(l.edit, 6000)),
    flat: Math.round(num(l.flat, 50000)),
  };
}

export function cleanOption(o = {}, i = 0) {
  return {
    label: String(o.label || "").trim().slice(0, 40) || ["Simple", "Recommended", "Everything"][i] || `Option ${i + 1}`,
    lines: (Array.isArray(o.lines) ? o.lines : []).slice(0, 30).map(cleanLine).filter((l) => l.qty > 0),
    // A ready-made proposal (lib/proposal-ready.js): which one, and its words.
    ...(o.ready ? { ready: String(o.ready).slice(0, 40), words: String(o.words || "").slice(0, 8000) } : {}),
  };
}

// Round to the nearest $5 so quotes read like prices, not math.
const round5 = (n) => Math.round(n / 5) * 5;

export function optionTotals(option, rate = DEFAULT_RATE) {
  let shoot = 0, edit = 0, flat = 0;
  for (const l of option?.lines || []) {
    shoot += l.qty * l.shoot;
    edit += l.qty * l.edit;
    flat += l.qty * l.flat;
  }
  const time = ((shoot + edit) / 60) * rate;
  return { shootMin: Math.round(shoot), editMin: Math.round(edit), flat, total: round5(time) + Math.round(flat) };
}

// Money taken off a quote. The gift cards and friend codes that made these are
// gone (2026-12-22); this only keeps an older quote that carries one reading right.
export function cleanCredit(c) {
  if (!c || typeof c !== "object") return null;
  const amount = Math.round(num(c.amount, 5000));
  if (!amount) return null;
  return {
    amount,
    kind: ["gift", "referral", "thanks"].includes(c.kind) ? c.kind : "other",
    label: String(c.label || "").trim().slice(0, 60) || "Credit",
    code: String(c.code || "").trim().toUpperCase().slice(0, 40),
  };
}

// What the client actually pays for one option: the list price less the
// quote's credit. `list` is the price before, `off` what came off.
export function quoteTotals(option, quote = {}) {
  const t = optionTotals(option, quote.rate);
  const off = Math.min(Number(quote.credit?.amount) || 0, t.total);
  return { ...t, list: t.total, off, total: t.total - off };
}

// "about 2½ hours" / "about 45 minutes"
export function aboutTime(min) {
  if (!min) return "";
  if (min < 60) return `about ${Math.round(min / 5) * 5} minutes`;
  const half = Math.round(min / 30) / 2;
  const whole = Math.floor(half);
  const frac = half - whole ? "½" : "";
  return `about ${whole}${frac} hour${half > 1 ? "s" : ""}`;
}

// What the client reads for one line: "3 interviews", "2 sets of 10 edited photos".
export function lineLabel(l) {
  const q = l.qty;
  const n = Number.isInteger(q) ? String(q) : String(q).replace(/\.5$/, "½").replace(/^0½$/, "½");
  if (l.unit === "session") return q === 1 ? l.name : `${n} × ${l.name}`;
  if (l.block === "coverage") return `${n} hour${q === 1 ? "" : "s"} of filming on site`;
  if (l.block === "photos") return `${Math.round(q * 10)} edited photos`; // older quotes: sets of 10
  if (l.block === "photoset") return q === 1 ? "10 to 25 edited photos" : `${n} sets of 10 to 25 edited photos`;
  if (l.block === "headshots") return `Team headshots for ${n} ${q === 1 ? "person" : "people"}`;
  if (q === 1 && (l.unit === "job" || l.unit === "site" || l.unit === "setup" || l.unit === "day")) return l.name;
  // "2 drone photos and videos" reads wrong: a long name keeps its words.
  if (q !== 1 && /\band\b|[:,]/.test(l.name)) return `${n} × ${l.name}`;
  const plural = (s) => (q === 1 ? s : /s$/.test(s) ? s : `${s}s`);
  return `${n} ${plural(l.name.charAt(0).toLowerCase() + l.name.slice(1))}`;
}

// 2026-12-04, Brandon: "When I add stuff into the cart, I want there to be a
// little informational on what they're getting, so they have an
// understanding of what they're getting. Then they sign off on an agreement."
// A line is shown as a short title with the "what you get" words under it.
// A name like "Small project: up to 4 hours…" already carries its details
// after the colon; those are used when the line has no note of its own.
export function lineInfo(l) {
  const label = lineLabel(l);
  const i = label.indexOf(":");
  const rest = i > 0 ? label.slice(i + 1).trim() : "";
  const info = String(l.note || "").trim() || (rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : "");
  return { title: i > 0 ? label.slice(0, i).trim() : label, info };
}
// What a bill spells out under each package (2026-12-25, Brandon: "even more in
// depth... with the exact hours and delivered content"). Same promises as the
// ready-made proposals (lib/proposal-ready.js); change both together.
const DELIVERED = "Delivered to your own private online gallery, usually within a week, two at the most";
const DAY = ["2 to 3 hours on site. I get there early to set up, so that doesn't use up your time", "6 to 8 vertical videos, about 15 to 40 seconds each, edited with captions and ready to post", "20 to 25 edited photos of your people, your place and what you sell", "Video ideas and short scripts planned with you before the day"];
const EVENT = ["Your event filmed and photographed, start to finish", "2 or 3 short edited videos: usually a recap, plus one or two of the best moments", "Edited photos of the people, the room and the details"];
const BILL_DETAILS = {
  "content-day": [...DAY, DELIVERED],
  event: [...EVENT, DELIVERED],
  "day-event": [...DAY.map((t) => `Content day: ${t}`), ...EVENT.map((t) => `Event: ${t}`), DELIVERED],
  website: ["Designed and put together for you, made to look right on a phone and a computer", "Who you are, what you do, where you are and how people reach you", "You look it over before it's finished"],
};
// Does this work need a day on the calendar? Then its bill always says when.
const SHOOTS = new Set(["content-day", "event", "day-event", "project-small", "project-big", "coverage", "drone", "homevideo", "house-all", "headshots"]);
export const needsShoot = (lines) => (lines || []).some((l) => SHOOTS.has(l.block));
// One line on a bill: its name and what they get. A price whose note Brandon
// changed says his note instead.
export function billLine(l) {
  const site = isSite(l);
  if (l.block === "extra" && !site) return { name: lineLabel(l), details: [] };
  const { title, info } = lineInfo(l);
  const usual = DEFAULT_BLOCKS.find((b) => b.id === l.block);
  if (site && l.block === "extra") return { name: title, details: BILL_DETAILS.website };
  if (BILL_DETAILS[l.block] && (!l.note || l.note === usual?.note)) return { name: title, details: BILL_DETAILS[l.block] };
  return { name: title, details: /set your price/i.test(info) ? [] : info.split(/ Then \$/)[0].split(" · ").filter(Boolean) };
}
// What an option is called on a bill or a receipt. With one choice there is no
// real label, so it is named for what is in it: "Content day + event".
export const packageName = (o) => (o?.label && !/^your (package|quote)$/i.test(o.label) ? o.label : (o?.lines || []).map((l) => lineInfo(l).title).join(" + ")) || "Your project";
// The same line as one sentence for the agreement they sign.
export function lineFull(l) {
  const label = lineLabel(l);
  const note = String(l.note || "").trim();
  return label.includes(":") || !note ? label : `${label}: ${note}`;
}

export const money = (n) => `$${Math.round(Number(n) || 0).toLocaleString("en-US")}`;

// Where one stands, in words for Studio: "Step 3 of 4 · Waiting on their check".
export function quoteStage(q) {
  if (q.status === "paid") return { key: "paid", label: `${stepText(4)} · Paid ${money(q.paid || 0)}` };
  if (q.status === "signed") return q.payBy === "check" ? { key: "check", label: `${stepText(3)} · Waiting on their check` } : { key: "signed", label: `${stepText(3)} · Signed, not paid yet` };
  if (q.status === "void") return { key: "void", label: "Voided" };
  if (quoteExpired(q)) return { key: "expired", label: "Expired" };
  const left = q.sentAt ? Math.max(0, Math.ceil((quoteExpiry(q).getTime() - Date.now()) / 86400000)) : null;
  return { key: "sent", label: `${stepText(1)} · ${q.viewedAt ? "Opened, not signed yet" : "Not opened yet"}${left === null ? "" : ` · ${left} day${left === 1 ? "" : "s"} left`}` };
}

export const quoteExpiry = (q) => (q?.sentAt ? new Date(new Date(q.sentAt).getTime() + QUOTE_DAYS * 86400000) : null);
export const quoteExpired = (q, now = Date.now()) => {
  if (!q || q.status === "paid" || q.status === "signed") return false;
  const d = quoteExpiry(q);
  return !!d && d.getTime() < now;
};

// The words for the text / email Brandon sends with the link. Plain and
// functional; he edits them in his own Messages or Mail before sending.
export function quoteSendCopy(q, url) {
  const first = String(q.name || "").trim().split(/\s+/)[0] || "there";
  return {
    subject: `Your proposal from Roth Media${q.business ? ` — ${q.business}` : ""}`,
    body: `Hi ${first},\n\nHere's your proposal${q.business ? ` for ${q.business}` : ""}. It's one link with four short steps:\n\n1. Read the proposal\n2. Sign the agreement\n3. Pay by card or check\n4. You're booked\n\n${url}\n\nIt's good for ${QUOTE_DAYS} days. Questions? Text me at 845-549-4425.\n\nBrandon Roth\nReach me at brandon@rothventures.co`,
    sms: `Hey ${first}, it's Brandon. Here's your proposal. Read it, sign, and pay by card or check, all from this one link: ${url}`,
  };
}
