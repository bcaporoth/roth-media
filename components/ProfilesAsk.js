"use client";

// "Where do you post?" on the client's portal home (2026-12-16, Brandon: no
// work on his end). The client pastes a link to each page they post from
// (Instagram, Facebook, TikTok, YouTube); it goes onto Brandon's Epidemic safe
// list (lib/safelist.js) and shows on his Today page with one button.
// Each page shows "Waiting" until Brandon ticks it, then "Cleared".
import { useState } from "react";
import "../app/theme/portal.css";

const short = (u) => String(u || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "");

export default function ProfilesAsk({ initial = [], preview = false }) {
  const [list, setList] = useState(initial);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState("");

  async function call(payload) {
    if (busy || preview) return false;
    setBusy(true); setMsg(""); setOk("");
    try {
      const res = await fetch("/api/portal/safelist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "That did not save. Try once more.");
      setList(json.profiles || []);
      return true;
    } catch (err) { setMsg(err.message); return false; }
    finally { setBusy(false); }
  }
  async function add(e) {
    e.preventDefault();
    const v = url.trim();
    if (!v) return setMsg("Paste the link to your page first.");
    if (await call({ url: v })) { setUrl(""); setOk("Got it. Brandon adds it to the music safe list. Post somewhere else too? Add that page as well."); }
  }

  return (
    <section className="cx-wrap pt-pay pt-music pt-profiles" aria-label="Where you post">
      <ul className="pt-pay-list">
        <li className="pt-pay-card">
          <div className="pt-pay-main">
            <span className="pt-pay-kick">Where do you post?</span>
            <strong className="pt-pay-title">Add your pages so the music is never flagged</strong>
            <span className="pt-pay-detail">Paste the link to each page you post on (Instagram, Facebook, TikTok, YouTube) and your website. Once is enough.</span>
          </div>
          <form className="pt-music-ask" onSubmit={add}>
            <input
              type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={url} disabled={preview}
              onChange={(e) => { setUrl(e.target.value); setMsg(""); }}
              placeholder="Paste a link to your page" aria-label="A link to a page you post on"
            />
            <button type="submit" className="pt-pay-go" disabled={busy || preview}>{busy ? "Adding…" : "Add my page"}</button>
            <p className="pt-music-said" role="status" aria-live="polite">{msg ? <span className="pt-music-err">{msg}</span> : ok}</p>
          </form>
          {list.length > 0 && (
            <ul className="pt-profiles-list">
              {list.map((p) => (
                <li key={p.url} className={"pt-profiles-row" + (p.on ? " is-on" : "")}>
                  <span className="pt-profiles-plat">{p.platform}</span>
                  <span className="pt-profiles-url">{short(p.url)}</span>
                  <span className="pt-profiles-state">{p.on ? "✓ Cleared" : "Waiting"}</span>
                  {p.mine && !p.on && !preview && (
                    <button type="button" className="pt-profiles-x" onClick={() => call({ remove: p.url })} disabled={busy} aria-label={`Remove ${short(p.url)}`}>×</button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </li>
      </ul>
    </section>
  );
}
