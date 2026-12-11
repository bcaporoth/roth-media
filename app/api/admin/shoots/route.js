import { NextResponse } from "next/server";
import { isAdminRequest } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { geocode, drive } from "../../../../lib/geo";
import { GUIDES, GEAR_BASE, seedChecklist, GROUPS, checklistFromPlaybook } from "../../../../lib/shoot-guides";
import { loadPlaybook } from "../../../../lib/playbook";
import { computeDues, dueFromDate } from "../../../../lib/delivery";
import { PLAYBOOK_IMG_RE, signItemPhotos } from "../../../../lib/r2";
import { loadProjectColors, saveProjectColor } from "../../../../lib/project-colors";

export const dynamic = "force-dynamic";

const deny = () => NextResponse.json({ error: "Not authorized" }, { status: 403 });
const bad = (msg, status = 422) => NextResponse.json({ error: msg }, { status });
const KINDS = new Set(Object.keys(GUIDES));
const STATUSES = new Set(["planned", "confirmed", "done", "cancelled"]);
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const isId = (v) => /^[0-9a-f-]{36}$/.test(String(v || ""));

// Delivery clock columns come from supabase/studio-2.sql. Until that's been
// run they don't exist: nothing here may select or write them in a way that
// breaks the shoots that already work.
const DELIVERY_COLS = ["sneak_due", "final_due", "sneak_delivered_at", "final_delivered_at"];
const hasDelivery = (row) => Boolean(row) && "final_delivered_at" in row;
const missingColumn = (error) => /column .* does not exist|could not find the .* column|schema cache/i.test(error?.message || "");
const NEEDS_SQL = "Run supabase/studio-2.sql once to turn on the delivery clock";
const sameTime = (a, b) => (a && b ? new Date(a).getTime() === new Date(b).getTime() : !a && !b);

// Pull a place out of a lead's fields: "where", "venue", "location", "business name and location", "address".
function addressFromFields(fields) {
  const rows = Array.isArray(fields) ? fields : [];
  const hit = rows.find(([k]) => /venue|address|location|where/i.test(String(k)));
  return hit ? String(hit[1] || "").trim() : "";
}
function dateFromFields(fields) {
  const rows = Array.isArray(fields) ? fields : [];
  const hit = rows.find(([k]) => /date|when/i.test(String(k)));
  return hit ? String(hit[1] || "").trim() : "";
}

async function locate(address) {
  const g = await geocode(address);
  if (!g) return { place_label: "", lat: null, lng: null, miles: null, drive_min: null };
  const d = await drive(g);
  return { place_label: (g.approximate ? "≈ " : "") + g.label, lat: g.lat, lng: g.lng, miles: d.miles, drive_min: d.minutes };
}

