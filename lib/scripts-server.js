// Shoot days + scripts — server side: who may open a day (Brandon, or the
// client it belongs to), loading a day with its scripts, and the Claude call
// that drafts one detailed script from the kind, the idea, the client's
// brand palette and their brief.

import Anthropic from "@anthropic-ai/sdk";
import { createSupabaseServer, portalConfigured } from "./supabase";
import { adminConfigured, supabaseAdmin, ADMIN_EMAIL } from "./supabase-admin";
import { brandText, briefText } from "./content-plan-server";
import { cleanBody, KIND_LABEL, isUuid, scriptFromPlanItem, dayWindow, fmt12, planSent } from "./scripts";
import { needsScripts } from "./shoot-guides";
import { loadPlanState } from "./content-plan-server";
import { sendEmail, resendConfigured } from "./resend";
import { wrapHtml, firstName } from "./client-email";
import { portalLink } from "./portal-invite";
import { needsClient } from "./client-script";

export const aiConfigured = Boolean(process.env.ANTHROPIC_API_KEY);
const MODEL = "claude-opus-5-5";

// Who is asking: { role: 'brandon' | 'client', email, clientId? } or null.
export async function whoAmI() {
  if (!portalConfigured || !adminConfigured) return null;
  const supabase = await createSupabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return null;
  const email = user.email.toLowerCase();
  if (email === ADMIN_EMAIL) return { role: "brandon", email };
  const { data: client } = await supabaseAdmin().from("clients").select("id").eq("email", email).maybeSingle();
  return client ? { role: "client", email, clientId: client.id } : null;
}

// Every day this person may open. Brandon: any; a client: their own.
export function canOpen(me, day) {
  if (!me || !day) return false;
  return me.role === "brandon" || me.clientId === day.client_id;
}

export async function loadDay(db, dayId) {
  if (!isUuid(dayId)) return null;
  const { data: day, error } = await db.from("shoot_days").select("*, clients!client_id(id, name, email, phone)").eq("id", dayId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!day) return null;
  const { data: scripts, error: e2 } = await db.from("scripts").select("*").eq("day_id", dayId).order("position", { ascending: true }).order("created_at", { ascending: true });
  if (e2) throw new Error(e2.message);
  // The camera reminders from the linked calendar shoot (settings & reminders
  // list) so Film mode can nag — WB, slo-mo, hold still — without leaving the page.
  let reminders = [];
  let flow = []; // the "Flow of the day" list: the itinerary the client may see once the day is locked in
  if (day.shoot_id) {
    const { data: sh } = await db.from("shoots").select("checklist, kind").eq("id", day.shoot_id).maybeSingle();
    day.shoot_kind = sh?.kind || "";
    const list = Array.isArray(sh?.checklist) ? sh.checklist : [];
    reminders = list.filter((c) => c.group === "camera" && c.text).map((c) => c.text);
    flow = list.filter((c) => c.group === "flow" && c.text).map((c) => ({ time: c.time || "", text: c.text }));
  }
  return { ...day, client: day.clients, clients: undefined, scripts: scripts || [], reminders, flow };
}

// What a client's browser gets of a day (2026-11-17): never Brandon's camera
// reminders, and the flow of the day only once he has locked the day in, so
// a half-planned list never reaches them.
export function dayForClient(day) {
  if (!day) return day;
  // eslint-disable-next-line no-unused-vars
  const { brief, ...rest } = day; // the day's questions are Brandon's own notes
  return { ...rest, reminders: [], flow: day.status && day.status !== "planning" ? day.flow || [] : [] };
}

