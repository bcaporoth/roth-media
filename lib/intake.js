// Intake forms + orientation-call sheets. Both live in the `submissions`
// table so nothing new has to be created in Supabase:
//   kind "intake_sent" — Brandon tapped "Send intake link" (placeholder; no answers yet)
//   kind "intake"      — the client's answers (fields = [[question, answer]])
//   kind "call"        — Brandon's call sheet (fields = answers, utm = { type, checks, call_date })
// Shared by the public /intake page, Studio → Clients, and the forms API.

import { addonNames, addonMenu } from "./packages";

export const SITE = "https://rothmediaco.com";

// Add-on lists (names for the call sheet, names + prices for the intake hint)
// come from lib/packages.js so the menu is the one source of truth.

export const TYPES = [
  { id: "wedding", label: "Wedding" },
  { id: "engagement", label: "Engagement" },
  { id: "family", label: "Family / portraits" },
  { id: "business", label: "Business" },
  // 2026-12-16, Brandon: a real estate agent (Nichol Clark) was shown wedding
  // and portrait questions. Agents get their own listing questions.
  { id: "realestate", label: "Real estate" },
];
export const TYPE_LABEL = Object.fromEntries(TYPES.map((t) => [t.id, t.label]));
export const typeOf = (t) => (TYPE_LABEL[t] ? t : "wedding");
// The type if it is a real one, else "" (nothing known yet: no wedding guess).
export const knownType = (t) => (TYPE_LABEL[t] ? t : "");

// What the client fills in. Each: { q, hint?, long? (textarea), opt? (optional) }.
// What a business can ask for, no prices (2026-11-24). Step 1 and the shoot
// questions both use it; Brandon builds the quote from what they tap.
export const INTERESTS = [
    "Short videos (reels)", "Photos", "Headshots of you or your team", "Interviews (you, staff or customers on camera)",
    "A longer video about your business", "Posting for you every week", "Facebook and Instagram ads", "A website",
    "Help with our Google listing", "All the raw photos and footage", "Rush delivery (faster turnaround)", "Not sure yet",
];

