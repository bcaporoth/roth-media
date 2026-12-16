"use client";

// Today → "Music to clear" (2026-12-13). At the top, the ONE Epidemic invite
// link every client's "Clear my video" button opens (paste it once a month).
// Under it, three short lists:
//  1. post links clients sent with "Send Brandon my post link": open the post,
//     copy the link, add it on Epidemic's Safelist page, tap Mark done;
//  2. invite links about to run out (they last 30 days);
//  3. clients with a film and no invite link, one line of names.
// Built by lib/music-server.js musicBoard(). Nothing here messages a client.
import { useState } from "react";
import Link from "next/link";
import CopyChip from "./CopyChip";

const SAFELIST = "https://www.epidemicsound.com/account/safelist";

export default function MusicToday({ music }) {
  const [done, setDone] = useState({});
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [shared, setShared] = useState(music?.shared || { link: "", live: false, days: null, ends: "" });
  const [edit, setEdit] = useState(false);
  const [typed, setTyped] = useState("");
  const [flash, setFlash] = useState("");
  if (!music?.ok) return null;
  const { requests, noLink, expiring } = music;
  const profiles = music.profiles || [];
  const pkey = (p) => `p:${p.clientId}:${p.url}`;
  const left = requests.filter((r) => !done[r.id]).length + profiles.filter((p) => !done[pkey(p)]).length;
  const soon = shared.live && shared.days !== null && shared.days <= 7;

  // One Epidemic invite link for every client (lib/music-server.js).
  async function saveShared(v) {
    if (busy) return;
    setBusy("shared"); setMsg(""); setFlash("");
    try {
      const res = await fetch("/api/admin/music", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shared: v }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `That did not save (${res.status})`);
      setShared(json.shared); setEdit(false); setTyped("");
      setFlash(v ? "Saved. Every client with a film now has the Clear my video button." : "Removed.");
    } catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }
  async function pasteShared() {
    let v = "";
    try { v = String(await navigator.clipboard.readText() || "").trim(); } catch { setEdit(true); return setMsg("Could not read what you copied. Paste it into the box and press Save."); }
    if (!v) return setMsg("Nothing copied yet. In Epidemic: Safelist, Invites, Create invite link, Copy link.");
    return saveShared(v);
  }

  async function mark(r, undo) {
    if (busy) return;
    setBusy(r.id); setMsg("");
    try {
      const res = await fetch("/api/admin/music", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: r.id, undo }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `That did not save (${res.status})`);
      setDone((d) => { const n = { ...d }; if (undo) delete n[r.id]; else n[r.id] = true; return n; });
    } catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }

  // A client's profile from their safe list (lib/safelist.js) is on Epidemic now.
  async function markProfile(p, undo) {
    const k = pkey(p);
    if (busy) return;
    setBusy(k); setMsg("");
    try {
      const res = await fetch("/api/admin/music", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clientId: p.clientId, profile: p.url, undo }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `That did not save (${res.status})`);
      setDone((d) => { const n = { ...d }; if (undo) delete n[k]; else n[k] = true; return n; });
    } catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }

  return (
    <section className="tcard tmusic">
      <header className="tcard-head">
        <span className="kick-sm">Music to clear{left ? ` · ${left}` : ""}</span>
        <a className="tcard-more" href={SAFELIST} target="_blank" rel="noopener noreferrer">Epidemic Safelist →</a>
      </header>
      <div className="tmusic-shared">
        <p className={"today-note" + (soon || (shared.link && !shared.live) ? " tmusic-warn" : "")}>
          {shared.live
            ? <>One clearing link for every client: <b>on</b>{shared.ends ? `, runs out ${shared.ends}${soon ? ` (${shared.days} day${shared.days === 1 ? "" : "s"})` : ""}` : ""}.</>
            : shared.link
              ? <>The clearing link for every client <b>ran out {shared.ends}</b>. Paste a new one.</>
              : <>One clearing link for every client: <b>off</b>. In Epidemic: Safelist, Invites, Create invite link, Copy link. Then tap Paste link.</>}
        </p>
        <span className="tmusic-acts">
          <button type="button" className="towed-btn towed-go" onClick={pasteShared} disabled={busy === "shared"}>{busy === "shared" ? "Saving…" : shared.live ? "Paste a new link" : "Paste link"}</button>
          {!edit && <button type="button" className="towed-btn" onClick={() => setEdit(true)}>Type it</button>}
        </span>
        {edit && (
          <form className="tmusic-form" onSubmit={(e) => { e.preventDefault(); saveShared(typed.trim()); }}>
            <input type="text" inputMode="url" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="https://www.epidemicsound.com/client-clearing/…" aria-label="Epidemic Sound invite link for every client" />
            <button type="submit" className="towed-btn towed-go" disabled={busy === "shared"}>Save</button>
          </form>
        )}
        {flash && <p className="today-note" role="status">{flash}</p>}
      </div>
      {requests.length > 0 && (
        <ul className="tlist">
          {requests.map((r) => (
            <li key={r.id} className={"towed tmusic-row" + (done[r.id] ? " is-done" : "")}>
              <a className="trow" href={r.url} target="_blank" rel="noopener noreferrer">
                <span className="trow-top"><strong>{r.name}</strong></span>
                <span className="trow-sub">{done[r.id] ? "Marked done" : `Posted a video · ${r.short}`}</span>
              </a>
              <span className="tmusic-acts">
                {!done[r.id] && <CopyChip text={r.url} label="Copy link" />}
                {done[r.id]
                  ? <button type="button" className="towed-btn" onClick={() => mark(r, true)} disabled={busy === r.id}>{busy === r.id ? "Undoing…" : "Undo"}</button>
                  : <button type="button" className="towed-btn towed-go" onClick={() => mark(r, false)} disabled={busy === r.id} aria-label={`Mark ${r.name}'s link done`}>{busy === r.id ? "Saving…" : "Mark done"}</button>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {requests.length > 0 && <p className="today-note">Copy the link, open the Safelist, press “Safelist a video”, paste. Then Mark done.</p>}
      {/* 2026-12-16: profiles Brandon pasted on a client's page (Epidemic safe
          list box) and hasn't ticked as added yet. */}
      {profiles.length > 0 && (
        <ul className="tlist">
          {profiles.map((p) => {
            const k = pkey(p);
            return (
              <li key={k} className={"towed tmusic-row" + (done[k] ? " is-done" : "")}>
                <Link className="trow" href={`/portal/admin/clients/${p.clientId}#safelist`}>
                  <span className="trow-top"><strong>{p.name}</strong></span>
                  <span className="trow-sub">{done[k] ? "Marked on Epidemic" : `${p.platform} profile · ${p.label}`}</span>
                </Link>
                <span className="tmusic-acts">
                  {!done[k] && <CopyChip text={p.url} label="Copy link" />}
                  {done[k]
                    ? <button type="button" className="towed-btn" onClick={() => markProfile(p, true)} disabled={busy === k}>{busy === k ? "Undoing…" : "Undo"}</button>
                    : <button type="button" className="towed-btn towed-go" onClick={() => markProfile(p, false)} disabled={busy === k} aria-label={`Mark ${p.name}'s ${p.platform} profile as on Epidemic`}>{busy === k ? "Saving…" : "Added"}</button>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {profiles.length > 0 && <p className="today-note">Client profiles for your safe list: copy, add it on Epidemic&rsquo;s Safelist page, then tap Added.</p>}
      {msg && <p className="cform-error" role="alert">{msg}</p>}
      {expiring.map((c) => (
        <p key={c.id} className="today-note tmusic-warn">
          <Link href={`/portal/admin/clients/${c.id}#music`}>
            {c.days < 0 ? `${c.name}: the clearing link ran out ${c.ends}. Paste a new one →` : c.days === 0 ? `${c.name}: the clearing link runs out today. Paste a new one →` : `${c.name}: the clearing link runs out ${c.ends} (${c.days} day${c.days === 1 ? "" : "s"}). Paste a new one →`}
          </Link>
        </p>
      ))}
      {noLink.length > 0 && (
        <p className="today-note tmusic-none">
          No clearing link yet (they can still send you their post link):{" "}
          {noLink.map((c, i) => (
            <span key={c.id}>{i > 0 && ", "}<Link href={`/portal/admin/clients/${c.id}#music`}>{c.name}</Link></span>
          ))}
        </p>
      )}
    </section>
  );
}