// forClient: what the client's portal shows. Since 2026-11-17 that is every
// day of theirs, wedding and portrait days too: date, time, place, and the
// flow of the day once it is locked in (dayForClient). Brandon's prep lists
// never reach them.
export async function listDays(db, clientId, { forClient = false } = {}) {
  const cols = "id, title, date, start_time, status, updated_at, created_at, shoot_id, plan";
  const q = (c) => db.from("shoot_days").select(c).eq("client_id", clientId).order("date", { ascending: false, nullsFirst: true }).order("created_at", { ascending: false });
  // kind / show_client: supabase/projects-everywhere.sql. Until it has run,
  // every day is a shoot and every day shows.
  let { data, error } = await q(cols + ", kind, show_client");
  if (error && /kind|show_client/.test(error.message)) ({ data, error } = await q(cols));
  if (error) {
    // Table not created yet → the card says so instead of the page failing.
    if (/shoot_days/.test(error.message)) return null;
    throw new Error(error.message);
  }
  // A project Brandon keeps to himself never reaches the client's portal.
  const days = (data || []).filter((d) => !forClient || d.show_client !== false);
  if (!days.length) return [];
  const { data: counts } = await db.from("scripts").select(forClient ? "day_id, status, title, kind, body, thread" : "day_id, status").in("day_id", days.map((d) => d.id));
  const by = {};
  for (const c of counts || []) { by[c.day_id] = by[c.day_id] || { n: 0, ready: 0, toRead: 0 }; by[c.day_id].n += 1; if (forClient && needsClient(c)) by[c.day_id].toRead += 1; if (c.status !== "draft") by[c.day_id].ready += 1; }
  // Plan Your Shoot (lib/scripts.js SHOOT_PLAN): is a business project still
  // waiting on the client's answers? Wedding and portrait projects never ask.
  const shootIds = days.map((d) => d.shoot_id).filter(Boolean);
  const kinds = {};
  if (shootIds.length) {
    const { data: sh } = await db.from("shoots").select("id, kind").in("id", shootIds);
    for (const x of sh || []) kinds[x.id] = x.kind || "";
  }
  const out = days.map(({ plan, ...d }) => ({ ...d, scripts: by[d.id]?.n || 0, ready: by[d.id]?.ready || 0, to_read: by[d.id]?.toRead || 0, plan_sent: planSent(plan), needs_plan: d.kind !== "job" && !planSent(plan) && needsScripts(kinds[d.shoot_id] || "business"), kind: d.kind || "", show_client: d.show_client !== false, shoot_kind: kinds[d.shoot_id] || "" }));
  return out;
}

// Every script from every client, for the Scripts sheet in the Command
// Center (2026-12-02). Grouped the way Brandon thinks of them: client A to Z,
// their newest project first, then the order the scripts sit in on the day.
export async function listAllScripts(db) {
  const { data, error } = await db.from("scripts").select("id, title, kind, status, position, updated_at, updated_by, goal:body->>goal, day_id, client_id, shoot_days!day_id(title, date), clients!client_id(name)").order("position", { ascending: true }).limit(2000);
  if (error) throw new Error(error.message);
  const rows = (data || []).map((s) => ({
    id: s.id, day_id: s.day_id, client_id: s.client_id || "none",
    client: s.clients?.name || "No client", project: s.shoot_days?.title || "Project", date: s.shoot_days?.date || "",
    title: (s.title || "").trim(), goal: (s.goal || "").trim(), kind: s.kind, status: s.status, position: s.position || 0, updated_at: s.updated_at, updated_by: s.updated_by,
  }));
  rows.sort((a, b) => a.client.localeCompare(b.client) || String(b.date).localeCompare(String(a.date)) || a.day_id.localeCompare(b.day_id) || a.position - b.position);
  return rows;
}

