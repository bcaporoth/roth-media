"use client";

// A client's Epidemic Sound safe list profiles, Studio only (lib/safelist.js,
// 2026-12-16). Paste each profile they post from, copy one or all, open
// Epidemic's Safelist page, tick "On Epidemic" once it's added there.
import { useState } from "react";
import CopyChip from "./CopyChip";
import SafelistGo, { SafelistCheck } from "./SafelistGo";
import { cleanProfileLink, cleanSafelist, profileLabel, SAFELIST_MAX } from "../lib/safelist";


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
    if (urls.some((u) => !u)) return setErr("That doesn't look like a link. Open their page, copy the address (or Share, Copy link) and paste it here.");
    const have = new Set(list.map((p) => p.url.toLowerCase()));
    const fresh = urls.filter((u) => !have.has(u.toLowerCase()));
    if (!fresh.length) return setErr("That profile is already on the list.");
    if (list.length + fresh.length > SAFELIST_MAX) return setErr(`The list holds up to ${SAFELIST_MAX} profiles.`);
    const at = new Date().toISOString();
    const ok = await save([...list, ...fresh.map((url) => ({ url, at }))], fresh.length === 1 ? "Added. Now step 2." : `Saved ${fresh.length} profiles.`);
    if (ok) setTyped("");
  }
  async function paste() {
    let v = "";
    try { v = String(await navigator.clipboard.readText() || "").trim(); } catch { return setErr("Could not read what you copied. Paste it into the box and press Add."); }
    if (!v) return setErr("Nothing copied yet. Open their profile and copy its link.");
    return add(v);
  }
  const toggle = (p) => save(list.map((x) => (x.url === p.url ? (x.on_at ? { url: x.url, at: x.at, by: x.by } : { ...x, on_at: new Date().toISOString() }) : x)), p.on_at ? "Marked not added yet." : "Marked as on Epidemic.");
  const remove = (p) => save(list.filter((x) => x.url !== p.url), "Removed.");
  const waiting = list.filter((p) => !p.on_at).map((p) => p.url).join("\n");
  const all = list.map((p) => p.url).join("\n");

  // Their website from the "Their website" box (lib/website-link.js): one
  // tap puts it on the list too.
  const site = cleanProfileLink(client?.inspo?.website || "");
  const siteMissing = site && !list.some((p) => p.url.toLowerCase() === site.toLowerCase());

  // 2026-12-17, Brandon: "put things in order, top to bottom". Step 1 add,
  // step 2 one row per page with the buttons left to right: Copy + open
  // Epidemic, then ✓. Nothing in a corner.
  return (
    <div className="cprof-musicq cprof-safelist" id="safelist">
      <strong>Epidemic safe list <em className={"cprof-musicq-state" + (list.length ? " is-on" : "")}>{list.length ? `${list.length - left} of ${list.length} done` : "Empty"}</em></strong>
      <p className="gcard-meta">So the music in your videos isn&rsquo;t flagged on their pages. They can also add their own on their portal.</p>

      <p className="sl-step"><b>1</b> Add their pages and website</p>
      <form className="cprof-quickform" onSubmit={(e) => { e.preventDefault(); add(typed); }}>
        <input type="text" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Instagram, Facebook, TikTok, YouTube or website link" aria-label={`A page or website link for ${first}`} />
        <button type="button" className="abtn" onClick={paste} disabled={busy}>📋 Paste</button>
        <button type="submit" className="achip" disabled={busy}>Add</button>
      </form>
      {siteMissing && <p className="sl-site"><button type="button" className="achip" onClick={() => add(site)} disabled={busy}>+ Add their website ({profileLabel(site)})</button></p>}

      {list.length > 0 && (
        <>
          <p className="sl-step"><b>2</b> For each one: tap the orange button, paste on Epidemic, come back, tap ✓</p>
          <ul className="sl-list">
            {list.map((p) => (
              <li key={p.url} className={"sl-row" + (p.on_at ? " is-on" : "")}>
                <a className="sl-who" href={p.url} target="_blank" rel="noopener noreferrer">
                  <strong>{p.platform}{p.by === "client" ? ` · added by ${first}` : ""}</strong>
                  <small>{p.on_at ? "✓ On Epidemic" : profileLabel(p.url)}</small>
                </a>
                <span className="sl-acts">
                  {!p.on_at && <SafelistGo url={p.url} />}
                  <SafelistCheck on={Boolean(p.on_at)} busy={busy} onClick={() => toggle(p)} name={profileLabel(p.url)} />
                  <button type="button" className="sl-x" onClick={() => remove(p)} disabled={busy} aria-label={`Remove ${profileLabel(p.url)}`} title="Remove">×</button>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {list.length > 1 && (
        <p className="cprof-safelist-all">
          <CopyChip text={all} label={`Copy all ${list.length}`} />
          {left > 0 && left < list.length && <CopyChip text={waiting} label={`Copy the ${left} not done`} />}
        </p>
      )}
      {(err || msg) && <p className={err ? "cform-error" : "gcard-meta"} role={err ? "alert" : "status"}>{err || msg}</p>}
    </div>
  );
}
