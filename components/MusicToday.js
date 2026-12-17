"use client";

// Today → Music (2026-12-13, rewritten 2026-12-16: Brandon "I have no idea
// what any of this means. Make it ridiculously simple").
//
// One line says what the box is for. Then one list of jobs, each the same:
// who, what (their Instagram page, their Facebook post…), one orange button
// that copies the link and opens Epidemic's Safelist page, and a big ✓.
// Jobs come from (lib/music-server.js musicBoard()):
//  - pages clients added on their portal or Brandon pasted on their page
//    (lib/safelist.js);
//  - post links clients sent with "Send Brandon my post link".
// Under the list, the self-clear link: ONE Epidemic invite link that lets
// every client clear their own videos with no work from Brandon (30 days or
// 5 videos, then make a new one). Nothing here messages a client.
import { useState } from "react";
import Link from "next/link";
import SafelistGo, { SafelistCheck } from "./SafelistGo";
import { platformOf, SAFELIST_URL } from "../lib/safelist";

export default function MusicToday({ music }) {
  const [done, setDone] = useState({});
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [shared, setShared] = useState(music?.shared || { link: "", live: false, days: null, ends: "" });
  const [edit, setEdit] = useState(false);
  const [typed, setTyped] = useState("");
  const [flash, setFlash] = useState("");
  if (!music?.ok) return null;
  const { requests = [], expiring = [], profiles = [] } = music;

  // One list of jobs, oldest first: pages, then posts.
  const jobs = [
    ...profiles.map((p) => ({ key: `p:${p.clientId}:${p.url}`, kind: "page", clientId: p.clientId, name: p.name, what: `${p.platform} page`, label: p.label, url: p.url, p })),
    ...requests.map((r) => ({ key: `r:${r.id}`, kind: "post", clientId: r.clientId, name: r.name, what: `${platformName(r.url)} post`, label: r.short, url: r.url, r })),
  ];
  const left = jobs.filter((j) => !done[j.key]).length;
  const soon = shared.live && shared.days !== null && shared.days <= 7;
  const linkOk = shared.live && !soon;

  async function post(payload) {
    const res = await fetch("/api/admin/music", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || `That did not save (${res.status})`);
    return json;
  }
  async function check(j) {
    if (busy) return;
    const undo = Boolean(done[j.key]);
    setBusy(j.key); setMsg("");
    try {
      await post(j.kind === "page" ? { clientId: j.clientId, profile: j.url, undo } : { id: j.r.id, undo });
      setDone((d) => { const n = { ...d }; if (undo) delete n[j.key]; else n[j.key] = true; return n; });
    } catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }
  async function saveShared(v) {
    if (busy) return;
    setBusy("shared"); setMsg(""); setFlash("");
    try {
      const json = await post({ shared: v });
      setShared(json.shared); setEdit(false); setTyped("");
      setFlash(v ? "✓ Saved. Clients can clear their own videos now." : "Removed.");
    } catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }
  async function pasteShared() {
    let v = "";
    try { v = String(await navigator.clipboard.readText() || "").trim(); } catch { setEdit(true); return setMsg("Couldn't read the clipboard. Paste the link in the box and tap Save."); }
    if (!v) return setMsg("Nothing copied yet. Copy the link on Epidemic first.");
    return saveShared(v);
  }

  return (
    <section className="tcard tmusic">
      <header className="tcard-head">
        <span className="kick-sm">🎵 Music{left ? ` · ${left} to do` : ""}</span>
      </header>
      <p className="mt-why">So Facebook, Instagram and YouTube don&rsquo;t flag the music in your videos, Epidemic needs each client&rsquo;s page or post. Anything below needs you.</p>

      {jobs.length === 0 ? (
        <p className="mt-clear">✓ Nothing to add right now.</p>
      ) : (
        <>
          <ol className="mt-how">
            <li>Tap the orange button. The link is copied and Epidemic opens.</li>
            <li>On Epidemic, paste it and save.</li>
            <li>Come back, tap ✓.</li>
          </ol>
          <ul className="sl-list">
            {jobs.map((j) => (
              <li key={j.key} className={"sl-row" + (done[j.key] ? " is-on" : "")}>
                <Link className="sl-who" href={j.clientId ? `/portal/admin/clients/${j.clientId}#safelist` : j.url}>
                  <strong>{j.name}</strong>
                  <small title={j.label}>{done[j.key] ? "✓ Done" : j.what}</small>
                </Link>
                <span className="sl-acts">
                  {!done[j.key] && <SafelistGo url={j.url} />}
                  <SafelistCheck on={done[j.key]} busy={busy === j.key} onClick={() => check(j)} name={`${j.name}'s ${j.what}`} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {msg && <p className="cform-error" role="alert">{msg}</p>}

      {/* The self-clear link: clients clear their own videos, no work for Brandon. */}
      <div className={"mt-self" + (linkOk ? "" : " is-warn")}>
        <p className="mt-self-top">
          <strong>Self-clear link</strong>
          <span className={"mt-pill" + (linkOk ? " is-ok" : " is-bad")}>
            {shared.live ? (soon ? `⚠ Ends ${shared.ends}` : `✓ Working${shared.ends ? ` until ${shared.ends}` : ""}`) : shared.link ? "⚠ Ran out" : "✕ Off"}
          </span>
        </p>
        <p className="mt-why">Lets clients clear their own videos with no work from you. It lasts 30 days or 5 videos, then make a new one.</p>
        {(!linkOk || edit) && (
          <ol className="mt-how">
            <li><a href={SAFELIST_URL} target="_blank" rel="noopener noreferrer">Open Epidemic ↗</a> → Invites → Create invite link → Copy.</li>
            <li>Come back and tap Paste.</li>
          </ol>
        )}
        <span className="sl-acts">
          <button type="button" className={linkOk ? "towed-btn" : "sl-go"} onClick={pasteShared} disabled={busy === "shared"}>{busy === "shared" ? "Saving…" : linkOk ? "Paste a new link" : "📋 Paste"}</button>
          {!edit && <button type="button" className="towed-btn" onClick={() => setEdit(true)}>Type it</button>}
        </span>
        {edit && (
          <form className="tmusic-form" onSubmit={(e) => { e.preventDefault(); saveShared(typed.trim()); }}>
            <input type="text" inputMode="url" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="https://www.epidemicsound.com/client-clearing/…" aria-label="Epidemic invite link for every client" />
            <button type="submit" className="towed-btn towed-go" disabled={busy === "shared"}>Save</button>
          </form>
        )}
        {flash && <p className="today-note" role="status">{flash}</p>}
      </div>

      {/* A client's own invite link (on their page) about to run out. */}
      {expiring.map((c) => (
        <p key={c.id} className="today-note tmusic-warn">
          <Link href={`/portal/admin/clients/${c.id}#music`}>
            ⚠ {c.name}&rsquo;s own self-clear link {c.days < 0 ? `ran out ${c.ends}` : c.days === 0 ? "ends today" : `ends ${c.ends}`}. Fix →
          </Link>
        </p>
      ))}
    </section>
  );
}

function platformName(url) {
  const p = platformOf(url);
  return p === "Website" ? "Video" : p;
}