export const INTAKE = {
  wedding: [
    { q: "Both of your names", hint: "And how you'd like to be introduced." },
    { q: "Wedding date", hint: "Or the window you're looking at if it isn't set." },
    { q: "Engagement session dates", hint: "It's free with your wedding. Dates and a time of day that work — the hour before sunset is my favorite — or 'not yet' and we'll pick one on the call.", opt: true },
    { q: "Ceremony venue and town", address: true },
    { q: "Reception venue", hint: "If it's somewhere different.", opt: true, address: true },
    { q: "Other confirmed locations", hint: "Getting ready, first look, portraits. Say if anything's still up in the air.", long: true, opt: true },
    { q: "Rough guest count", opt: true },
    { q: "Rough timeline", hint: "Ceremony start, reception end — a guess is fine.", long: true },
    { q: "Photo, video, or both?" },
    { q: "How many hours of coverage are you picturing?", opt: true },
    { q: "The one shot you'd be gutted to miss", hint: "If I only got one picture right all day, which is it? Describe it — where, who, what's behind you.", long: true },
    { q: "Must-have shots", hint: "The moments and people you absolutely need. A short list is perfect.", long: true },
    { q: "Family groupings I should know about", hint: "Split families, who's who, anyone to keep apart.", long: true, opt: true },
    { q: "The vibe", hint: "Candid and documentary, classic and posed, or a mix?" },
    { q: "Shots you're interested in", hint: "Ideas you've seen and like. Instagram or Pinterest links welcome. Not required, things to try if the day allows.", long: true, opt: true },
    { q: "Add-ons you're interested in", hint: "Tap any you'd like. Nothing's charged here. We'll go over it together.", opt: true, addons: "wedding" },
    { q: "Pets, animals, props or anything unusual on site", hint: "A dog in the ceremony, horses at the venue, a vintage car, grandma's quilt. I plan around it (and shoot silent around animals).", long: true, opt: true },
    { q: "Links: inspo board, venue walk-through video, playlist", hint: "Paste anything — Pinterest, Instagram, a Google Drive link.", long: true, opt: true },
    { q: "Budget range you're working with", opt: true },
    { q: "How did you hear about me?", hint: "A friend, family, a vendor, Instagram, Google. If we already know each other, say how.", opt: true },
    { q: "Anything else", hint: "Surprises planned, accessibility, things to avoid.", long: true, opt: true },
  ],
  engagement: [
    { q: "Both of your names", hint: "And how you'd like to be introduced." },
    { q: "Wedding date", hint: "So the session lands in time for save-the-dates or invitations.", opt: true },
    { q: "Dates that work for the session", hint: "And the time of day. The hour before sunset is my favorite." },
    { q: "Confirmed location(s)", hint: "Where we're shooting, if it's set. Start typing the place and pick it, or type 'suggest some' and I will.", address: true },
    { q: "The one shot you'd be gutted to miss", hint: "If I only got one picture right, which is it? Describe it — walking together, the big tree, the hills behind you.", long: true },
    { q: "Must-have shots", hint: "The pictures you absolutely need. The ring, the dog, the spot where it happened.", long: true },
    { q: "Shots you're interested in", hint: "Ideas you've seen and like. Instagram or Pinterest links welcome. Not required, things to try if the light allows.", long: true, opt: true },
    { q: "Add-ons you're interested in", hint: "Tap any you'd like. Nothing's charged here. We'll go over it together.", opt: true, addons: "family" },
    { q: "Outfits", hint: "One look or two? Dressy, casual, both.", opt: true },
    { q: "What are the photos for?", hint: "Save-the-dates, the wedding website, prints, a guestbook.", opt: true },
    { q: "Your story, in a few lines", hint: "How you met, how the proposal went. It shapes what I shoot.", long: true, opt: true },
    { q: "The vibe", hint: "Candid and playful, romantic and quiet, editorial." },
    { q: "Anything that helps you relax on camera", hint: "A playlist, a drink after, me talking the whole time.", long: true, opt: true },
    { q: "Pets, animals, props or anything unusual on site", hint: "Your dog, horses or cows at the location, a truck, a quilt to lie on. I plan around it (and shoot silent around animals).", long: true, opt: true },
    { q: "Links: inspo board, location walk-through video", hint: "Paste anything — Pinterest, Instagram, a Google Drive link to a video of the spot.", long: true, opt: true },
    { q: "How did you hear about me?", hint: "A friend, family, a vendor, Instagram, Google. If we already know each other, say how.", opt: true },
    { q: "Anything else", long: true, opt: true },
  ],
  family: [
    { q: "Who's in the photos", hint: "Names, and the kids' ages if any." },
    { q: "What's the occasion?" },
    { q: "Dates that work", hint: "And the time of day you'd prefer." },
    { q: "Confirmed location, or ideas", hint: "Start typing the place and pick it. If it isn't set, type 'suggest some' and I will.", address: true },
    { q: "The one shot you'd be gutted to miss", hint: "If I only got one picture right, which is it?", long: true, opt: true },
    { q: "Must-have shots", hint: "Groupings or specific pictures you need to walk away with.", long: true, opt: true },
    { q: "Shots you're interested in", hint: "Ideas you've seen and like. Not required, things to try if the kids allow.", long: true, opt: true },
    { q: "Add-ons you're interested in", hint: "Tap any you'd like. Nothing's charged here. We'll go over it together.", opt: true, addons: "family" },
    { q: "Style you're drawn to", hint: "Bright and airy, warm and moody, candid." },
    { q: "Anything that helps the kids or grandparents have a good time", long: true, opt: true },
    { q: "Pets, animals, props or anything unusual on site", hint: "The dog, a wagon, a blanket, the tree you all love.", long: true, opt: true },
    { q: "Links: inspo board, location photos", hint: "Paste anything — Pinterest, Instagram, a Google Drive link.", long: true, opt: true },
    { q: "How did you hear about me?", hint: "A friend, family, Instagram, Google. If we already know each other, say how.", opt: true },
    { q: "Anything else", long: true, opt: true },
  ],
  // Tap-to-pick (2026-11-24, Brandon: "the ability to just select a couple of
  // things"). `picks` = tap any (each adds its words to the answer, typing
  // still works); `choices` = pick one. Answers stay plain text, so the call
  // sheet, quote builder and day plan read them the same as before.
  business: [
    { q: "Business name and what you do" },
    { q: "What's this content for?", hint: "Tap any that fit, then add detail if you like.", picks: ["Social media posts", "Ads", "Website", "A launch or grand opening", "An event", "Hiring", "Showing off a product or service"] },
    { q: "Where will it live?", hint: "Tap any that fit.", picks: ["Instagram", "Facebook", "TikTok", "Website", "Google listing", "YouTube", "TV or print"] },
    { q: "The one thing a viewer should feel or do after watching", hint: "Tap the main one or two.", picks: ["Call us", "Stop in", "Book or order online", "Follow us", "Trust us", "Remember our name"] },
    { q: "Who's on camera", hint: "Tap any. Say if anyone would rather not be.", picks: ["The owner", "Staff", "Customers", "Nobody, just the place and the work"] },
    { q: "Dates and times that work", hint: "Tap any, then add a date if something's coming up.", picks: ["Weekdays", "Weekends", "Evenings", "Flexible", "Something time-sensitive is coming up"] },
    { q: "Confirmed shoot location(s)", hint: "Start typing the place or address and pick it from the list. Still an idea? Just say so.", address: true },
    { q: "The one shot you'd be gutted to miss", hint: "If only one clip or picture came out of the day, which is it?", long: true },
    { q: "Must-have shots", hint: "Products, spaces, people or moments that have to be in the final cut.", long: true },
    { q: "Brand assets you have", hint: "Logo, colors, fonts — a link, or 'I'll send'.", opt: true },
    { q: "Shots you're interested in", hint: "Styles or ideas you've seen and like. Links welcome.", long: true, opt: true },
    { q: "What are you interested in?", hint: "Tap everything you'd want. No prices here. We'll go over it together.", opt: true, picks: INTERESTS },
    { q: "Anything unusual on site", hint: "Animals, machinery, a space that's tight or loud, customers who can't be filmed.", long: true, opt: true },
    { q: "Links: your socials, competitors you like, inspo", hint: "Paste anything.", long: true, opt: true },
    { q: "How do you want to work together?", hint: "Pick one. Not sure is fine, that's what we're here to figure out.", opt: true, choices: ["Try one project first", "Content every month", "One big project (a launch, an event, an ad)", "Not sure yet, help me pick"] },
    { q: "Budget range", hint: "Pick the closest one. For monthly content, think per month.", opt: true, choices: ["Under $300", "$300 – $600", "$600 – $1,000", "$1,000 – $2,000", "$2,000+", "Not sure yet"] },
    { q: "How did you hear about me?", hint: "A friend, another business, Instagram, Google. If we already know each other, say how.", opt: true, picks: ["A friend", "Another business", "Instagram", "Facebook", "Google", "Walked in / met in person"] },
    { q: "Anything else", long: true, opt: true },
  ],
  // Real estate (2026-12-16): one listing at a time, plus the agent's own
  // content. Same stems as the other types where they fit (location, the one
  // shot, must-haves, unusual on site, links) so the shot list and day plan
  // read them the same way.
  realestate: [
    { q: "Your name, brokerage and team", hint: "The way it goes on the sign." },
    { q: "What do you need?", hint: "Tap any that fit.", picks: ["Listing photos", "Drone photos and video", "Listing video or walkthrough", "Reels for social", "Twilight photos", "Agent headshots & branding", "Something else"] },
    { q: "Property address", hint: "Start typing the address and pick it from the list.", address: true },
    { q: "Property type", choices: ["House", "Condo or townhouse", "Multi-family", "Land or lot", "Farm or acreage", "Commercial"] },
    { q: "Size", hint: "Square footage, beds and baths, acreage. A guess is fine.", opt: true },
    { q: "When does it go live?", hint: "The listing date, or 'already listed'." },
    { q: "Dates and times that work for the shoot", hint: "Bright midday for interiors, dusk if you want twilight shots." },
    { q: "Will the home be ready?", hint: "Tap one. Clean, staged, lights working, cars out of the driveway.", opt: true, choices: ["Staged and ready", "Lived in, owners tidying up", "Vacant", "Not sure yet"] },
    { q: "Access", hint: "Lockbox code, who lets me in, whether the owners or pets will be home.", long: true, opt: true },
    { q: "The one shot you'd be gutted to miss", hint: "The view, the kitchen, the barn, the pond. What sells this place?", long: true },
    { q: "Must-have shots", hint: "Rooms, features and angles that have to be in the set.", long: true, opt: true },
    { q: "Anything unusual on site", hint: "Pets, livestock, a long driveway, neighbors who'd rather not be in it, no-fly zones nearby.", long: true, opt: true },
    { q: "Shots you're interested in", hint: "Listings you've seen and liked. Links welcome.", long: true, opt: true },
    { q: "Where will it be posted?", hint: "Tap any.", opt: true, picks: ["MLS", "Zillow / Realtor.com", "Instagram", "Facebook", "YouTube", "Your website"] },
    { q: "How often do you list?", hint: "Helps me suggest a plan if you have a steady flow.", opt: true, choices: ["Just this one", "A few a year", "About one a month", "Several a month"] },
    { q: "Links: the listing, your socials, inspo", hint: "Paste anything.", long: true, opt: true },
    { q: "How did you hear about me?", hint: "Another agent, a friend, Instagram, Google. If we already know each other, say how.", opt: true },
    { q: "Anything else", long: true, opt: true },
  ],
};