function clean(body, existing = {}) {
  const out = {};
  if (body.title !== undefined) { out.title = clip(body.title, 120); if (!out.title) throw new Error("Give the shoot a title"); }
  if (body.kind !== undefined) out.kind = KINDS.has(body.kind) ? body.kind : "other";
  if (body.status !== undefined) out.status = STATUSES.has(body.status) ? body.status : "planned";
  for (const k of ["client_name", "client_email", "client_phone", "time_note", "address"]) if (body[k] !== undefined) out[k] = clip(body[k], k === "address" ? 240 : 120);
  if (body.date !== undefined) { const d = clip(body.date, 10); if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error("Bad date"); out.date = d || null; }
  if (body.start_time !== undefined) { const t = clip(body.start_time, 5); if (t && !/^\d{2}:\d{2}$/.test(t)) throw new Error("Bad time"); out.start_time = t; }
  if (body.notes !== undefined) out.notes = clip(body.notes, 8000);
  if (body.checklist !== undefined)
    out.checklist = (Array.isArray(body.checklist) ? body.checklist : []).slice(0, 300).map((c) => {
      const group = GROUPS.includes(c.group) || c.group === "wrap" ? c.group : "shots";
      const time = group === "flow" && /^\d{2}:\d{2}$/.test(String(c.time || "")) ? c.time : "";
      const img = PLAYBOOK_IMG_RE.test(String(c.img || "")) ? c.img : "";
      // "wrap" = before-you-leave counters (day mode): need N, got M.
      const need = group === "wrap" ? Math.max(0, Math.min(20, Math.round(Number(c.need) || 0))) : 0;
      const got = group === "wrap" ? Math.max(0, Math.min(99, Math.round(Number(c.got) || 0))) : 0;
      return { text: clip(c.text, 600), done: Boolean(c.done), group, ...(time ? { time } : {}), ...(img ? { img } : {}), ...(group === "wrap" ? { need, got } : {}) };
    }).filter((c) => c.text);
  if (body.gallery_id !== undefined) out.gallery_id = /^[0-9a-f-]{36}$/.test(String(body.gallery_id || "")) ? body.gallery_id : null;
  if (body.client_visible !== undefined) out.client_visible = Boolean(body.client_visible);
  if (body.scene_ids !== undefined) out.scene_ids = (Array.isArray(body.scene_ids) ? body.scene_ids : []).filter((x) => /^[0-9a-f-]{36}$/.test(String(x))).slice(0, 60);
  if (body.callsheet !== undefined && typeof body.callsheet === "object") {
    const c = body.callsheet || {};
    const tm = (v) => (/^\d{2}:\d{2}$/.test(String(v || "")) ? v : "");
    out.callsheet = {
      version: Math.max(0, Math.round(Number(c.version) || 0)), issued_at: c.issued_at || null,
      general_call: tm(c.general_call), first_shot: tm(c.first_shot), wrap_est: tm(c.wrap_est),
      crew: (Array.isArray(c.crew) ? c.crew : []).slice(0, 40).map((x) => ({ staff_id: String(x.staff_id || "").slice(0, 36), call: tm(x.call), note: clip(x.note, 200), on: x.on !== false, confirmed_at: x.confirmed_at || null })),
      cast: (Array.isArray(c.cast) ? c.cast : []).slice(0, 40).map((x) => ({ person_id: String(x.person_id || "").slice(0, 36), call: tm(x.call), note: clip(x.note, 200) })),
      meals: clip(c.meals, 400), notes: clip(c.notes, 2000), advance: clip(c.advance, 600), walkie: clip(c.walkie, 80), safety: clip(c.safety, 800), hospital: clip(c.hospital, 200), parking: clip(c.parking, 300), production_phone: clip(c.production_phone, 40),
    };
  }
  if (body.location_id !== undefined) out.location_id = /^[0-9a-f-]{36}$/.test(String(body.location_id || "")) ? body.location_id : null;
  if (body.project_id !== undefined) out.project_id = /^[0-9a-f-]{36}$/.test(String(body.project_id || "")) ? body.project_id : null;
  if (body.submission_id !== undefined) out.submission_id = /^[0-9a-f-]{36}$/.test(String(body.submission_id || "")) ? body.submission_id : null;
  return out;
}

