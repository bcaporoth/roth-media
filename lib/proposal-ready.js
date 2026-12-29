// The ready-made proposals (2026-12-23, Brandon: "I don't want to have to
// continuously change the proposal every single time. I have a few different
// proposals, and then the clients can let me know which ones they want.").
// The layout is his Wetlands Brewery and Croft Lumber docs without the custom
// middle (video ideas, month by month plan); those go out as the shoot plan
// after they book. The words are copied into each proposal when it is made,
// so changing them here never changes one that is already out.
// Prices and "what you get" come from the price list (lib/quotes.js).
// Shared by the browser and the server: no database code in here.

import { UPKEEP, UPKEEP_AFTER } from "./agreements";
import { WEBSITE_EXTRA, cleanLine, money } from "./quotes";

// "Book it together" ($850) is for people who plan ahead: one signature, one
// bill, paid up front, with the event at least this many days out. Bought
// separately, an event is its own price.
export const BUNDLE_DAYS = 30;

const VIDEOS = "Vertical videos for Instagram and Facebook, about 15 to 40 seconds each. Some have you or your team talking to the camera, some are just footage with music and a line of text. I edit them all and add captions, so they're ready to post.";
const PHOTOS = "Your people, your place and what you sell. Post them, print them or use them on your website.";
const PLAN = "Once you're booked, I put together video ideas for your business and we pick the best ones. If someone's talking on camera, I send a short script a few days before, and you can swap out anything you don't like. Nobody has to memorize anything.";
const WHEN = "Usually within a week, two at the most. It all goes into your own private gallery.";
const DAY_TABLE = `| Time | What we're doing |
| Before we start | I get there early and set up the lights, cameras and mics, so we're ready when you are |
| First 15 minutes | A quick chat about the day and who's on camera |
| Most of the day | The talking videos, a couple of takes each, then your work, your products and your space |
| Along the way | Photos |
| Last 10 minutes | Your story: why you started this |`;
const EVENT_GET = `- **2 or 3 short videos.** Usually a quick "here's what you missed" recap, plus one or two of the best moments.
- **Edited photos.** The people, the room and the details.`;
const EVENT_NEED = `- The event date, so it's on my calendar
- The schedule at least 48 hours before, with any moments I can't miss
- Anywhere cameras aren't allowed, or anyone who shouldn't be filmed`;
const DAY_NEED = `- Look over the scripts once I send them
- Have one or two people ready to be on camera
- Pick a good time of day, and have the place tidy`;

// How they get the site changed later (2026-12-25), said once in plain words
// before they sign. The button for it is on their client page (components/WebsiteAsk.js).
const SITE_CHANGES = "**Need something changed later?** Send it to me and I'll handle it. One round of changes a month is included in your upkeep.";

export const READY = [
  {
    id: "content-day", label: "Content day", event: false,
    words: `## One content day
I come to you for one day, about 2 to 3 hours, with the plan already done. You get about a month of posts, 2 or 3 a week, without picking up a camera.

### What you get
- **6 to 8 short videos.** ${VIDEOS}
- **20 to 25 edited photos.** ${PHOTOS}

### The plan
${PLAN}

### How the day goes
${DAY_TABLE}

### All I need from you
${DAY_NEED}

### When you'll get it
${WHEN}`,
  },
  {
    id: "event", label: "Event", event: true,
    words: `## Your event, covered
You run the event and I film it, start to finish. You don't have to think about the camera.

### What you get
${EVENT_GET}

### How it goes
| Time | What we're doing |
| Before | You send me the schedule, and we agree on the moments that matter most |
| The day | I get there early, stay out of the way, and film and photograph the whole thing |
| After | I edit everything, so it's ready to post |

### All I need from you
${EVENT_NEED}

### When you'll get it
${WHEN}`,
  },
  {
    id: "day-event", label: "Content day + event", event: true, bundle: true,
    words: `## A content day and an event
Two visits: one planned day of content, and one of your events. Book and pay for both now, with your event at least a month (${BUNDLE_DAYS} days) out. Added later, an event is its regular price.

### What you get from the content day
I come to you for about 2 to 3 hours, with the plan already done.
- **6 to 8 short videos.** ${VIDEOS}
- **20 to 25 edited photos.** ${PHOTOS}

### What you get from the event
You run the event and I film it, start to finish.
${EVENT_GET}

### The plan
${PLAN}

### How the content day goes
${DAY_TABLE}

### All I need from you
${DAY_NEED}
${EVENT_NEED}

### When you'll get it
${WHEN} Each visit is delivered on its own.`,
  },
  // 2026-12-24, Brandon: "I'll be able to click it on the proposal side and
  // have it follow the same process as everything else". `off`: not ticked on
  // a new proposal until he taps it.
  {
    id: "website", label: "Website", event: false, off: true,
    words: `## Your website, built for you
You tell me about your business, and I design and build the site. You don't have to touch any of the technical stuff.

### What you get
- **The finished build.** Your website, designed and put together for you, made to look right on a phone and a computer.
- **Your business, front and center.** Who you are, what you do, where you are, and how people reach you.

### How it goes
1. We talk through your business and what the site needs to do
2. I build it
3. You look it over
4. It's done

### All I need from you
- Your logo and any photos you want on it
- Your hours, services, prices and contact info

### After it's built
Upkeep is $${UPKEEP} a month. It keeps the site running. Pay by card and it starts by itself ${UPKEEP_AFTER} days later, on the same card. Stop any time.

${SITE_CHANGES}`,
  },
];
export const readyById = (id) => READY.find((r) => r.id === id) || null;

