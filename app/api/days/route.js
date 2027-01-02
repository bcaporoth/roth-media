import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabase-admin";
import { whoAmI, canOpen, loadDay, dayForClient, draftScript, outlineDay, draftDay, planItemsFor, sendDayEmail, dayLink, aiConfigured } from "../../../lib/scripts-server";
import { cleanScriptPatch, cleanDayPatch, cleanDayBrief, cleanShootPlan, planMissing, cleanBody, cleanStep, cleanLine, isUuid, KIND_LABEL, STATUS_LABEL, STYLE_LABEL, toTchart, scriptFromTemplate, versionOp, versionOf, historyOf, withoutHistory, snapshot, hasWords } from "../../../lib/scripts";
import { seedChecklist, checklistFromPlaybook } from "../../../lib/shoot-guides";
import { standInEmail } from "../../../lib/no-email";
import { loadPlaybook } from "../../../lib/playbook";
import { baselineScripts } from "../../../lib/baseline-day";
import { resendConfigured, sendEmail } from "../../../lib/resend";
import { LEAD_ALERT_TO, leadAlertEmail } from "../../../lib/studio-emails";
import { wrapHtml } from "../../../lib/client-email";
import { isGood, needsClient, withoutGood, wordsKey } from "../../../lib/client-script";
import { cleanShotOrder, rekeyShots } from "../../../lib/shots";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // a Claude draft can take a minute

const bad = (error, status = 422) => NextResponse.json({ error }, { status });
const now = () => new Date().toISOString();
// A project hidden from the client does not open for them (portal/days/[dayId]),
// so its link is never handed out: Brandon is told to show it first.
const hiddenFrom = (day) => { const who = String(day.client?.name || "").trim().split(/\s+/)[0] || "your client"; return day.show_client === false ? `This project is hidden from ${who}, so the link would not open for them. Tap "Hidden from ${who}" at the top of this page first, then try again.` : ""; };
// "Looks good": the client is happy with a script as it reads now (lib/client-script.js).
const goodNote = (script) => ({ who: "client", good: true, text: "Looks good", at: now(), v: versionOf(script.body), key: wordsKey(script) });
// Tell Brandon by email when a client leaves a note, or has been through every
// script. Only ever to him. A failed email never fails their save.
async function tellBrandon(day, subject, body) {
  if (!resendConfigured) return;
  try { await sendEmail({ to: LEAD_ALERT_TO, subject, text: body, html: wrapHtml({ body, cta: { label: "Open the scripts", href: `https://rothmediaco.com/portal/admin/clients/${day.client_id}/days/${day.id}` } }) }); } catch {}
}
async function tellIfAllRead(day, script) {
  const after = day.scripts.map((s) => (s.id === script.id ? script : s));
  if (!day.scripts.some(needsClient) || after.some(needsClient)) return;
  const who = day.client?.name || "Your client";
  const ok = after.filter(isGood).length;
  await tellBrandon(day, `${who} went through every script: ${day.title}`, `${who} went through every script for "${day.title}". ${ok} of ${after.length} marked "Looks good"${ok < after.length ? ". The others have a note for you or are already filmed" : ""}.`);
}
const clip = (v, n) => String(v ?? "").slice(0, n);

// Shoot days + scripts — ONE route for Brandon (Studio) and the client
// (portal). Every action checks who is asking and that the day is theirs.
//   day-create (both — a client only for themselves; theirs stays off
//               Brandon's Shoots calendar and emails him instead)
//   day-update (both)         day-delete (Brandon)
//   script-add (both)         script-save (both, rev-checked)
//   script-delete (Brandon; client only their own)   script-order (both)
//   script-good (client only: "Looks good")
//   script-note (both)        script-draft (Brandon — Claude writes it)
//   load (both) — the day + scripts, for refreshes
// The day's questions and the shot order share one column. Written only if
// nothing changed it since it was read, so two saves at once both count.
async function saveBrief(db, dayId, change) {
  for (let i = 0; i < 5; i++) {
    const { data: row, error } = await db.from("shoot_days").select("brief, updated_at").eq("id", dayId).single();
    if (error) throw new Error(/brief/.test(error.message) ? "Run supabase/day-brief.sql once in the Supabase SQL editor first." : error.message);
    const brief = change(row.brief || {});
    const { data, error: e2 } = await db.from("shoot_days").update({ brief, updated_at: now() }).eq("id", dayId).eq("updated_at", row.updated_at).select("id");
    if (e2) throw new Error(e2.message);
    if (data?.length) return brief;
  }
  throw new Error("Someone else is changing this day. Try again.");
}
// The calendar entry behind a dated shoot day: create it once (with the
// Content Day prep lists from the playbook), then keep it in step.
async function syncShoot(db, day, next) {
  let shootId = day.shoot_id || null;
  try {
    const row = { title: next.title, kind: "business", client_name: day.client?.name || "", client_email: day.client?.email || "", date: next.date, start_time: next.start_time || "", address: next.location || "" };
    // An existing shoot keeps its own kind and client (a wedding's day page must
    // not turn the wedding into a "business" shoot) — only the day's facts move.
    if (shootId) await db.from("shoots").update({ title: row.title, date: row.date, start_time: row.start_time, address: row.address }).eq("id", shootId);
    else {
      let checklist = [];
      try { const { lists } = await loadPlaybook(db); checklist = checklistFromPlaybook(lists, "business"); } catch {}
      if (!checklist.length) checklist = seedChecklist("business");
      const { data: sh } = await db.from("shoots").insert({ ...row, status: "planned", checklist }).select("id").single();
      if (sh) { shootId = sh.id; await db.from("shoot_days").update({ shoot_id: sh.id }).eq("id", day.id); }
    }
  } catch {}
  return shootId;
}