export async function GET() {
  if (!(await isAdminRequest())) return deny();
  const db = supabaseAdmin();
  const [{ data: shoots, error }, { data: leads }, { data: galleries }, playbook] = await Promise.all([
    db.from("shoots").select("*").order("date", { ascending: true, nullsFirst: false }),
    db.from("submissions").select("id, created_at, kind, name, email, phone, summary, fields, status").in("status", ["new", "contacted", "booked"]).not("kind", "in", "(partner,partner_lead,partner_month,call,discovery,intake_sent,coupon,quote_offer,quote_settings,plate)").order("created_at", { ascending: false }).limit(60),
    db.from("galleries").select("id, title").order("created_at", { ascending: false }),
    loadPlaybook(db),
  ]);
  // The script days (T-charts) behind each shoot, and which client each
  // shoot's email belongs to — so the Shoots page can open or start one.
  const [{ data: dayRows }, { data: clientRows }] = await Promise.all([
    db.from("shoot_days").select("id, client_id, shoot_id, title, date, status").not("shoot_id", "is", null),
    db.from("clients").select("id, email, name, phone"),
  ]);
  const scriptCounts = {};
  if ((dayRows || []).length) {
    const { data: counts } = await db.from("scripts").select("day_id, status").in("day_id", dayRows.map((d) => d.id));
    for (const c of counts || []) { scriptCounts[c.day_id] = scriptCounts[c.day_id] || { n: 0, ready: 0 }; scriptCounts[c.day_id].n += 1; if (c.status !== "draft") scriptCounts[c.day_id].ready += 1; }
  }
  const days = (dayRows || []).map((d) => ({ ...d, scripts: scriptCounts[d.id]?.n || 0, ready: scriptCounts[d.id]?.ready || 0, href: `/portal/admin/clients/${d.client_id}/days/${d.id}` }));
  const clientByEmail = Object.fromEntries((clientRows || []).filter((c) => c.email).map((c) => [c.email.toLowerCase(), c.id]));
  if (error) return bad(/relation .* does not exist/i.test(error.message) ? "Run supabase/shoots.sql first" : error.message, 500);
  // Is the delivery clock switched on (studio-2.sql run)? Rows carry the
  // columns when it is; with no rows yet, ask the table directly.
  let deliveryReady = (shoots || []).length ? hasDelivery(shoots[0]) : null;
  if (deliveryReady === null) {
    const probe = await db.from("shoots").select("final_delivered_at").limit(1);
    deliveryReady = !probe.error;
  }
  // Reference photos on checklist / playbook items go out with signed links.
  const withPhotos = async (rows, field) => Promise.all((rows || []).map(async (r) => ({ ...r, [field]: await signItemPhotos(r[field]) })));
  // Projects (the job above the dates), so a shoot can be filed under one from
  // a client's profile. Light list only; the project page loads the rest.
  const { data: projects } = await db.from("projects").select("id, title, status, client_id, client_email").order("created_at", { ascending: true }).then((r) => r, () => ({ data: [] }));
  const { colors: pcolors } = await loadProjectColors(db).catch(() => ({ colors: {} }));
  return NextResponse.json({
    projects: (projects || []).map((p) => ({ ...p, color: pcolors[p.id] || "" })),
    shoots: await withPhotos(shoots, "checklist"),
    delivery: { ready: deliveryReady },
    days,
    clientByEmail,
    // Every client, for the "who is it for" search on New shoot.
    clients: (clientRows || []).filter((c) => c.name || c.email).map((c) => ({ id: c.id, name: c.name || "", email: c.email || "", phone: c.phone || "" })),
    leads: (leads || []).map((l) => ({ ...l, address: addressFromFields(l.fields), when: dateFromFields(l.fields), fields: undefined })),
    galleries: galleries || [],
    guides: { ...GUIDES, __base: GEAR_BASE },
    playbook: await withPhotos(playbook.lists, "items"),
  });
}