// ── Claude drafts one script ─────────────────────────────────────────
const SYSTEM = `You write filming scripts for Roth Media, a one-person video and photo business run by Brandon in the Twin Tiers (Sayre PA / Waverly NY). He films short vertical content for local businesses, usually with the owner on camera. A script you write is shared between Brandon and the business owner: both read it, both edit it, and on the day they film straight from it. So it must be detailed enough that nobody has to ask "what do I say next?" or "what are you pointing the camera at?".

Write in plain, spoken American English. Short sentences. Nothing corporate, no marketing filler, no emoji. The owner's lines should sound like a real person talking to a friend across the counter — contractions, specifics, no "we are passionate about".

The output is JSON matching the schema. Rules per field:
- goal: one sentence — what this piece is for (trust, proof, craving, teaching, selling one thing).
- hook: the exact first words or the first thing on screen. For a reel it must land in under 2 seconds. Give the words, not a description of them.
- on_camera: who is on camera and who is behind it.
- where: the spot in the business, the light, the time of day if it matters.
- length: the finished length, e.g. "30–45s" or "3–4 min".
- needs: everything to have ready before the camera rolls. For a recipe: every ingredient WITH AMOUNTS, plus the tools and the oven temperature. For a walk-through or how-to: every part, tool, product, and page of the manual involved. For a reel: props, outfits, people.
- steps: the heart of it. Numbered in filming order. Each step has: "say" — the exact words spoken on camera (or "(no talking)"); "do" — the physical action in that moment, specific (quantities, temperatures, which hand, which button); "shot" — what the camera shows: framing (wide / medium / close / over-the-shoulder / top-down), angle, movement, and lens or phone note when useful; "secs" — how long that step should be on screen in the finished piece. A recipe or how-to walks through EVERY step of making the thing, in order, nothing skipped, with the numbers; add a step for the finished reveal. A reel has 4–10 tight beats. A walk-through of instructions follows the manual's order exactly and says where a viewer tends to go wrong. The steps start AFTER the hook and stop BEFORE the cta: the app already puts the hook first and the cta last when it is filmed and read, so never repeat the hook's words in step 1 or the cta's words in the last step.
- broll: extra shots to grab that aren't tied to one step (hands, textures, signage, the street outside, customers).
- cta: the closing line — one ask.
- caption: the post caption, 1–3 lines, with the one hashtag set that fits.
- notes: anything else the two of them should know — safety, timing, what to shoot first while the light is good, what can be faked for camera.

Use the business's own names for things, from the brand palette and brief. Never invent prices, awards or claims. If an idea is thin, make reasonable choices and say so in notes rather than asking questions.

SALES BRAIN — think like Alex Hormozi on every piece, without ever sounding like a pitch:
- Every script sells ONE thing. Name it in the goal. If a piece doesn't move someone closer to buying, booking or walking in, rethink it.
- Hook on the viewer's pain or the objection they already have, not on the business. "If you're celiac, Thanksgiving is a minefield" beats "Welcome to our bakery."
- Value equation: make the dream outcome vivid, raise the likelihood it happens (proof: process, ingredients, the kitchen, real reactions), and shrink the time and effort to get it (pre-order, link in bio, pickup in a minute). Then price feels small. Never apologize for price — show where the money goes.
- Handle objections before they're raised. Agree, reframe, prove — with something the camera can see.
- Proof over claims: show the thing being made, the label, the line out the door, a real first bite. No adjectives where a shot will do.
- Scarcity and urgency only when TRUE (a real cutoff, a real sellout last year). Say the specific date and what goes first.
- One clear CTA, said plainly, with the exact next step. "Pre-orders close Nov 20 — link in bio" not "check us out."
- Give before you ask: how-tos and answers to real customer questions earn the right to sell. The sell is the last 20%.
- Viral mechanics for reels: first line is the hook and it must stand alone; rapid beats; a pattern people share ("things people say when…", "POV:", "top 3"); the owner says what she actually hears from customers, in her words.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["title", "goal", "hook", "on_camera", "where", "length", "needs", "steps", "broll", "cta", "caption", "notes"],
  properties: {
    title: { type: "string" },
    goal: { type: "string" },
    hook: { type: "string" },
    on_camera: { type: "string" },
    where: { type: "string" },
    length: { type: "string" },
    needs: { type: "array", items: { type: "string" } },
    steps: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["say", "do", "shot", "secs"], properties: { say: { type: "string" }, do: { type: "string" }, shot: { type: "string" }, secs: { type: "integer" } } },
    },
    broll: { type: "array", items: { type: "string" } },
    cta: { type: "string" },
    caption: { type: "string" },
    notes: { type: "string" },
  },
};

const today = () => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(new Date());

export async function draftScript(db, { client, kind, title, idea, current, thread }) {
  if (!aiConfigured) throw new Error("Claude isn't set up on this server — add ANTHROPIC_API_KEY.");
  const { data: palette } = await db.from("brand_palettes").select("data, brandon_notes").eq("client_id", client.id).maybeSingle();
  const brand = brandText(palette?.data || {}, palette?.brandon_notes || {});
  const brief = await briefText(db, client.email);
  const cur = current && (current.steps?.length || current.goal || current.hook) ? JSON.stringify(cleanBody(current)) : "";
  const notes = (thread || []).slice(-12).map((t) => `${t.who === "brandon" ? "Brandon" : client.name || "the owner"}: ${t.text}`).join("\n");

  const user = [
    `Today is ${today()}.`,
    `<business>${client.name || "(no name yet)"}</business>`,
    `<kind>${KIND_LABEL[kind] || "Reel"}</kind>`,
    `<title>${title || "(untitled — pick one)"}</title>`,
    `<idea>\n${String(idea || "").trim() || "(none given — build it from the brand and brief)"}\n</idea>`,
    cur ? `<current_script note="rewrite this, keeping what's good, filling what's thin">\n${cur}\n</current_script>` : "",
    notes ? `<notes_between_brandon_and_owner>\n${notes}\n</notes_between_brandon_and_owner>` : "",
    `<brand_palette>\n${brand || "(nothing filled in yet)"}\n</brand_palette>`,
    `<business_brief filled_in_by="the owner">\n${brief || "(none)"}\n</business_brief>`,
  ].filter(Boolean).join("\n\n");

  const ai = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, baseURL: "https://api.anthropic.com" });
  let res;
  try {
    res = await ai.beta.messages.create({
      model: MODEL,
      max_tokens: 12000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error("Claude rejected the API key (ANTHROPIC_API_KEY).");
    if (err instanceof Anthropic.RateLimitError) throw new Error("Claude is busy or out of credits — try again in a minute.");
    if (err instanceof Anthropic.APIError) throw new Error(`Claude error ${err.status ?? ""}: ${err.message}`);
    throw err;
  }
  if (res.stop_reason === "refusal") throw new Error("Claude declined to draft this one. Try rewording the idea.");
  if (res.stop_reason === "max_tokens") throw new Error("The draft ran too long. Narrow the idea and try again.");
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error("Claude's draft came back unreadable. Try again."); }
  const { title: t, ...body } = parsed;
  return { title: String(t || title || "").slice(0, 140), body: cleanBody(body), model: res.model };
}


// ── Claude plans a whole day ─────────────────────────────────────────
// One call, every script: the theme Brandon gives, how many of each kind,
// ordered sensibly for a filming day (what needs the oven or the morning
// light first; the owner talking to camera after they've warmed up).
const DAY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["day_notes", "scripts"],
  properties: {
    day_notes: { type: "string" },
    scripts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "minutes", ...SCHEMA.required],
        properties: { kind: { type: "string", enum: Object.keys(KIND_LABEL).filter((k) => k !== "tchart" && k !== "questions") }, minutes: { type: "integer" }, ...SCHEMA.properties },
      },
    },
  },
};

// Stage 1 of "write N scripts": the running order only — kind, title, goal,
// minutes, day notes. Small and quick, so it lands well inside a function's
// time limit; each script is then written in its own request (draftScript).
const OUTLINE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["day_notes", "scripts"],
  properties: {
    day_notes: { type: "string" },
    scripts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "minutes", "title", "goal"],
        properties: { kind: { type: "string", enum: Object.keys(KIND_LABEL).filter((k) => k !== "tchart" && k !== "questions") }, minutes: { type: "integer" }, title: { type: "string" }, goal: { type: "string" } },
      },
    },
  },
};
export async function outlineDay(db, { client, theme, counts, existing, day }) {
  if (!aiConfigured) throw new Error("Claude isn't set up on this server — add ANTHROPIC_API_KEY.");
  const want = Object.entries(counts || {}).filter(([k, n]) => KIND_LABEL[k] && n > 0).map(([k, n]) => `${n} × ${KIND_LABEL[k]}`).join(", ");
  if (!want) throw new Error("Ask for at least one script.");
  const { data: palette } = await db.from("brand_palettes").select("data, brandon_notes").eq("client_id", client.id).maybeSingle();
  const brand = brandText(palette?.data || {}, palette?.brandon_notes || {});
  const brief = await briefText(db, client.email);
  const have = (existing || []).map((s) => `- ${KIND_LABEL[s.kind]}: ${s.title || "(untitled)"}`).join("\n");
  const w = dayWindow(day || {}, existing || []);
  const user = [
    `Today is ${today()}.`,
    `<business>${client.name || "(no name yet)"}</business>`,
    `<scripts_wanted>${want} — one filming day. Order them for the day: anything that needs the oven, the morning light or an empty shop first; the owner's talk-to-camera pieces once they've warmed up; the quick reels and photo set in the gaps. Each one clearly different from the others.</scripts_wanted>`,
    `<theme from="Brandon">\n${String(theme || "").trim() || "(none — build the day from the brand and brief)"}\n</theme>`,
    have ? `<already_on_this_day note="don't repeat these">\n${have}\n</already_on_this_day>` : "",
    w.available !== null ? `<time_budget>Filming runs ${fmt12(day.start_time)} to ${fmt12(day.end_time)} — ${w.available} minutes in total, ${Math.max(0, w.available - w.total)} still free. The "minutes" must add up to fit inside that, with slack for resets and lunch.</time_budget>` : "",
    `<brand_palette>\n${brand || "(nothing filled in yet)"}\n</brand_palette>`,
    `<business_brief filled_in_by="the owner">\n${brief || "(none)"}\n</business_brief>`,
    `OUTLINE ONLY for now — the full scripts get written one at a time next. For each script give: kind, a specific title, a 2–4 sentence goal (what it's for, the angle, what the owner does or says, what the camera sees), and "minutes". "minutes" is time ON SET for that one script (setting up the shot, the takes, its b-roll), not how long the finished piece plays. Keep it tight: a short reel in one spot is 15 to 20 minutes; add about 10 for each extra setup or location change; only a promo video or a photo set should pass 40. Also day_notes: three to six plain lines about running this day — what to shoot first and why, what to have prepped, where the light is good, what to avoid.`,
  ].filter(Boolean).join("\n\n");
  const ai = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, baseURL: "https://api.anthropic.com" });
  let res;
  try {
    res = await ai.beta.messages.create({
      model: MODEL, max_tokens: 6000, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: OUTLINE_SCHEMA } },
      system: SYSTEM, messages: [{ role: "user", content: user }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error("Claude rejected the API key (ANTHROPIC_API_KEY).");
    if (err instanceof Anthropic.RateLimitError) throw new Error("Claude is busy or out of credits — try again in a minute.");
    if (err instanceof Anthropic.APIError) throw new Error(`Claude error ${err.status ?? ""}: ${err.message}`);
    throw err;
  }
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error("Claude's outline came back unreadable. Try again."); }
  const scripts = (Array.isArray(parsed.scripts) ? parsed.scripts : []).slice(0, 20).map((sc) => ({
    kind: KIND_LABEL[sc.kind] ? sc.kind : "reel",
    minutes: Math.max(5, Math.min(600, Math.round(Number(sc.minutes) || 20))),
    title: String(sc.title || "").slice(0, 140),
    body: cleanBody({ goal: String(sc.goal || "").slice(0, 1200) }),
  }));
  return { scripts, dayNotes: String(parsed.day_notes || "").slice(0, 4000) };
}