// Extras for one client (2026-12-23, Brandon: "I put in an extra who what where
// when why video... or 20 extra photos or an extra 2 hrs"). They become lines
// on every choice, so they land in the proposal, the agreement's "What you
// get" and the bill by themselves. No price = included at no charge.
export const EXTRA_IDEAS = [WEBSITE_EXTRA, "A who, what, when, where, why video", "20 extra photos", "2 extra hours"];
export const cleanExtras = (list) => (Array.isArray(list) ? list : []).slice(0, 10)
  .map((x) => ({ name: String(x?.name || "").trim().slice(0, 120), price: Math.min(20000, Math.max(0, Math.round(Number(x?.price) || 0))) }))
  .filter((x) => x.name);
const extraLine = (x) => cleanLine({ block: "extra", name: x.name, note: (x.price ? `Extra, ${money(x.price)}` : "Included at no extra charge") + (x.name === WEBSITE_EXTRA ? `. Then $${UPKEEP} a month for upkeep, starting ${UPKEEP_AFTER} days after you pay` : ""), unit: "job", qty: 1, flat: x.price });

// The picked proposals → options for a stored quote. Priced from the list,
// never from the browser.
export function readyOptions(ids, blocks, extras = []) {
  return READY.filter((r) => (ids || []).includes(r.id)).map((r) => {
    const b = blocks.find((x) => x.id === r.id);
    if (!b) return null;
    return { label: r.label, ready: r.id, words: r.id !== "website" && cleanExtras(extras).some((x) => x.name === WEBSITE_EXTRA) ? `${r.words}\n\n### After your website is built\n${SITE_CHANGES}` : r.words, lines: [cleanLine({ block: b.id, name: b.name, note: b.note, unit: b.unit, qty: 1, shoot: b.shoot, edit: b.edit, flat: b.flat }), ...cleanExtras(extras).filter((x) => r.id !== "website" || x.name !== WEBSITE_EXTRA).map(extraLine)] };
  }).filter(Boolean);
}

// ── Dates ─────────────────────────────────────────────────────────────
// "2027-01-16", always the day in New York.
export const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || "")) && !Number.isNaN(Date.parse(`${s}T12:00:00Z`)) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s;
export const todayNY = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
export const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const daysOut = (iso, today = todayNY()) => Math.round((Date.parse(`${iso}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000);
export const longDate = (iso) => (isDay(iso) ? new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) : "");

// Why this event date won't work for this proposal, or "" when it does.
export function eventProblem(readyId, iso, today = todayNY()) {
  const r = readyById(readyId);
  if (!r?.event) return "";
  if (!isDay(iso)) return "Add the date of your event";
  const n = daysOut(iso, today);
  if (n < 0) return "That date has already passed";
  if (n > 730) return "Pick a date within the next two years";
  if (r.bundle && n < BUNDLE_DAYS) return `The two together need your event at least ${BUNDLE_DAYS} days out. Go back and pick the event or the content day on its own, or text Brandon at 845-549-4425.`;
  return "";
}

// The date words for the agreement, the bill and Studio.
export function readyWhen(readyId, { day = "", event = "" } = {}) {
  const r = readyById(readyId);
  if (r?.id === "website") return ""; // no shoot day
  const d = longDate(day), e = longDate(event);
  if (!r?.event) return d;
  if (!r.bundle) return e;
  return d ? `${d} (content day) and ${e} (event)` : `${e} (event), with the content day on a date we set together`;
}

// Notes for one job, put into the agreement they sign, right before "The
// shoot day" (or "Paying", when it is only a website). The standard words stay the same for everyone.
export function withJobNotes(text, notes) {
  const lines = String(notes || "").split("\n").map((l) => l.trim().replace(/^(#+|[-•*])\s*/, "")).filter(Boolean);
  if (!lines.length) return text;
  const part = `## Notes for this job\n${lines.map((l) => `- ${l}`).join("\n")}\n\n`;
  const at = text.search(/^## (The shoot day|Paying)$/m);
  return at < 0 ? `${text}\n\n${part.trim()}` : text.slice(0, at) + part + text.slice(at);
}
