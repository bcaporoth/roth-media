"use client";

// Today → Music (2026-12-13, rewritten 2026-12-16: Brandon "I have no idea
// what any of this means. Make it ridiculously simple").
//
// One line says what the box is for. Then one list of jobs, each the same:
// who, what (their Instagram post, their Facebook post…), one orange button
// that copies the link and opens Epidemic's Safelist page, and a big ✓.
// Jobs are the post links clients sent with "Send Brandon my post link"
// (lib/music-server.js musicBoard()).
// Under the list, the self-clear link: ONE Epidemic invite link that lets
// every client clear their own videos with no work from Brandon (30 days or
// 5 videos, then make a new one). Nothing here messages a client.
import { useState } from "react";
import Link from "next/link";
import SafelistGo, { SafelistCheck } from "./SafelistGo";

const SAFELIST_URL = "https://www.epidemicsound.com/account/safelist";

export default function MusicToday({ music }) {
  const [done, setDone] = useState({});
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [shared, setShared] = useState(music?.shared || { link: "", live: false, days: null, ends: "" });
  const [edit, setEdit] = useState(false);
  const [typed, setTyped] = useState("");
  const [flash, setFlash] = useState("");
  if (!music?.ok) return null;
  const { requests = [], expiring = [] } = music;

  const jobs = [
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
      await post({ id: j.r.id, undo });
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
      <p className="mt-why">Client posts to clear so the music isn&rsquo;t flagged.</p>

      {jobs.length === 0 ? (
        <p className="mt-clear">✓ Nothing to add right now.</p>
      ) : (
        <>
          <ul className="sl-list">
            {jobs.map((j) => (
              <li key={j.key} className={"sl-row" + (done[j.key] ? " is-on" : "")}>
                <Link className="sl-who" href={j.clientId ? `/portal/admin/clients/${j.clientId}#music` : j.url}>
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
          <p className="mt-how1">Copy + open → paste on Epidemic → ✓</p>
        </>
      )}
      {msg && <p className="cform-error" role="alert">{msg}</p>}

      {/* The self-clear link: clients clear their own videos, no work for Brandon. */}
      <div className={"mt-self" + (linkOk ? "" : " is-warn")}>
        <p className="mt-self-top">
          <span title="Lets clients clear their own videos. Lasts 30 days or 5 videos.">Self-clear link</span>
          <span className={"mt-pill" + (linkOk ? " is-ok" : " is-bad")}>
            {shared.live ? (soon ? `Ends ${shared.ends}` : "Working") : shared.link ? "Ran out" : "Off"}
          </span>
          <button type="button" className="mt-link" onClick={pasteShared} disabled={busy === "shared"}>{busy === "shared" ? "Saving…" : linkOk ? "Replace" : "Paste new link"}</button>
          {!edit && <button type="button" className="mt-link" onClick={() => setEdit(true)}>Type it</button>}
        </p>
        {!linkOk && <p className="mt-how1"><a href={SAFELIST_URL} target="_blank" rel="noopener noreferrer">Epidemic ↗</a> → Invites → Create invite link → Copy → Paste new link</p>}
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

// "Facebook post", "Instagram post"… from the post's address.
function platformName(url) {
  let host = "";
  try { host = new URL(url).hostname.toLowerCase(); } catch {}
  const hit = [[/youtube\.com$|youtu\.be$/, "YouTube"], [/instagram\.com$/, "Instagram"], [/tiktok\.com$/, "TikTok"], [/facebook\.com$|fb\.watch$/, "Facebook"], [/(^|\.)x\.com$|twitter\.com$/, "X"]].find(([re]) => re.test(host));
  return hit ? hit[1] : "Video";
}