// The three shot questions show as ONE question with three parts (2026-11-08,
// Brandon: "they all seem very similar"). Same keys underneath, so the shot
// list, call sheet and day plan (ONE_SHOT / MUST / WANT below) read them as before.
export const SHOT_GROUP = {
  title: "The shots",
  hint: "Start with the one that matters most, then the rest.",
  parts: [
    { re: /gutted to miss/i, label: "1. Your #1 shot: the one you'd hate to miss" },
    { re: /^Must-have shots/i, label: "2. Other must-haves" },
    { re: /^Shots you're interested in/i, label: "3. Nice to have: ideas you've seen and like" },
  ],
};
export const shotPart = (q) => SHOT_GROUP.parts.findIndex((p) => p.re.test(q));

// ── The welcome form ─────────────────────────────────────────────────
// Step 1 for anyone who signs up on the portal (2026-11-08): who they are,
// what they want, what's been hard. One submissions row per client, kind
// "welcome" — Studio shows it as their Initial inquiry. Step 2 is the
// detailed brief (INTAKE above) for each service they picked.
export const WELCOME_PICK = "Interested in";
export const WELCOME = [
  { q: "What are you hoping to get out of working with me?", hint: "In your own words: photos for the wall, content that brings in customers, a film of your day, anything.", long: true },
  { q: "What's been hard, or what are you stuck on?", hint: "Anything that's gotten in the way so far: past photos you didn't love, no time, not sure where to start.", long: true, opt: true },
  { q: "What would a great result look like to you?", hint: "Picture it done. What do you have, and what changed?", long: true },
  { q: "When are you thinking?", hint: "A date, a month, or 'not sure yet'." },
  // Tap-to-pick ranges (2026-11-08, Brandon: "an important question"). Set
  // around the menu: portraits $300, half day / brand awareness day $450, events $600, full day $1,100,
  // weddings $2,500–$3,500. Required, with "Not sure yet" so nobody's stuck.
  { q: "Budget range you're working with", hint: "Pick the closest one. It helps me suggest the right package.", choices: ["Under $500", "$500 – $1,000", "$1,000 – $2,500", "$2,500 – $5,000", "$5,000+", "Not sure yet"] },
  // Required + tap-to-pick (2026-11-08) — referrals matter. The small box
  // under it ("who sent you?") is saved with the pick: "Friend or family — Sarah K."
  { q: "How did you hear about me?", hint: "Pick one.", choices: ["Friend or family", "Instagram", "Facebook", "TikTok", "Google", "Another business or vendor", "Saw my work at an event", "Other"], detail: "Who sent you, or anything else? (optional)" },
];
// The detailed brief skips what the welcome form already asked.
export const ASKED_IN_WELCOME = /^(Budget range|How did you hear about me)/i;

// Their welcome answers, or null. services = TYPES ids they picked.
export function welcomeOf(subs = []) {
  const it = subs.filter((s) => s.kind === "welcome").sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at))[0];
  if (!it) return null;
  const answers = {};
  for (const [q, a] of it.fields || []) if (q !== WELCOME_PICK && a) answers[q] = String(a);
  const services = (it.utm?.services || []).filter((t) => TYPE_LABEL[t]);
  return { id: it.id, services, answers, name: it.name || "", phone: it.phone || "", updated_at: it.updated_at || it.created_at };
}