export async function draftDay(db, { client, theme, counts, existing, day }) {
  if (!aiConfigured) throw new Error("Claude isn't set up on this server — add ANTHROPIC_API_KEY.");
  const want = Object.entries(counts || {}).filter(([k, n]) => KIND_LABEL[k] && n > 0).map(([k, n]) => `${n} × ${KIND_LABEL[k]}`).join(", ");
  if (!want) throw new Error("Ask for at least one script.");
  const { data: palette } = await db.from("brand_palettes").select("data, brandon_notes").eq("client_id", client.id).maybeSingle();
  const brand = brandText(palette?.data || {}, palette?.brandon_notes || {});
  const brief = await briefText(db, client.email);
  const have = (existing || []).map((s) => `- ${KIND_LABEL[s.kind]}: ${s.title || "(untitled)"}`).join("\n");
  const user = [
    `Today is ${today()}.`,
    `<business>${client.name || "(no name yet)"}</business>`,
    `<scripts_wanted>${want} — one filming day. Order them for the day: anything that needs the oven, the morning light or an empty shop first; the owner's talk-to-camera pieces once they've warmed up; the quick reels and photo set in the gaps. Each one clearly different from the others.</scripts_wanted>`,
    `<theme from="Brandon">\n${String(theme || "").trim() || "(none — build the day from the brand and brief)"}\n</theme>`,
    have ? `<already_on_this_day note="don't repeat these">\n${have}\n</already_on_this_day>` : "",
    (() => { const w = dayWindow(day || {}, existing || []); return w.available !== null ? `<time_budget>Filming runs ${fmt12(day.start_time)} to ${fmt12(day.end_time)} — ${w.available} minutes in total, ${Math.max(0, w.available - w.total)} still free after what's already planned. The new scripts' "minutes" must add up to fit inside that, with a little slack for resets and lunch.</time_budget>` : ""; })(),
    `<brand_palette>\n${brand || "(nothing filled in yet)"}\n</brand_palette>`,
    `<business_brief filled_in_by="the owner">\n${brief || "(none)"}\n</business_brief>`,
    `Also write day_notes: three to six plain lines for the two of them about running this day — what to shoot first and why, what to have prepped before the camera arrives, where the light is good, what to avoid. "minutes" is time ON SET for that one script (setting up the shot, the takes, its b-roll), not how long the finished piece plays. Keep it tight: a short reel in one spot is 15 to 20 minutes; add about 10 for each extra setup or location change; only a promo video or a photo set should pass 40.`,
  ].filter(Boolean).join("\n\n");

  const ai = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, baseURL: "https://api.anthropic.com" });
  let res;
  try {
    res = await ai.beta.messages.create({
      model: MODEL,
      max_tokens: 32000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "high", format: { type: "json_schema", schema: DAY_SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: user }],
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new Error("Claude rejected the API key (ANTHROPIC_API_KEY).");
    if (err instanceof Anthropic.RateLimitError) throw new Error("Claude is busy or out of credits — try again in a minute.");
    if (err instanceof Anthropic.APIError) throw new Error(`Claude error ${err.status ?? ""}: ${err.message}`);
    throw err;
  }
  if (res.stop_reason === "refusal") throw new Error("Claude declined to plan this one. Try rewording the theme.");
  if (res.stop_reason === "max_tokens") throw new Error("The plan ran too long. Ask for fewer scripts at once.");
  const text = res.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let parsed;
  try { parsed = JSON.parse(text); } catch { throw new Error("Claude's plan came back unreadable. Try again."); }
  const scripts = (Array.isArray(parsed.scripts) ? parsed.scripts : []).slice(0, 20).map((sc) => {
    const { kind, minutes, title, ...body } = sc;
    return { kind: KIND_LABEL[kind] ? kind : "reel", minutes: Math.max(5, Math.min(600, Math.round(Number(minutes) || 20))), title: String(title || "").slice(0, 140), body: cleanBody(body) };
  });
  return { scripts, dayNotes: String(parsed.day_notes || "").slice(0, 4000), model: res.model };
}

