"use client";

// A client's Epidemic Sound safe list profiles, Studio only (lib/safelist.js,
// 2026-12-16). Paste each profile they post from, copy one or all, open
// Epidemic's Safelist page, tick "On Epidemic" once it's added there.
import { useState } from "react";
import CopyChip from "./CopyChip";
import { cleanProfileLink, cleanSafelist, profileLabel, SAFELIST_MAX } from "../lib/safelist";

const SAFELIST_URL = "https://www.epidemicsound.com/account/safelist";

export default function SafelistBox({ client, onSaved }) {
  const [list, setList] = useState(() => cleanSafelist(client?.inspo?.safelist));
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const first = String(client?.name || "").split(" ")[0] || "them";
  const left = list.filter((p) => !p.on_at).length;

  async function save(next, said) {
    if (busy) return false;
    setBusy(true); setErr(""); setMsg("");
    try {
      const clean = cleanSafelist(next);
      const res = await fetch("/api/admin/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "update", id: client.id, safelist: clean }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `That did not save (${res.status})`);
      setList(clean);
      onSaved?.(clean);
      setMsg(said);
      return true;
    } catch (e) { setErr(e.message || String(e)); return false; }
    finally { setBusy(false); }
  }

  // One box takes one profile, or several pasted at once (one per line or
  // separated by spaces or commas).
  async function add(raw) {
    const parts = String(raw || "").split(/[\s,]+/).filter(Boolean);
    if (!parts.length) return setErr("Paste the link to their profile first.");
    const urls = parts.map(cleanProfileLink);
    if (urls.some((u) => !u)) return setErr("That doesn't look like a profile link. Open their profile, copy the address (or Share, Copy link) and paste it here.");
    const have = new Set(list.map((p) => p.url.toLowerCase()));
    const fresh = urls.filter((u) => !have.has(u.toLowerCase()));
    if (!fresh.length) return setErr("That profile is already on the list.");
    if (list.length + fresh.length > SAFELIST_MAX) return setErr(`The list holds up to ${SAFELIST_MAX} profiles.`);
    const at = new Date().toISOString();
    const ok = await save([...list, ...fresh.map((url) => ({ url, at }))], fresh.length === 1 ? "Saved. Copy it, then add it on Epidemic's Safelist page." : `Saved ${fresh.length} profiles.`);
    if (ok) setTyped("");
  }
  async function paste() {
    let v = "";
    try { v = String(await navigator.clipboard.readText() || "").trim(); } catch { return setErr("Could not read what you copied. Paste it into the box and press Add."); }
    if (!v) return setErr("Nothing copied yet. Open their profile and copy its link.");
    return add(v);
  }
  const toggle = (p) => save(list.map((x) => (x.url === p.url ? (x.on_at ? { url: x.url, at: x.at } : { ...x, on_at: new Date().toISOString() }) : x)), p.on_at ? "Marked not added yet." : "Marked as on Epidemic.");
  const remove = (p) => save(list.filter((x) => x.url !== p.url), "Removed.");
  const waiting = list.filter((p) => !p.on_at).map((p) => p.url).join("\n");
  const all = list.map((p) => p.url).join("\n");

  return (
    <div className="cprof-musicq cprof-safelist" id="safelist">
      <strong>Epidemic safe list <em className={"cprof-musicq-state" + (list.length ? " is-on" : "")}>{list.length ? `${list.length} profile${list.length === 1 ? "" : "s"}` : "Empty"}</em></strong>
      <p className="gcard-meta">Only you see this. Paste each profile {first} posts from (YouTube, Instagram, TikTok, Facebook…), copy it, and add it on <a className="cprof-sitelink" href={SAFELIST_URL} target="_blank" rel="noopener noreferrer">Epidemic&rsquo;s Safelist page ↗</a>. Tick &ldquo;On Epidemic&rdquo; once it&rsquo;s there.</p>
      <form className="cprof-quickform" onSubmit={(e) => { e.preventDefault(); add(typed); }}>
        <input type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Paste their profile link" aria-label={`A profile link for ${first}`} />
        <button type="button" className="abtn" onClick={paste} disabled={busy}>Paste link</button>
        <button type="submit" className="achip" disabled={busy}>Add</button>
      </form>
      {list.length > 0 && (
        <ul className="cprof-safelist-list">
          {list.map((p) => (
            <li key={p.url} className={"cprof-safelist-row" + (p.on_at ? " is-on" : "")}>
              <span className="cprof-safelist-plat">{p.platform}</span>
              <a className="cprof-sitelink cprof-safelist-url" href={p.url} target="_blank" rel="noopener noreferrer">{profileLabel(p.url)}</a>
              <span className="cprof-safelist-acts">
                <CopyChip text={p.url} label="Copy" />
                <label className="cprof-safelist-tick">
                  <input type="checkbox" checked={Boolean(p.on_at)} onChange={() => toggle(p)} disabled={busy} />
                  On Epidemic
                </label>
                <button type="button" className="achip" onClick={() => remove(p)} disabled={busy} aria-label={`Remove ${profileLabel(p.url)}`}>Remove</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {list.length > 1 && (
        <p className="cprof-safelist-all">
          <CopyChip text={all} label={`Copy all ${list.length}`} />
          {left > 0 && left < list.length && <CopyChip text={waiting} label={`Copy the ${left} not added yet`} />}
        </p>
      )}
      {(err || msg) && <p className={err ? "cform-error" : "gcard-meta"} role={err ? "alert" : "status"}>{err || msg}</p>}
    </div>
  );
}