// Each service's saved brief, keyed by type: { family: { id, answers, updated_at } }.
export function briefsByType(subs = []) {
  const out = {};
  const rows = subs.filter((s) => s.kind === "intake").sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at));
  for (const it of rows) {
    const t = typeOf(it.utm?.type);
    if (out[t]) continue;
    const answers = {};
    for (const [q, a] of it.fields || []) if (q !== "for" && a) answers[q] = String(a);
    out[t] = { id: it.id, answers, updated_at: it.updated_at || it.created_at };
  }
  return out;
}

// What Brandon fills in on the orientation call, in three parts: are we
// aligned with what they first asked for, the event in detail (the brief —
// the client's own /intake answers shown read-only, with a note box beside
// each for what came up on the call), and the deal. checks: tap-to-tick.
// Nothing is copied: the brief lives on the intake row and the call sheet
// only stores Brandon's notes under the same question keys.
const ALIGN = {
  wedding: ["What they asked for in the inquiry — still right? (date, photo/video, rough budget)", "What a win looks like to them, in their words"],
  engagement: ["What they asked for in the inquiry — still right? (date, location, part of the wedding collection or on its own)", "What the photos are for and what a win looks like to them"],
  family: ["What they asked for in the inquiry — still right? (occasion, date, budget)", "What they want on the wall or in the album"],
  business: ["What they asked for in the inquiry — still right? (goal, formats, budget)", "What success looks like in 90 days (calls, bookings, followers, sales)"],
  realestate: ["What they asked for in the inquiry — still right? (property, listing date, what they need)", "Just this listing, or a steady flow of them"],
};
const DEAL = {
  wedding: [`Package discussed and add-ons (${addonNames("wedding")})`, "Price quoted", "Travel / lodging", "Hesitations or questions they raised", "Next step, by when, who sends what"],
  engagement: ["Package discussed and price quoted (included with the wedding, or on its own)", `Add-ons discussed (${addonNames("family")})`, "Locations and timing agreed", "Hesitations or questions they raised", "Next step, by when"],
  family: ["Package discussed and price quoted", `Add-ons discussed (${addonNames("family")})`, "Hesitations or questions they raised", "Next step, by when"],
  business: ["Deliverables, turnaround, revisions", "Package discussed and price quoted", `Add-ons discussed (${addonNames("business")})`, "Who signs off", "Next step, by when"],
  realestate: ["What's included (photos, drone, video) and price quoted", "Turnaround: when they need the files", "Access and who's home on the day", "Hesitations or questions they raised", "Next step, by when"],
};
const CHECKS = {
  wedding: ["Date held", "Package agreed", "Retainer link sent", "Welcome packet sent", "Calendar invite sent", "Follow-up scheduled"],
  engagement: ["Date held", "Location set", "Pay link sent", "Outfit guide sent", "Calendar invite sent"],
  family: ["Date held", "Location set", "Pay link sent", "Welcome packet sent", "Calendar invite sent"],
  business: ["Shoot date held", "Brief approved", "Pay link sent", "Assets received", "Calendar invite sent"],
  realestate: ["Shoot date held", "Access confirmed", "Pay link sent", "Calendar invite sent"],
};
export const CALL = Object.fromEntries(TYPES.map(({ id }) => {
  const sections = [
    { title: "Are we aligned?", prompts: ALIGN[id] },
    { title: "The event, in detail", prompts: INTAKE[id].map((q) => q.q), brief: true },
    { title: "The deal", prompts: DEAL[id] },
  ];
  return [id, { sections, prompts: sections.flatMap((x) => x.prompts), checks: CHECKS[id] }];
}));