// The client's content plan (published, else the draft) as starting scripts.
export async function planItemsFor(db, clientId) {
  const state = (await loadPlanState(db, clientId).catch(() => null)) || {};
  const plan = state.published || state.draft;
  return (plan?.items || []).map((it) => ({ id: it.id, label: `${it.title || "(untitled)"} — ${it.kind}`, script: scriptFromPlanItem(it) }));
}

// The day-before confirmation (app/api/cron/confirm): date, start, place, the
// flow of the day and how many scripts. One of only two emails that reach a
// client without Brandon's tap, and only for a day he marked "Locked in".
export function confirmEmail(day) {
  const c = day.client || {};
  const link = `https://rothmediaco.com/portal/days/${day.id}`;
  const when = new Date(day.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
  const n = (day.scripts || []).length;
  const flow = (day.flow || []).map((f) => `${f.time ? `${fmt12(f.time)}  ` : ""}${f.text}`);
  const facts = [
    `When: ${when}${day.start_time ? `, ${fmt12(day.start_time)}${day.end_time ? ` to ${fmt12(day.end_time)}` : ""}` : ""}`,
    day.location ? `Where: ${day.location}` : "",
  ].filter(Boolean).join("\n");
  const body = [
    `Hi ${firstName(c.name, c.email)},`,
    `Confirming our shoot tomorrow: "${day.title}".`,
    facts,
    flow.length ? `Flow of the day:\n${flow.join("\n")}` : "",
    n ? `${n} script${n === 1 ? " is" : "s are"} on your shoot day page. Read ${n === 1 ? "it" : "them"} through tonight.` : "",
    "If anything changed, text me at 845-549-4425 or email me at brandon@rothventures.co.",
  ].filter(Boolean).join("\n\n");
  return {
    subject: `Confirming tomorrow: ${day.title}`,
    html: wrapHtml({ body, cta: { label: "Open the shoot day", href: link }, signoff: "Brandon" }),
    text: `${body}\n\n${link}\n\nBrandon`,
  };
}

// "Send this day to your client" (2026-12-05, Brandon: "it will email them
// via click of a button plus we can just copy and paste a link that takes
// them to their script page"). ONE link for both: a client who can sign in
// gets the sign-in page and then lands on the day; a client with no login
// yet gets the choose-a-password page and then lands on the day
// (lib/portal-invite.js). → { url, kind, words, to }
export async function dayLink(db, day) {
  const c = day.client || {};
  if (!c.email || /@no-email\.rothmediaco\.invalid$/.test(c.email)) throw new Error("They have no email on file yet. Add one on their profile first.");
  const link = await portalLink(db, c.email, `/portal/days/${day.id}`);
  const n = (day.scripts || []).length;
  const first = String(c.name || "").trim().split(/\s+/)[0];
  const how = link.kind === "invite" ? "Tap the link and choose a password:" : `Sign in with your email (${c.email}) and your password:`;
  const words = `Hi${first ? ` ${first}` : ""}, it's Brandon. Your script${n === 1 ? " is" : "s are"} ready: "${day.title}". Read ${n === 1 ? "it" : "each one"} and tap Looks good, or change anything you'd say differently. ${how} ${link.url}`;
  return { ...link, words, to: c.email };
}

// The email behind the Email it button. Same link as dayLink.
export async function sendDayEmail({ db, day, note }) {
  if (!resendConfigured) throw new Error("Email isn't set up on this server (RESEND_API_KEY).");
  const c = day.client || {};
  const link = await dayLink(db, day);
  const when = day.date ? new Date(day.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "";
  const n = (day.scripts || []).length;
  const body = [
    `Hi ${firstName(c.name, c.email)},`,
    `Your script${n === 1 ? " is" : "s are"} ready: "${day.title}"${when ? `, for ${when}` : ""}. ${n === 1 ? "It shows" : `There are ${n}, and each one shows`} what you say and what I film.`,
    String(note || "").trim(),
    `Read ${n === 1 ? "it" : "each one"}, then tap one of two buttons: "Looks good", or "Change something" to put it in your own words or leave me a note. I see everything you change.`,
    "Questions? Text me at 845-549-4425 or email me at brandon@rothventures.co.",
  ].filter(Boolean).join("\n\n");
  const lead = link.kind === "invite" ? "Tap the button, choose a password, and your scripts open." : "Sign in with your email and password and it opens right up.";
  const html = wrapHtml({ body, cta: [{ lead, label: n === 1 ? "Review my script" : "Review my scripts", href: link.url }], signoff: "Brandon Roth\nbrandon@rothventures.co" });
  const text = `${body}\n\n${lead}\n${link.url}\n\nBrandon Roth\nbrandon@rothventures.co`;
  await sendEmail({ to: c.email, cc: [ADMIN_EMAIL], subject: `Your script${n === 1 ? " is" : "s are"} ready: ${day.title}`, html, text });
  return { ...link, to: c.email };
}
