"use client";

// Studio → Playbook: the reusable library behind every shoot — settings &
// reminders, gear lists, shot lists, flows of the day, poses & prompts. Edit in place; everything
// saves as you go. Lists marked "auto" are copied onto new shoots of that
// type; any list can also be pulled into a shoot from its prep section.

import { useEffect, useRef, useState } from "react";
import { SECTION_LABEL } from "../lib/shoot-guides";
import { baselineScripts } from "../lib/baseline-day";

const SECTIONS = ["camera", "gear", "shots", "flow", "poses"];
import { PLAYBOOK_KIND_OPTIONS as KINDS } from "../lib/studio-labels";
import { confirmTap } from "../lib/confirm-tap";
const KIND_LABEL = Object.fromEntries(KINDS);
const BLURB = {
  camera: "The on-camera nags: white balance, slo-mo, hold still, check the tripod angle. Shows on every shoot so you tick them while you're there, not after.",
  gear: "What goes in the bag. The “every shoot” kit plus extras per type.",
  shots: "Your master shot lists. Mark each shot A-roll (the main footage, usually someone talking) or B-roll (everything you cut to). On a shoot day, “Use a shot list” drops one in so you can tick shots off.",
  flow: "The order of the day. Put times on it once it's on a shoot.",
  poses: "Poses and things to say that get real reactions.",
};
const ADD_HINT = { camera: "Add a reminder…", gear: "Add gear…", shots: "Add a shot…", flow: "Add a step…", poses: "Add a pose or prompt…" };

// Shrink a picked photo in the browser (longest side 1200px, JPEG) so the
// upload is a few hundred KB at most, whatever the phone shot it at.
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Couldn't read that photo")); };
    img.src = url;
  });
}

// One line that grows with what's in it — a long prompt reads in full on a
// phone instead of being clipped by a single-line box. Enter saves.
function GrowText({ value, readOnly, label, onSave }) {
  const ref = useRef(null);
  const fit = (el) => { if (!el) return; el.style.height = "0px"; el.style.height = el.scrollHeight + "px"; };
  useEffect(() => { fit(ref.current); }, [value]);
  return (
    <textarea ref={ref} className="pbook-text" rows={1} defaultValue={value} readOnly={readOnly} aria-label={label}
      onInput={(e) => fit(e.target)}
      onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== value) onSave(v); else { e.target.value = value; fit(e.target); } }}
      onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.target.blur(); } }} />
  );
}