export async function POST(request) {
  if (!(await isAdminRequest())) return deny();
  const body = await request.json().catch(() => ({}));
  const db = supabaseAdmin();

  try {
    // A project's calendar color (lib/project-colors.js). "" takes it off.
    if (body.action === "project-color") {
      if (!body.id) return bad("Bad request");
      const colors = await saveProjectColor(db, String(body.id), String(body.color || ""));
      return NextResponse.json({ ok: true, colors });
    }
    if (body.action === "create") {
      const row = clean(body);
      if (!row.title) return bad("Give the shoot a title");
      if (!row.checklist?.length) {
        const { lists } = await loadPlaybook(db);
        row.checklist = checklistFromPlaybook(lists, row.kind || "other");
        if (!row.checklist.length) row.checklist = seedChecklist(row.kind || "other");
        // A type with no playbook lists of its own yet (documentary, before its
        // starter lists are added) still gets the built-in guide for it.
        else if (!(lists || []).some((l) => l.kind === row.kind && l.auto)) {
          const have = new Set(row.checklist.map((c) => `${c.group}|${c.text}`));
          for (const c of seedChecklist(row.kind || "other")) if (!have.has(`${c.group}|${c.text}`)) row.checklist.push(c);
        }
      }
      // Shots pulled from the client's brief (non-negotiable, must-haves) lead the shot list.
      const fromBrief = (Array.isArray(body.brief_shots) ? body.brief_shots : []).slice(0, 20).map((t) => clip(t, 240)).filter(Boolean);
      if (fromBrief.length) {
        const have = new Set(row.checklist.map((c) => c.text));
        const extra = fromBrief.filter((t) => !have.has(t)).map((text) => ({ text, done: false, group: "shots" }));
        const i = row.checklist.findIndex((c) => c.group === "shots");
        row.checklist = i < 0 ? [...row.checklist, ...extra] : [...row.checklist.slice(0, i), ...extra, ...row.checklist.slice(i)];
      }
      if (row.address) Object.assign(row, await locate(row.address));
      const { data, error } = await db.from("shoots").insert(row).select("*").single();
      if (error) return bad(error.message, 500);
      return NextResponse.json({ shoot: { ...data, checklist: await signItemPhotos(data.checklist) } });
    }

    if (body.action === "update") {
      const { id } = body;
      if (!id) return bad("Bad request");
      const row = clean(body);
      row.updated_at = new Date().toISOString();
      const clockFields = ["status", "date", "kind", "start_time", "time_note"].some((k) => row[k] !== undefined) || body.final_due !== undefined;
      let cur = null;
      if (row.address !== undefined || clockFields) {
        const res = await db.from("shoots").select("*").eq("id", id).maybeSingle();
        cur = res.data || null;
      }
      if (row.address !== undefined) {
        if (!cur || cur.address !== row.address) Object.assign(row, row.address ? await locate(row.address) : { place_label: "", lat: null, lng: null, miles: null, drive_min: null });
      }
      // Delivery clock — only when the columns exist.
      if (clockFields && hasDelivery(cur)) {
        const next = { ...cur, ...row };
        if (body.final_due !== undefined) {
          // Brandon moved the due date by hand ("" puts it back on the promise).
          row.final_due = dueFromDate(body.final_due) || (next.status === "done" || cur.final_due ? computeDues(next).final_due : null);
        }
        const becameDone = row.status === "done" && cur.status !== "done";
        const basisChanged = ["date", "kind", "start_time", "time_note"].some((k) => row[k] !== undefined && row[k] !== cur[k]);
        if (becameDone || (basisChanged && (cur.sneak_due || cur.final_due || next.status === "done"))) {
          const fresh = computeDues(next);
          // Only replace a due date that was never set, or is still the one
          // worked out automatically — a date he moved by hand stays put.
          const auto = cur.date ? computeDues(cur) : null;
          if (!cur.sneak_due || !auto || sameTime(cur.sneak_due, auto.sneak_due)) row.sneak_due = fresh.sneak_due;
          if (row.final_due === undefined && (!cur.final_due || !auto || sameTime(cur.final_due, auto.final_due))) row.final_due = fresh.final_due;
        }
      } else if (body.final_due !== undefined && cur && !hasDelivery(cur)) {
        return NextResponse.json({ error: NEEDS_SQL, needsMigration: true }, { status: 409 });
      }
      let { data, error } = await db.from("shoots").update(row).eq("id", id).select("*").single();
      if (error && missingColumn(error) && DELIVERY_COLS.some((k) => k in row)) {
        // Columns vanished between the read and the write — save the rest.
        for (const k of DELIVERY_COLS) delete row[k];
        ({ data, error } = await db.from("shoots").update(row).eq("id", id).select("*").single());
      }
      if (error) return bad(error.message, 500);
      // A moved shoot takes its shoot day (the scripts page) with it, so the
      // client's calendar and the day page show the new date too.
      if (row.date !== undefined && cur && cur.date !== data.date) {
        try { await db.from("shoot_days").update({ date: data.date || null, updated_at: new Date().toISOString() }).eq("shoot_id", id); } catch {}
      }
      // Same for a new start time (dragged on the Week / Day calendar).
      if (row.start_time !== undefined && cur && (cur.start_time || "") !== (data.start_time || "")) {
        try { await db.from("shoot_days").update({ start_time: data.start_time || "", updated_at: new Date().toISOString() }).eq("shoot_id", id); } catch {}
      }
      return NextResponse.json({ shoot: { ...data, checklist: await signItemPhotos(data.checklist) } });
    }

    // One tap: "Sneak peek sent" / "Delivered" (and undo).
    if (body.action === "deliver") {
      const { id } = body;
      if (!isId(id)) return bad("Bad request");
      const which = body.which === "sneak" ? "sneak" : body.which === "final" ? "final" : "";
      if (!which) return bad("Bad request");
      const { data: cur } = await db.from("shoots").select("*").eq("id", id).maybeSingle();
      if (!cur) return bad("That shoot isn't here any more", 404);
      if (!hasDelivery(cur)) return NextResponse.json({ error: NEEDS_SQL, needsMigration: true }, { status: 409 });
      const now = new Date().toISOString();
      const row = { [`${which}_delivered_at`]: body.undo ? null : now, updated_at: now };
      // Keep the due dates on file the first time the clock is touched.
      if (!cur.sneak_due || !cur.final_due) {
        const dues = computeDues(cur);
        if (!cur.sneak_due && dues.sneak_due) row.sneak_due = dues.sneak_due;
        if (!cur.final_due) row.final_due = dues.final_due;
      }
      const { data, error } = await db.from("shoots").update(row).eq("id", id).select("*").single();
      if (error) return missingColumn(error) ? NextResponse.json({ error: NEEDS_SQL, needsMigration: true }, { status: 409 }) : bad(error.message, 500);
      return NextResponse.json({ shoot: { ...data, checklist: await signItemPhotos(data.checklist) } });
    }

    // Clear a backlog of old shoots that went out long ago: stamps "delivered"
    // on exactly the ids sent, and only where it isn't stamped already.
    if (body.action === "deliver_bulk") {
      const ids = (Array.isArray(body.ids) ? body.ids : []).filter(isId).slice(0, 300);
      if (!ids.length) return bad("Bad request");
      const now = new Date().toISOString();
      const { data, error } = await db.from("shoots").update({ final_delivered_at: now, updated_at: now }).in("id", ids).is("final_delivered_at", null).select("*");
      if (error) return missingColumn(error) ? NextResponse.json({ error: NEEDS_SQL, needsMigration: true }, { status: 409 }) : bad(error.message, 500);
      return NextResponse.json({ shoots: data || [] });
    }

    if (body.action === "relocate") {
      const { id } = body;
      const { data: cur } = await db.from("shoots").select("address").eq("id", id).maybeSingle();
      if (!cur?.address) return bad("No address on this shoot");
      const loc = await locate(cur.address);
      if (!loc.lat) return bad("Couldn't find that address — try adding the town and state");
      const { data, error } = await db.from("shoots").update({ ...loc, updated_at: new Date().toISOString() }).eq("id", id).select("*").single();
      if (error) return bad(error.message, 500);
      return NextResponse.json({ shoot: { ...data, checklist: await signItemPhotos(data.checklist) } });
    }

    if (body.action === "delete") {
      const { error } = await db.from("shoots").delete().eq("id", body.id);
      if (error) return bad(error.message, 500);
      return NextResponse.json({ ok: true });
    }
  } catch (err) {
    return bad(err.message);
  }
  return bad("Unknown action", 400);
}