export async function POST(request) {
  const me = await whoAmI();
  if (!me) return bad("Sign in first", 401);
  const body = await request.json().catch(() => ({}));
  const db = supabaseAdmin();

  try {
    if (body.action === "day-create") {
      // 2026-12-02, Brandon: "I should technically be the only one who can
      // start a new project." (Clients could since 2026-11-08.) His projects
      // show on the client's portal for them to open.
      if (me.role !== "brandon") return bad("Only Brandon starts a project. Ask him and it will show up here.", 403);
      const byClient = false;
      if (!isUuid(body.clientId)) return bad("Bad client");
      const { data: client } = await db.from("clients").select("id").eq("id", body.clientId).maybeSingle();
      if (!client) return bad("Client not found", 404);
      // A job (2026-12-17, "everything I do is a project"): a website, a
      // listing edit, anything with no scripts and no poses. It stays off the
      // Shoots calendar and holds its gallery, quote, bills and forms.
      const job = body.kind === "job";
      const patch = cleanDayPatch({ title: body.title || (job ? "Project" : "Shoot day"), date: body.date, start_time: body.start_time || (job ? "" : "09:00"), end_time: body.end_time, location: body.location });
      // Started from a shoot that's already on the calendar → tie the day to it, no second entry.
      const shootId = isUuid(body.shootId) ? body.shootId : null;
      const { data, error } = await db.from("shoot_days").insert({ client_id: client.id, ...patch, ...(shootId ? { shoot_id: shootId } : {}), ...(job ? { kind: "job" } : {}) }).select("id").single();
      if (error && job && /kind/.test(error.message)) throw new Error("Run supabase/projects-everywhere.sql once in the Supabase SQL editor first.");
      if (error) throw new Error(/shoot_days/.test(error.message) ? "Run supabase/shoot-days.sql once in the Supabase SQL editor first." : error.message);
      // 2026-12-02, Brandon: the starter set (the Pinned Three + the B-roll
      // basics) "doesn't necessarily need to be inside of here". A first shoot
      // day no longer fills itself. The set lives in the Playbook (Go-to
      // scripts) and comes onto a day only when he taps "+ Use my go-to
      // scripts" (the goto-add action below).
      // A client started it: tell Brandon, and leave his Shoots calendar alone
      // until he sets the time (his first date edit puts it on there).
      if (byClient) {
        if (resendConfigured) {
          try {
            const { data: who } = await db.from("clients").select("name, email, phone").eq("id", client.id).maybeSingle();
            const when = patch.date ? new Date(patch.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) : "no date yet";
            await sendEmail({ to: LEAD_ALERT_TO, ...leadAlertEmail({ kind: "shoot day", name: who?.name || who?.email, email: who?.email, phone: who?.phone, subject: `${who?.name || who?.email} started a shoot day — ${when}`, summary: "They started it from their calendar. Open it to write the scripts together.", fields: [["Day", patch.title || "Shoot day"], ["Date", when], ["Open it", `rothmediaco.com/portal/admin/clients/${client.id}/days/${data.id}`]] }) });
          } catch {}
        }
        return NextResponse.json({ ok: true, id: data.id });
      }
      // Dated from the start → it's on the Shoots calendar right away.
      if (patch.date && !shootId && !job) {
        const { data: who } = await db.from("clients").select("name, email").eq("id", client.id).maybeSingle();
        await syncShoot(db, { id: data.id, shoot_id: null, client: who || {} }, { ...patch });
      }
      return NextResponse.json({ ok: true, id: data.id });
    }

    // One layer everywhere (2026-11-16): any shoot opens into a day page. Finds
    // the shoot's day, or makes one — on the client the shoot names (matched by
    // email, then by name; added to the roster if they are new).
    if (body.action === "day-for-shoot") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (!isUuid(body.shootId)) return bad("Bad shoot");
      const { data: sh } = await db.from("shoots").select("id, title, date, start_time, address, client_name, client_email, client_phone").eq("id", body.shootId).maybeSingle();
      if (!sh) return bad("Shoot not found", 404);
      const { data: have } = await db.from("shoot_days").select("id, client_id").eq("shoot_id", sh.id).limit(1).maybeSingle();
      if (have) return NextResponse.json({ ok: true, id: have.id, clientId: have.client_id });
      const email = String(sh.client_email || "").trim().toLowerCase();
      const name = String(sh.client_name || "").replace(/\s+/g, " ").trim().slice(0, 80);
      let client = null;
      if (email) ({ data: client } = await db.from("clients").select("id, email").eq("email", email).maybeSingle());
      if (!client && name) {
        const { data: byName } = await db.from("clients").select("id, email").ilike("name", name).limit(2);
        if ((byName || []).length === 1) client = byName[0];
      }
      if (!client) {
        if (!email && !name) return bad("Add a client name to this shoot first (Edit details), then open the day.");
        const { data: made, error: cErr } = await db.from("clients").insert({ email: email || standInEmail(name), name: name || email.split("@")[0], ...(sh.client_phone ? { phone: String(sh.client_phone).slice(0, 40) } : {}) }).select("id, email").single();
        if (cErr) throw new Error(cErr.message);
        client = made;
      }
      // A shoot with no email joins that client's list (profiles match shoots by email).
      if (!email && client.email) await db.from("shoots").update({ client_email: client.email }).eq("id", sh.id);
      const patch = cleanDayPatch({ title: sh.title || "Shoot day", date: sh.date || "", start_time: sh.start_time || "", location: sh.address || "" });
      const { data: day, error: dErr } = await db.from("shoot_days").insert({ client_id: client.id, shoot_id: sh.id, ...patch }).select("id").single();
      if (dErr) throw new Error(dErr.message);
      return NextResponse.json({ ok: true, id: day.id, clientId: client.id });
    }

    // Everything else needs a day this person may open.
    const day = await loadDay(db, body.dayId);
    if (!day || !canOpen(me, day)) return bad("Not found", 404);

    // A client gets the client's copy on a refresh too (no camera reminders, no
    // unlocked flow, none of Brandon's day answers), the same as the page gives them.
    if (body.action === "load") return NextResponse.json({ ok: true, day: me.role === "brandon" ? day : dayForClient(day) });

    // Brandon's answers to the day's questions (lib/scripts.js DAY_BRIEF).
    if (body.action === "day-brief") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      const brief = await saveBrief(db, day.id, (old) => ({ ...cleanDayBrief(body.brief || {}), ...(old.shots ? { shots: cleanShotOrder(old.shots) } : {}) }));
      return NextResponse.json({ ok: true, brief });
    }

    // The filming order of the shots (lib/shots.js), kept beside the day's questions.
    if (body.action === "shot-order") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      const shots = cleanShotOrder(body.shots);
      await saveBrief(db, day.id, (old) => ({ ...cleanDayBrief(old), shots }));
      return NextResponse.json({ ok: true, shots });
    }

    // Plan Your Shoot (lib/scripts.js SHOOT_PLAN): ONE set of answers that
    // Brandon and the client both see and both edit (2026-12-02, Brandon: "the
    // thing that is synonymous between myself and the client. We can both edit
    // if we need to"). They stay on this project and nowhere else.
    //   - The client sends the whole form, every needed question answered.
    //   - Brandon saves as he types, any amount, and only the boxes he touched
    //     (`only`), so a page he left open never wipes what the client sent.
    // It counts as answered (sent_at) the first time every needed question
    // has an answer, whoever wrote it.
    if (body.action === "day-plan") {
      const sentIn = cleanShootPlan(body.answers || {});
      const only = me.role === "brandon" && Array.isArray(body.only) ? body.only.map(String) : null;
      const answers = only ? cleanShootPlan({ ...(day.plan?.answers || {}), ...Object.fromEntries(only.filter((id) => id in sentIn).map((id) => [id, sentIn[id]])) }) : sentIn;
      const complete = !planMissing(answers).length;
      if (me.role !== "brandon" && !complete) return bad("A few questions still need an answer.");
      const plan = { answers, sent_at: day.plan?.sent_at || (complete ? now() : null), updated_at: now(), by: me.role };
      const { error } = await db.from("shoot_days").update({ plan, updated_at: now() }).eq("id", day.id);
      if (error) throw new Error(/plan/.test(error.message) ? "Run supabase/shoot-plan.sql once in the Supabase SQL editor first." : error.message);
      return NextResponse.json({ ok: true, plan });
    }

    if (body.action === "day-update") {
      const patch = cleanDayPatch(body.patch || {});
      // Clients can change notes and nothing else about the day.
      const allowed = me.role === "brandon" ? patch : (patch.notes !== undefined ? { notes: patch.notes } : {});
      if (!Object.keys(allowed).length) return bad("Nothing to change");
      const { error } = await db.from("shoot_days").update({ ...allowed, updated_at: now() }).eq("id", day.id);
      if (error) throw new Error(error.message);
      // A dated day lives on the Shoots calendar too (prep sheet, night-before
      // email, drive time). Made once, then kept in step with the day.
      const next = { ...day, ...allowed };
      const shootId = me.role === "brandon" && next.date && day.kind !== "job" ? await syncShoot(db, day, next) : day.shoot_id || null;
      return NextResponse.json({ ok: true, shootId });
    }

    // Show this project on the client's portal, or keep it to Brandon.
    if (body.action === "day-show") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      const { error } = await db.from("shoot_days").update({ show_client: Boolean(body.show), updated_at: now() }).eq("id", day.id);
      if (error) throw new Error(/show_client/.test(error.message) ? "Run supabase/projects-everywhere.sql once in the Supabase SQL editor first." : error.message);
      return NextResponse.json({ ok: true, show: Boolean(body.show) });
    }

    // File one of the client's things under this project, or take it out:
    //   type gallery (galleries.day_id), agreement (a bill, signed quote or
    //   form: agreements.day_id), quote (one still waiting: submissions.utm.day_id).
    // Only that client's own things.
    if (body.action === "day-file") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (!isUuid(body.id)) return bad("Bad item");
      const to = body.on ? day.id : null;
      const email = String(day.client?.email || "").toLowerCase();
      const sqlHint = (e) => new Error(/day_id/.test(e.message) ? "Run supabase/projects-everywhere.sql once in the Supabase SQL editor first." : e.message);
      if (body.type === "gallery") {
        const { data, error } = await db.from("galleries").update({ day_id: to }).eq("id", body.id).eq("client_id", day.client_id).select("id");
        if (error) throw sqlHint(error);
        if (!data?.length) return bad("Not their gallery", 404);
      } else if (body.type === "agreement") {
        if (!email) return bad("This client has no email");
        const { data, error } = await db.from("agreements").update({ day_id: to }).eq("id", body.id).ilike("client_email", email).select("id");
        if (error) throw sqlHint(error);
        if (!data?.length) return bad("Not theirs", 404);
      } else if (body.type === "quote") {
        if (!email) return bad("This client has no email");
        const { data: row } = await db.from("submissions").select("id, utm").eq("id", body.id).eq("kind", "quote_offer").ilike("email", email).maybeSingle();
        if (!row) return bad("Not their quote", 404);
        const utm = { ...(row.utm || {}) };
        if (to) utm.day_id = to; else delete utm.day_id;
        const { error } = await db.from("submissions").update({ utm }).eq("id", row.id);
        if (error) throw new Error(error.message);
      } else return bad("Bad item");
      return NextResponse.json({ ok: true });
    }

    if (body.action === "day-delete") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      const { error } = await db.from("shoot_days").delete().eq("id", day.id);
      if (error) throw new Error(error.message);
      // withShoot: also take its entry off the Shoots calendar, so the day
      // doesn't come straight back when that shoot is opened.
      if (body.withShoot && day.shoot_id) await db.from("shoots").delete().eq("id", day.shoot_id).then((r) => r, () => null);
      return NextResponse.json({ ok: true });
    }

    // Brandon: Claude writes the whole day in one go — N scripts, ordered, plus day notes.
    if (body.action === "day-draft") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (!aiConfigured) return bad("Claude isn't set up on this server (ANTHROPIC_API_KEY).", 503);
      // Outline first (quick), saved at once as draft scripts; the page then
      // asks for each script's full text one request at a time (script-draft).
      const { scripts, dayNotes } = await outlineDay(db, { client: day.client, theme: body.theme, counts: body.counts, existing: day.scripts, day });
      let position = day.scripts.reduce((n, s) => Math.max(n, s.position + 1), 0);
      // Every script is a T-chart now (2026-11-08); the outline's kind becomes its style.
      const rows = scripts.map((sc) => ({ day_id: day.id, client_id: day.client_id, position: position++, ...cleanScriptPatch({ ...sc, kind: "tchart", body: toTchart(sc.kind, sc.body) }), created_by: "brandon", updated_by: "brandon" }));
      const { data: inserted, error } = await db.from("scripts").insert(rows).select("id");
      if (error) throw new Error(error.message);
      if (dayNotes && !day.notes) await db.from("shoot_days").update({ notes: dayNotes, updated_at: now() }).eq("id", day.id);
      return NextResponse.json({ ok: true, added: rows.length, newIds: (inserted || []).map((r) => r.id), day: await loadDay(db, day.id) });
    }

    // Brandon: the content plan's items, ready to drop in as scripts.
    if (body.action === "plan-items") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      return NextResponse.json({ ok: true, items: await planItemsFor(db, day.client_id) });
    }
    if (body.action === "plan-import") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      const want = new Set(Array.isArray(body.itemIds) ? body.itemIds.map(String) : []);
      const items = (await planItemsFor(db, day.client_id)).filter((it) => want.has(String(it.id)));
      if (!items.length) return bad("Pick at least one item");
      let position = day.scripts.reduce((n, s) => Math.max(n, s.position + 1), 0);
      const rows = items.map((it) => ({ day_id: day.id, client_id: day.client_id, position: position++, ...cleanScriptPatch({ ...it.script, kind: "tchart", body: toTchart(it.script.kind, it.script.body) }), created_by: "brandon", updated_by: "brandon" }));
      const { error } = await db.from("scripts").insert(rows);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, added: rows.length, day: await loadDay(db, day.id) });
    }

    // Brandon: the Pinned Three (2026-11-08). Makes sure this day has the three
    // pinned-post T-charts (reuses ones already titled "Pinned #1/2/3"), then
    // hands back what to ask Claude for each; the page drafts them one at a time
    // (script-draft), which reads the whole brand page and their brief.
    if (body.action === "pinned-start") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (!aiConfigured) return bad("Claude isn't set up on this server (ANTHROPIC_API_KEY).", 503);
      const { data: pal } = await db.from("brand_palettes").select("data").eq("client_id", day.client_id).maybeSingle();
      if (!pal) return bad("They don't have a brand page yet — open it from their Studio profile first.", 422);
      const b = pal.data?.business || {};
      const PINS = [
        { n: 1, title: "Pinned #1: Who we are", ask: "who they are, what they do, where, since when, and why they started", answer: b.pinned_who },
        { n: 2, title: "Pinned #2: Why people trust us", ask: "proof: years in business, reviews, numbers, results, the regulars who keep coming back", answer: b.pinned_trust },
        { n: 3, title: "Pinned #3: How to buy from us", ask: "the exact next step to buy: walk in, call, DM, order online or book, with where and when", answer: b.pinned_next },
      ];
      let position = day.scripts.reduce((n, s) => Math.max(n, s.position + 1), 0);
      const out = [];
      for (const p of PINS) {
        let sc = day.scripts.find((s) => new RegExp(`^Pinned #${p.n}\\b`).test(s.title || ""));
        if (!sc) {
          const { data, error } = await db.from("scripts").insert({ day_id: day.id, client_id: day.client_id, position: position++, kind: "tchart", title: p.title, status: "draft", minutes: 30, body: cleanBody({ style: "reel" }), created_by: "brandon", updated_by: "brandon" }).select("*").single();
          if (error) throw new Error(error.message);
          sc = data;
        }
        const idea = [
          `Pinned post #${p.n} of 3: one of the three posts that stay pinned at the top of their Instagram, the first things a new customer sees. This one is ${p.ask}.`,
          p.answer ? `Build it from their own answer on the brand page ("Pinned post #${p.n}"): ${String(p.answer).trim()}` : `They haven't answered "Pinned post #${p.n}" on the brand page yet — build it from the rest of the brand page and brief, and keep anything you're unsure of in [brackets] for them to fill in.`,
          "Use their real details (name, where, hours, products, reviews) from the brand page. 30–45 seconds, hook in the first 2 seconds, one clear call to action.",
        ].join("\n");
        out.push({ id: sc.id, title: sc.title || p.title, idea, answered: Boolean(p.answer) });
      }
      return NextResponse.json({ ok: true, pins: out, day: await loadDay(db, day.id) });
    }

    if (body.action === "day-send") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (hiddenFrom(day)) return bad(hiddenFrom(day));
      const r = await sendDayEmail({ db, day, note: body.note });
      return NextResponse.json({ ok: true, ...r });
    }
    // The link and the words for Copy it / Text it (nothing is sent).
    if (body.action === "day-link") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (hiddenFrom(day)) return bad(hiddenFrom(day));
      return NextResponse.json({ ok: true, ...(await dayLink(db, day)) });
    }

    // 2026-11-18, Brandon: "too much freedom for the clients for now. Allow
    // them to see the cards and only input their two cents on revisions."
    // A client may load the day, post a note on a card, and (2026-12-02,
    // Brandon: "they may edit the scripts as they'd like... but we must ensure
    // there is a form of version control") change a script's words. Adding,
    // removing, ordering and status stay Brandon's.
    if (me.role !== "brandon" && ["script-add", "script-delete", "script-order", "script-duplicate", "script-status", "script-tick"].includes(body.action)) {
      return bad("Only Brandon can do that. You can change the words of a script, or leave him a note on it.", 403);
    }

    if (body.action === "script-add") {
      const kind = KIND_LABEL[body.kind] ? body.kind : "tchart";
      const position = day.scripts.reduce((n, s) => Math.max(n, s.position + 1), 0);
      const patch = cleanScriptPatch({ title: body.title || "", kind, minutes: body.minutes ?? (kind === "recipe" || kind === "manual" ? 45 : kind === "photos" ? 30 : 20), body: body.body || {} });
      const { data, error } = await db.from("scripts").insert({ day_id: day.id, client_id: day.client_id, position, ...patch, created_by: me.role, updated_by: me.role }).select("*").single();
      if (error && /scripts_kind_check/.test(error.message)) return bad(`The database doesn't allow “${KIND_LABEL[kind]}” yet — run supabase/scripts-cards.sql in the Supabase SQL editor.`, 500);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, script: data });
    }

    // A Playbook shot list dropped onto the day as its own card (Brandon only).
    if (body.action === "template-add") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (!isUuid(body.listId)) return bad("Pick a shot list");
      const { data: list, error: e1 } = await db.from("playbook").select("title, notes, items, section").eq("id", body.listId).maybeSingle();
      if (e1) throw new Error(e1.message);
      if (!list || list.section !== "shots") return bad("That shot list is gone", 404);
      const tpl = scriptFromTemplate(list);
      if (!tpl.body.scenes.length) return bad("That shot list is empty. Add shots to it in the Playbook first.");
      const position = day.scripts.reduce((n, s) => Math.max(n, s.position + 1), 0);
      const { data, error } = await db.from("scripts").insert({ day_id: day.id, client_id: day.client_id, position, ...cleanScriptPatch(tpl), created_by: me.role, updated_by: me.role }).select("*").single();
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, script: data });
    }

    // Brandon's go-to scripts for a new business (lib/baseline-day.js), put on
    // this day by hand. Filled from their brand page when there is one; ones
    // already on the day (same title) are left alone.
    if (body.action === "goto-add") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      const { data: pal } = await db.from("brand_palettes").select("data").eq("client_id", day.client_id).maybeSingle();
      const have = new Set(day.scripts.map((sc) => sc.title));
      let position = day.scripts.reduce((n, sc) => Math.max(n, sc.position + 1), 0);
      // 2026-12-05, Brandon: "a dropdown of scripts, so I can just click one
      // instead of it just installing a bunch." `title` = add only that one.
      const only = typeof body.title === "string" ? body.title : "";
      const rows = baselineScripts(pal?.data || {}).filter((sc) => !have.has(sc.title) && (!only || sc.title === only)).map((sc) => ({ day_id: day.id, client_id: day.client_id, position: position++, status: "draft", created_by: "brandon", updated_by: "brandon", ...sc }));
      if (rows.length) {
        const { error } = await db.from("scripts").insert(rows);
        if (error) throw new Error(error.message);
      }
      return NextResponse.json({ ok: true, added: rows.length, day: await loadDay(db, day.id) });
    }

    const script = isUuid(body.scriptId) ? day.scripts.find((s) => s.id === body.scriptId) : null;
    if (["script-save", "script-delete", "script-note", "script-draft"].includes(body.action) && !script) return bad("Script not found", 404);

    // The client says a script is right as it reads. Refused when Brandon
    // changed it since they opened it, so nobody approves words they have not seen.
    if (body.action === "script-good") {
      if (me.role !== "client") return bad("Only the client can say it looks good", 403);
      if (!script) return bad("Script not found", 404);
      if (Number(body.rev) !== script.rev) return NextResponse.json({ error: "stale", script }, { status: 409 });
      const thread = [...withoutGood(script.thread), goodNote(script)].slice(-200);
      const { error } = await db.from("scripts").update({ thread }).eq("id", script.id);
      if (error) throw new Error(error.message);
      await tellIfAllRead(day, { ...script, thread });
      return NextResponse.json({ ok: true, thread });
    }

    // Film mode: tick a step, or move the status — no rev needed, nothing else changes.
    if (body.action === "script-tick") {
      if (!script) return bad("Script not found", 404);
      const b = cleanBody(script.body);
      const done = Boolean(body.done);
      if (body.question !== undefined) {
        const q = Number(body.question);
        if (!Number.isInteger(q) || !b.questions[q]) return bad("Bad question");
        b.questions[q] = { ...b.questions[q], done };
      } else if (body.broll !== undefined) {
        const i = Number(body.broll);
        if (!Number.isInteger(i) || !b.broll[i]) return bad("Bad B-roll shot");
        const got = new Set(b.broll_done || []);
        if (done) got.add(b.broll[i]); else got.delete(b.broll[i]);
        b.broll_done = [...got];
      } else if (body.scene !== undefined) {
        const sc = Number(body.scene), ln = Number(body.line);
        if (!Number.isInteger(sc) || !b.scenes[sc] || !Number.isInteger(ln) || !b.scenes[sc].lines[ln]) return bad("Bad line");
        b.scenes[sc].lines[ln] = { ...b.scenes[sc].lines[ln], ...(body.shot ? { got: done } : { done }) };
      } else {
        const i = Number(body.step);
        if (!Number.isInteger(i) || !b.steps[i]) return bad("Bad step");
        b.steps[i] = cleanStep({ ...b.steps[i], done });
      }
      const { data, error } = await db.from("scripts").update({ body: b, rev: script.rev + 1, updated_by: me.role, updated_at: now() }).eq("id", script.id).select("*").single();
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, script: data });
    }
    if (body.action === "script-status") {
      if (!script) return bad("Script not found", 404);
      if (!STATUS_LABEL[body.status]) return bad("Unknown status");
      const { data, error } = await db.from("scripts").update({ status: body.status, rev: script.rev + 1, updated_by: me.role, updated_at: now() }).eq("id", script.id).select("*").single();
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, script: data });
    }
    if (body.action === "script-duplicate") {
      if (!script) return bad("Script not found", 404);
      const position = day.scripts.reduce((n, s) => Math.max(n, s.position + 1), 0);
      const b = withoutHistory(script.body); b.broll_done = []; b.steps = b.steps.map((st) => ({ ...st, done: false }));
      b.scenes = b.scenes.map((sc) => ({ ...sc, lines: sc.lines.map((l) => cleanLine({ ...l, done: false, got: false })) }));
      b.questions = b.questions.map((q) => ({ ...q, done: false }));
      const { data, error } = await db.from("scripts").insert({ day_id: day.id, client_id: day.client_id, position, kind: script.kind, title: `${script.title || KIND_LABEL[script.kind]} (copy)`.slice(0, 140), status: "draft", minutes: script.minutes, body: b, created_by: me.role, updated_by: me.role }).select("*").single();
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, script: data });
    }

    if (body.action === "script-save") {
      // Two people, one script: a save built on an older rev is refused and
      // the newer copy comes back so the editor can show it.
      if (Number(body.rev) !== script.rev) return NextResponse.json({ error: "stale", script }, { status: 409 });
      // A client changes the name and the words, nothing else about the card.
      const sent = body.patch || {};
      const patch = cleanScriptPatch(me.role === "brandon" ? sent : { ...(sent.title !== undefined ? { title: sent.title } : {}), ...(sent.body !== undefined ? { body: sent.body } : {}) });
      if (!Object.keys(patch).length) return bad("Nothing to save");
      // Version control: the first time one person changes what the OTHER one
      // last wrote, the card as it was is kept whole as a version (v01, by
      // Brandon) and the change starts the next one (v02). Nothing is thrown
      // away, and Brandon can go back to any of them.
      const wordsChanged = (patch.body !== undefined && JSON.stringify(withoutHistory(patch.body)) !== JSON.stringify(withoutHistory(script.body))) || (patch.title !== undefined && patch.title !== (script.title || ""));
      const handoff = (script.updated_by === "client" || script.updated_by === "brandon") && script.updated_by !== me.role && wordsChanged && hasWords(script.body);
      // The editor never changes the saved versions: keep what the server has.
      const history = handoff ? snapshot(script, now()).history : (historyOf(script.body).length ? cleanBody(script.body).history : null);
      if (patch.body || handoff) patch.body = { ...withoutHistory(patch.body || script.body), ...(history ? { history } : {}) };
      // The client's own words look good to them, so they are not asked again.
      const good = me.role === "client" && body.good ? { thread: [...withoutGood(script.thread), goodNote({ ...script, ...patch })].slice(-200) } : {};
      const { data, error } = await db.from("scripts").update({ ...patch, ...good, rev: script.rev + 1, updated_by: me.role, updated_at: now() }).eq("id", script.id).eq("rev", script.rev).select("*").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) { const fresh = (await loadDay(db, day.id)).scripts.find((s) => s.id === script.id); return NextResponse.json({ error: "stale", script: fresh }, { status: 409 }); }
      // A reworded shot keeps its place in the filming order. The words are
      // saved by now, so a hiccup here never turns into "not saved".
      if (wordsChanged && day.brief?.shots?.length) {
        const moved = (shots) => rekeyShots(shots, script, data);
        if (JSON.stringify(moved(day.brief.shots)) !== JSON.stringify(cleanShotOrder(day.brief.shots))) await saveBrief(db, day.id, (old) => ({ ...old, ...(old.shots ? { shots: moved(old.shots) } : {}) })).catch(() => null);
      }
      if (body.good && me.role === "client") await tellIfAllRead(day, data);
      return NextResponse.json({ ok: true, script: data });
    }

    if (body.action === "script-delete") {
      if (me.role !== "brandon" && script.created_by !== "client") return bad("Only Brandon can remove this one — leave a note on it instead.", 403);
      const { error } = await db.from("scripts").delete().eq("id", script.id);
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "script-order") {
      const order = (Array.isArray(body.order) ? body.order : []).filter(isUuid);
      const ids = new Set(day.scripts.map((s) => s.id));
      if (!order.length || order.some((id) => !ids.has(id))) return bad("Bad order");
      const rest = day.scripts.map((s) => s.id).filter((id) => !order.includes(id));
      const all = [...order, ...rest];
      const results = await Promise.all(all.map((id, position) => db.from("scripts").update({ position }).eq("id", id)));
      const failed = results.find((r) => r.error);
      if (failed) throw new Error(failed.error.message);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "script-note") {
      const text = clip(body.text, 2000).trim();
      if (!text) return bad("Write something first");
      // Each note remembers which version it was written about.
      // A client's note takes back their "Looks good": they want something changed.
      const before = me.role === "client" ? withoutGood(script.thread) : Array.isArray(script.thread) ? script.thread : [];
      const thread = [...before, { who: me.role, text, at: now(), v: versionOf(script.body), ...(me.role === "client" ? { key: wordsKey(script) } : {}) }].slice(-200);
      const { error } = await db.from("scripts").update({ thread, updated_at: now() }).eq("id", script.id);
      if (error) throw new Error(error.message);
      if (me.role === "client") {
        const who = day.client?.name || "Your client";
        await tellBrandon(day, `${who} left a note on "${script.title || "a script"}"`, `${who} wrote on "${script.title || "a script"}" (${day.title}):\n\n${text}`);
        await tellIfAllRead(day, { ...script, thread });
      }
      return NextResponse.json({ ok: true, thread });
    }

    // Versions. All three are Brandon's.
    //   note-ok          he okays a client's note. If no new version was started
    //                    since that note, the card as it is gets kept (say v01)
    //                    and he is now working on the next one (v02).
    //   version-new      keep the card as it is and start the next version.
    //   version-restore  keep the card as it is, then bring an older version
    //                    back as the newest. Nothing is ever thrown away.
    if (["note-ok", "version-new", "version-restore"].includes(body.action)) {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (!script) return bad("Script not found", 404);
      if (body.rev !== undefined && Number(body.rev) !== script.rev) return NextResponse.json({ error: "stale", script }, { status: 409 });
      const at = now();
      const op = versionOp(script, body.action, { index: body.index, v: body.v }, at);
      if (op.error) return bad(op.error, op.code || 400);
      if (op.same) return NextResponse.json({ ok: true, script });
      const { up, thread, kept, cur } = op;
      const { data, error } = await db.from("scripts").update({ ...up, thread: thread.slice(-200) }).eq("id", script.id).eq("rev", script.rev).select("*").maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return NextResponse.json({ error: "stale", script }, { status: 409 });
      return NextResponse.json({ ok: true, script: data, kept, now: kept ? kept + 1 : cur });
    }

    if (body.action === "script-draft") {
      if (me.role !== "brandon") return bad("Not authorized", 403);
      if (!aiConfigured) return bad("Claude isn't set up on this server (ANTHROPIC_API_KEY).", 503);
      const isT = script.kind === "tchart";
      const cur = cleanBody(script.body);
      const style = isT ? (STYLE_LABEL[cur.style] && cur.style !== "questions" ? cur.style : "reel") : script.kind;
      const { title, body: drafted } = await draftScript(db, {
        client: day.client, kind: style, title: body.title ?? script.title, idea: body.idea, current: script.body, thread: script.thread,
      });
      // T-chart: Claude writes it as steps, laid out here as said | seen lines;
      // the style and any interview questions they already had are kept.
      const drafted2 = isT ? { ...toTchart(style, drafted), style: cur.style || style, questions: cur.questions } : cleanBody(drafted);
      const next = { ...withoutHistory(drafted2), ...(cur.history ? { history: cur.history } : {}) }; // Claude's rewrite keeps the saved versions
      const { data, error } = await db.from("scripts").update({ title: title || script.title, body: next, rev: script.rev + 1, updated_by: "brandon", updated_at: now() }).eq("id", script.id).select("*").single();
      if (error) throw new Error(error.message);
      return NextResponse.json({ ok: true, script: data });
    }

    return bad("Unknown action", 400);
  } catch (err) {
    return bad(err.message || "Something went wrong", 500);
  }
}