// ── The business intake: getting to know them ──────────────────────
// (2026-11-24, Brandon: the intake read like it was about one video; get "a
// really good understanding of what the client's interests, goals, struggles
// … are". Later the same day: no "go deeper" step — this one questionnaire
// has to hold everything he needs to quote and move forward, and it ends with
// the next step: a meeting to plan a day project or monthly content. Project
// detail comes when the project starts.)
// One submissions row per client, kind "discovery". Brandon fills it in with
// them from Command Center → client → Intake. `picks` = tap any (words join
// the answer, typing still works), `choices` = pick one.
export const DISCOVERY = [
  { q: "Business name and what you do" },
  { q: "How long have you been open?", choices: ["Just opening", "Under a year", "1 – 5 years", "5 – 20 years", "20+ years"] },
  { q: "How many people work there?", choices: ["Just me", "2 – 5", "6 – 20", "21 – 50", "50+"] },
  { q: "Where are you?", hint: "Your address, or the towns you cover. More than one spot? List them." },
  { q: "What do you sell?", long: true, hint: "Your main products or services. Star the one you most want to push." },
  { q: "Who are your best customers?", long: true, hint: "Who comes in, about how old, how far they come, what they buy." },
  // What a customer is worth (2026-11-24, Brandon: "if they're paying me $400
  // and their average customer pays them $10,000 … we're looking pretty good").
  // Shows up in the quote builder beside the budget, so the return is obvious.
  { q: "What does an average customer spend with you?", hint: "One visit or one order. Pick the closest.", choices: ["Under $50", "$50 – $250", "$250 – $1,000", "$1,000 – $10,000", "$10,000 – $50,000", "$50,000+", "Not sure"] },
  { q: "How often does a customer come back?", choices: ["Usually just once", "A few times a year", "Every month", "Every week", "They stay with us for years"] },
  { q: "Your goals for the next 6 to 12 months", hint: "Tap any, then say more.", long: true, picks: ["More people walking in", "More calls and bookings", "More online orders", "Grow our following", "Launch something new", "Hire people", "Get known in more towns", "Sell more of one thing"] },
  { q: "What's been hard?", hint: "Tap any, then say more.", long: true, picks: ["No time to post", "Don't know what to post", "Posts don't get seen", "Our photos and videos don't look professional", "Tried ads, didn't work", "Slow season", "Hard to stand out"] },
  { q: "What do you do for marketing now?", picks: ["We post ourselves", "Someone posts for us", "Paid ads", "Word of mouth", "Flyers or print", "Nothing right now"] },
  { q: "Where are you online?", hint: "Tap any. Paste links if they're handy.", picks: ["Instagram", "Facebook", "TikTok", "Website", "Google listing", "YouTube"] },
  { q: "What makes you different from others like you?", long: true, hint: "What would your regulars say?" },
  { q: "Who do you see as your competition?", long: true, opt: true },
  { q: "What's coming up?", hint: "Tap any, add dates if you know them.", picks: ["A launch or opening", "An event", "Busy season", "Slow season", "Hiring", "Nothing big"] },
  { q: "Who's comfortable on camera?", picks: ["The owner", "Staff", "Customers", "Nobody, just the place and the work"] },
  { q: "Do you have a logo and brand colors?", choices: ["Yes, I'll send them", "Just a logo", "Not yet", "Not sure"] },
  // One list, no prices (2026-11-24, Brandon: not "add-ons" — "What are you
  // interested in?", so they say everything they want; then budget, and he
  // puts the quote together). Was a separate priced add-on cards question.
  { q: "What are you interested in?", hint: "Tap everything you'd want. No prices here. I put it together for you after.", picks: INTERESTS },
  { q: "How do you want to work together?", hint: "Pick one. Not sure is fine.", choices: ["Try one project first", "Content every month", "One big project (a launch, an event, an ad)", "Not sure yet, help me pick"] },
  { q: "Budget range", hint: "Pick the closest one. For monthly content, think per month.", choices: ["Under $300", "$300 – $600", "$600 – $1,000", "$1,000 – $2,000", "$2,000+", "Not sure yet"] },
  { q: "When do you want to start?", choices: ["As soon as possible", "This month", "Next month", "In a few months", "Not sure yet"] },
  { q: "Who makes the call on this?", choices: ["Me", "Me and a partner", "Someone else signs off"] },
  { q: "What would a great result look like in 3 months?", long: true },
  { q: "How did you hear about me?", opt: true, picks: ["A friend", "Another business", "Instagram", "Facebook", "Google", "Walked in / met in person"] },
  { q: "Anything else", long: true, opt: true },
  // The next step is booking the meeting: the Book a meeting button at the end
  // of the form (Calendly, both calendars). The date/time questions were
  // dropped 2026-11-24 (Brandon: "can be solved with the book a Calendly meeting").
];