// Go-to scripts (2026-12-02, Brandon: "When I bump into a new business or I
// walk into a new business, this is something that I can use as a go-to script
// for myself"). The starter set that used to fill a first project on its own
// (lib/baseline-day.js), shown plain: what to say, then what to film.
const GOTO = baselineScripts({});
const plain = (v) => String(v || "").replace(/^\[|\]$/g, "");
function GoToScripts() {
  return (
    <>
      <p className="gcard-meta">Your four scripts for a new business. To put them on a client&apos;s project, open the project and tap “+ Use my go-to scripts”.</p>
      <div className="pbook-grid">
        {GOTO.map((sc) => (
          <section key={sc.title} className="pbook-card goto-card">
            <h3>{sc.title}</h3>
            {sc.body.goal && <p className="gcard-meta">{sc.body.goal}</p>}
            <ol className="goto-lines">
              {(sc.body.scenes || []).flatMap((scene) => scene.lines || []).map((l, i) => (
                <li key={i}>{l.say ? <strong>{plain(l.say)}</strong> : <strong>{l.see}</strong>}{l.say && l.see ? <span>{l.see}</span> : null}</li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </>
  );
}

async function api(payload) {
  const res = await fetch("/api/admin/playbook", { method: payload ? "POST" : "GET", headers: { "Content-Type": "application/json" }, body: payload ? JSON.stringify(payload) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

export default function PlaybookBoard() {
  const [lists, setLists] = useState(null);
  const [missing, setMissing] = useState(false);
  const [photos, setPhotos] = useState(false);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [section, setSection] = useState("gear");
  const [kind, setKind] = useState("all");
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    api().then((r) => { setLists(r.lists); setMissing(Boolean(r.missing)); setPhotos(Boolean(r.photos)); }).catch((e) => setError(e.message));
    const q = new URLSearchParams(window.location.search).get("s");
    if (SECTIONS.includes(q) || q === "goto") setSection(q);
  }, []);

  const say = (m) => { setFlash(m); setTimeout(() => setFlash(""), 2000); };
  const fail = (e) => { setError(e.message || String(e)); setTimeout(() => setError(""), 6000); };

  async function patch(id, fields, msg = "Saved ✓") {
    // Show the change right away; the server copy replaces it when it lands.
    setLists((ls) => ls.map((l) => (l.id === id ? { ...l, ...fields } : l)));
    try { const r = await api({ action: "update", id, ...fields }); setLists((ls) => ls.map((l) => (l.id === id ? r.list : l))); say(msg); }
    catch (e) { fail(e); api().then((r) => setLists(r.lists)).catch(() => {}); }
  }
  async function create(fields) {
    try { const r = await api({ action: "create", section, ...fields }); setLists((ls) => [...ls, r.list]); setAdding(false); say("List added"); } catch (e) { fail(e); }
  }
  async function duplicate(l) {
    try { const r = await api({ action: "duplicate", id: l.id }); setLists((ls) => [...ls, r.list]); say("Copied — rename it and make it yours"); } catch (e) { fail(e); }
  }
  async function seed(k) {
    try { const r = await api({ action: "seed", kind: k }); setLists((ls) => [...ls, ...r.lists]); say(r.lists.length ? `${r.lists.length} starter lists added` : "Nothing new to add"); } catch (e) { fail(e); }
  }
  async function remove(l) {
    if (!confirmTap(`Delete “${l.title}”? Shoots that already used it keep their own copy.`)) return;
    try { await api({ action: "delete", id: l.id }); setLists((ls) => ls.filter((x) => x.id !== l.id)); } catch (e) { fail(e); }
  }

  if (!lists && !error) return <p className="portal-empty">Loading…</p>;
  if (!lists) return <p className="portal-empty">{error}</p>;

  const count = (s) => lists.filter((l) => l.section === s).length;
  const shown = lists.filter((l) => l.section === section && (kind === "all" || l.kind === kind || l.kind === "any"));

  return (
    <div className="pbook">
      {missing && <p className="cform-error">Showing the starter lists, read-only. Run supabase/playbook.sql in Supabase once and they become yours to edit.</p>}
      <div className="pbook-tabs" role="tablist" aria-label="Playbook sections">
        {SECTIONS.map((s) => (
          <button key={s} type="button" role="tab" aria-selected={section === s} className={"pbook-tab" + (section === s ? " is-on" : "")} onClick={() => { setSection(s); setAdding(false); }}>
            <strong>{SECTION_LABEL[s]}</strong><em>{count(s)} {count(s) === 1 ? "list" : "lists"}</em>
          </button>
        ))}
        <button type="button" role="tab" aria-selected={section === "goto"} className={"pbook-tab" + (section === "goto" ? " is-on" : "")} onClick={() => { setSection("goto"); setAdding(false); }}>
          <strong>Go-to scripts</strong><em>{GOTO.length} scripts</em>
        </button>
      </div>
      {section === "goto" ? <GoToScripts /> : <>
      <div className="atoolbar shoots-bar">
        {!missing && <button type="button" className="abtn" onClick={() => setAdding((v) => !v)}>{adding ? "Close" : "+ New list"}</button>}
        <span className="pbook-kinds">
          {[["all", "All types"], ...KINDS.filter(([k]) => k !== "any" && k !== "other")].map(([k, label]) => (
            <button key={k} type="button" className={"ifilter" + (kind === k ? " is-on" : "")} onClick={() => setKind(k)}>{label}</button>
          ))}
        </span>
        {flash && <span className="clients-flash">{flash}</span>}
      </div>
      <p className="gcard-meta">{BLURB[section]}</p>
      {error && <p className="cform-error">{error}</p>}

      {adding && (
        <form className="shoot-new" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget).entries()); create({ title: f.title, kind: f.kind, auto: f.auto === "on", items: [] }); }}>
          <label className="wide">Name<input name="title" required autoFocus placeholder={section === "poses" ? "Engagement session — prompts" : section === "flow" ? "Elopement — run of show" : section === "gear" ? "Drone day" : section === "camera" ? "Low light — settings" : "Reception must-haves"} /></label>
          <label>For<select name="kind" defaultValue={kind === "all" ? "any" : kind}>{KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
          <label className="pbook-auto"><input type="checkbox" name="auto" /> Copy onto new shoots of this type automatically</label>
          <button type="submit" className="abtn">Add list</button>
        </form>
      )}

      {!missing && kind !== "all" && !lists.some((l) => l.kind === kind) && (
        <p className="portal-empty">No {KIND_LABEL[kind]} lists yet. <button type="button" className="achip" onClick={() => seed(kind)}>Add the {KIND_LABEL[kind]} starter lists</button> — settings, gear, shots, flow and poses to make your own.</p>
      )}
      {shown.length === 0 && !adding && lists.some((l) => l.kind === kind) && <p className="portal-empty">No {SECTION_LABEL[section].toLowerCase()} for that type yet. Hit “+ New list”.</p>}
      {shown.length === 0 && !adding && kind === "all" && <p className="portal-empty">Nothing here yet. Hit “+ New list”.</p>}
      <div className="pbook-grid">
        {shown.map((l) => <ListCard key={l.id} l={l} readOnly={missing} photos={photos} onPatch={patch} onDuplicate={duplicate} onRemove={remove} onFail={fail} />)}
      </div>
      </>}
    </div>
  );
}

function ListCard({ l, readOnly, photos, onPatch, onDuplicate, onRemove, onFail }) {
  const [text, setText] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(-1); // index of the row whose photo is uploading
  const fileRef = useRef(null);
  const pickFor = useRef(-1);
  const items = l.items || [];
  const isFlow = l.section === "flow";
  const isShots = l.section === "shots";
  const [roll, setRoll] = useState("a");
  const rollOf = (it) => (it.roll === "b" ? "b" : "a");
  const nA = items.filter((it) => rollOf(it) === "a").length;
  const saveItems = (next, msg) => onPatch(l.id, { items: next }, msg);

  function add(e) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    saveItems([...items, { text: t, ...(time ? { time } : {}), ...(isShots ? { roll } : {}) }], "Added");
    setText(""); setTime("");
  }
  function move(i, by) {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j], next[i]];
    saveItems(next, "Moved");
  }
  const edit = (i, fields) => saveItems(items.map((it, k) => (k === i ? { ...it, ...fields } : it)));

  function pickPhoto(i) { pickFor.current = i; fileRef.current?.click(); }
  async function photoPicked(e) {
    const file = e.target.files?.[0]; e.target.value = "";
    const i = pickFor.current; pickFor.current = -1;
    if (!file || i < 0) return;
    setBusy(i);
    try {
      const r = await api({ action: "photo", data: await shrink(file) });
      saveItems(items.map((it, k) => (k === i ? { ...it, img: r.img, img_url: r.img_url } : it)), "Photo added");
    } catch (err) { onFail(err); }
    setBusy(-1);
  }
  const dropPhoto = (i) => saveItems(items.map((it, k) => { if (k !== i) return it; const { img, img_url, ...rest } = it; return rest; }), "Photo removed");

  return (
    <article className="pbook-card">
      <header className="pbook-card-head">
        <input className="pbook-title" key={l.title} defaultValue={l.title} readOnly={readOnly} aria-label="List name" onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== l.title) onPatch(l.id, { title: v }); else e.target.value = l.title; }} />
        <div className="pbook-meta">
          <select className="achip" value={l.kind} disabled={readOnly} aria-label="Shoot type" onChange={(e) => onPatch(l.id, { kind: e.target.value })}>{KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
          <label className={"achip pbook-autochip" + (l.auto ? " is-done" : "")} title="Copied onto new shoots of this type"><input type="checkbox" checked={Boolean(l.auto)} disabled={readOnly} onChange={(e) => onPatch(l.id, { auto: e.target.checked }, e.target.checked ? "Auto on" : "Auto off")} /> auto</label>
          <span className="gcard-meta">{isShots ? `${nA} A-roll · ${items.length - nA} B-roll` : `${items.length} ${items.length === 1 ? "item" : "items"}`} · {KIND_LABEL[l.kind]}</span>
        </div>
      </header>

      <ol className={"pbook-items" + (isFlow ? " is-flow" : "")}>
        {items.map((it, i) => (
          <li key={`${i}-${it.text}-${it.time || ""}`} className={it.img_url ? "has-img" : ""}>
            {isFlow ? <input type="time" className="pbook-time" defaultValue={it.time || ""} disabled={readOnly} aria-label="Time" onBlur={(e) => e.target.value !== (it.time || "") && edit(i, { time: e.target.value })} /> : <span className="pbook-n">{i + 1}</span>}
            {isShots && <button type="button" className={"pbook-roll is-" + rollOf(it)} disabled={readOnly} title="Tap to switch between A-roll and B-roll" aria-label={`${rollOf(it) === "a" ? "A-roll" : "B-roll"}. Tap to switch.`} onClick={() => edit(i, { roll: rollOf(it) === "a" ? "b" : "a" })}>{rollOf(it) === "a" ? "A-roll" : "B-roll"}</button>}
            <GrowText value={it.text} readOnly={readOnly} label={`Item ${i + 1}`} onSave={(v) => edit(i, { text: v })} />
            {it.img_url && (
              <a className="pbook-thumb" href={it.img_url} target="_blank" rel="noreferrer" title="Open reference photo"><img src={it.img_url} alt="" loading="lazy" /></a>
            )}
            {!readOnly && (
              <span className="pbook-row-actions">
                {photos && (it.img ? <button type="button" className="prep-x" aria-label="Remove photo" title="Remove photo" onClick={() => dropPhoto(i)}>🖼︎</button>
                  : <button type="button" className="prep-x" aria-label="Attach a reference photo" title="Attach a reference photo" disabled={busy === i} onClick={() => pickPhoto(i)}>{busy === i ? "…" : "📷"}</button>)}
                <button type="button" className="prep-x" aria-label="Move up" title="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className="prep-x" aria-label="Move down" title="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="prep-x" aria-label={`Remove ${it.text}`} title="Remove" onClick={() => saveItems(items.filter((_, k) => k !== i), "Removed")}>×</button>
              </span>
            )}
          </li>
        ))}
        {items.length === 0 && <li className="prep-empty">Empty — add the first one below.</li>}
      </ol>

      {!readOnly && photos && <input ref={fileRef} type="file" accept="image/*" hidden onChange={photoPicked} />}
      {!readOnly && (
        <form className="prep-add" onSubmit={add}>
          {isFlow && <input type="time" className="pbook-time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Time (optional)" />}
          {isShots && <select className="achip" value={roll} onChange={(e) => setRoll(e.target.value)} aria-label="A-roll or B-roll"><option value="a">A-roll</option><option value="b">B-roll</option></select>}
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={ADD_HINT[l.section]} aria-label={ADD_HINT[l.section]} />
          <button type="submit" className="achip" disabled={!text.trim()}>+ Add</button>
        </form>
      )}

      <textarea className="shoot-notes pbook-notes" rows={2} key={l.notes} defaultValue={l.notes} readOnly={readOnly} placeholder="Notes — when to use this, what to remember…" onBlur={(e) => e.target.value !== l.notes && onPatch(l.id, { notes: e.target.value })} />

      {!readOnly && (
        <div className="gcard-actions">
          <button type="button" className="achip" onClick={() => onDuplicate(l)}>Duplicate</button>
          <button type="button" className="achip achip-danger" onClick={() => onRemove(l)}>Delete</button>
        </div>
      )}
    </article>
  );
}