// Kinds that count as "they reached out" (the initial inquiry).
export const INQUIRY_KINDS = ["quote", "contact", "card", "home", "promo", "booking", "welcome"];

export function intakeUrl({ email = "", name = "", type = "" } = {}) {
  const q = new URLSearchParams();
  if (email) q.set("email", email);
  if (name) q.set("name", name);
  if (type) q.set("type", type);
  const s = q.toString();
  return `${SITE}/intake${s ? `?${s}` : ""}`;
}

// Pipeline position, derived from what the site already knows.
export const STAGES = [
  { key: "new", label: "New" },
  { key: "intake_sent", label: "Intake sent" },
  { key: "intake", label: "Intake done" },
  { key: "call", label: "Call done" },
  { key: "booked", label: "Booked" },
  { key: "shot", label: "Shot" },
  { key: "delivered", label: "Delivered" },
  { key: "ongoing", label: "Ongoing" },
];
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.key, s.label]));

// Ongoing (2026-11-15): work has been delivered AND there is more going on —
// another shoot still on the calendar, or they have had two or more shoots and
// the latest was in the last 60 days. Goes back to Delivered on its own when
// the work stops. The profile only shows the Ongoing pill when it applies.
const ONGOING_DAYS = 60;
function stillWorking(shoots, today = new Date()) {
  const day = (d) => new Date(`${String(d).slice(0, 10)}T12:00:00`);
  const start = new Date(today); start.setHours(0, 0, 0, 0);
  const dated = shoots.filter((s) => s.date && s.status !== "cancelled");
  if (dated.some((s) => s.status !== "done" && day(s.date) >= start)) return true;
  const cutoff = new Date(start); cutoff.setDate(cutoff.getDate() - ONGOING_DAYS);
  return dated.length >= 2 && dated.some((s) => day(s.date) >= cutoff);
}

export function clientStage({ subs = [], shoots = [], galleries = [] }) {
  // A walk-in's free gallery (made by /walkin for the video shot on the spot)
  // is a gift, not the paid work: it never moves them along (2026-11-24,
  // Brandon: Warren showed Delivered before his intake was even done).
  const gift = new Set(subs.filter((s) => s.kind === "walkin" && s.utm?.galleryId).map((s) => String(s.utm.galleryId)));
  if (galleries.some((g) => (g.media_count || 0) > 0 && !gift.has(String(g.id)))) return stillWorking(shoots) ? "ongoing" : "delivered";
  if (shoots.some((s) => s.status === "done")) return "shot";
  if (subs.some((s) => s.kind === "booking" || s.status === "booked") || shoots.some((s) => s.status === "confirmed")) return "booked";
  if (subs.some((s) => s.kind === "call")) return "call";
  if (subs.some((s) => s.kind === "intake" || s.kind === "discovery")) return "intake";
  if (subs.some((s) => s.kind === "intake_sent")) return "intake_sent";
  return "new";
}

// Best guess at what kind of client this is: latest intake/call, then shoots.
// `saved` = what Brandon set on their profile (clients.inspo.kind). It wins:
// a client with nothing on file (Nichol Clark, 2026-12-16) must not fall back
// to wedding questions.
export function clientType({ subs = [], shoots = [], saved = "" }) {
  if (TYPE_LABEL[saved]) return saved;
  const typed = subs.filter((s) => s.utm?.type && TYPE_LABEL[s.utm.type]).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (typed[0]) return typed[0].utm.type;
  const s = shoots.find((x) => TYPE_LABEL[x.kind]);
  if (s) return s.kind;
  // Only the welcome form so far (2026-12-07): what they ticked under
  // "What are you interested in?" says what kind of client they are. A
  // portrait or wedding pick wins, so Brandon is never handed the business
  // questions for them.
  const picked = (welcomeOf(subs)?.services || []);
  const fromWelcome = picked.find((t) => t !== "business") || picked[0];
  if (fromWelcome) return fromWelcome;
  // Last: what their website inquiry was about ("Real estate inquiry — …").
  return inquiryType(subs);
}

// A best guess from the words of their first inquiry, or "".
export function inquiryType(subs = []) {
  const said = subs.filter((s) => INQUIRY_KINDS.includes(s.kind)).map((s) => `${s.subject || ""} ${s.summary || ""}`).join(" ").toLowerCase();
  if (/real estate|realtor|listing/.test(said)) return "realestate";
  if (/engagement/.test(said)) return "engagement";
  if (/wedding/.test(said)) return "wedding";
  if (/portrait|senior|family/.test(said)) return "family";
  if (/business|content day|brand/.test(said)) return "business";
  return "";
}

// ── The brief ────────────────────────────────────────────────────────
// One record per client: their latest intake row. Everything else (call
// sheet notes, the shoot's day plan) reads from it instead of copying it.
export function latestBrief(subs = []) {
  const rows = subs.filter((s) => s.kind === "intake").sort((a, b) => new Date(b.updated_at || b.created_at) - new Date(a.updated_at || a.created_at));
  const it = rows[0];
  if (!it) return null;
  const answers = {};
  for (const [q, a] of it.fields || []) if (q !== "for" && a) answers[q] = String(a);
  return { id: it.id, type: typeOf(it.utm?.type), answers, updated_at: it.updated_at || it.created_at };
}

// Questions whose answers are facts the shoot plan needs (by stem, so the
// same pull works across types).
const ONE_SHOT = /gutted to miss/i;
const MUST = /^Must-have shots/i;
const WANT = /^Shots you're interested in/i;
const WHERE = /location|venue|address/i;
const OUTFIT = /^Outfits/i;
const ONSITE = /unusual on site/i;
const LINKS = /^Links/i;
const VIBE = /^The vibe|^Style you're drawn to/i;

function pick(answers, re) {
  return Object.entries(answers).filter(([q]) => re.test(q)).map(([, a]) => a).filter(Boolean);
}

// What "Plan a shoot" pulls out of the brief: notes for the shoot card,
// an address guess, and the shots that go to the top of the shot list.
export function briefToShoot(brief) {
  if (!brief) return { notes: "", address: "", shots: [] };
  const a = brief.answers;
  const lines = [];
  const where = pick(a, WHERE); if (where.length) lines.push(`Where: ${where.join(" · ")}`);
  const vibe = pick(a, VIBE); if (vibe.length) lines.push(`Vibe: ${vibe.join(" · ")}`);
  const outfit = pick(a, OUTFIT); if (outfit.length) lines.push(`Outfits: ${outfit.join(" · ")}`);
  const onsite = pick(a, ONSITE); if (onsite.length) lines.push(`On site: ${onsite.join(" · ")}`);
  const links = pick(a, LINKS); if (links.length) lines.push(`Links: ${links.join(" · ")}`);
  const shots = [
    ...pick(a, ONE_SHOT).map((t) => `NON-NEGOTIABLE: ${t}`),
    ...pick(a, MUST).map((t) => `Must-have: ${t}`),
    ...pick(a, WANT).map((t) => `If the light allows: ${t}`),
  ].map((t) => t.replace(/\s+/g, " ").slice(0, 240));
  const first = where[0] || "";
  const address = /^[^\n]{3,80}$/.test(first) && !/\n/.test(first) ? first.split(/[.;]/)[0].trim().slice(0, 120) : "";
  return { notes: lines.join("\n"), address, shots };
}
