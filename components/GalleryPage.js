"use client";

// Studio → /portal/admin/gallery/[id]: the gallery's own page. Header = cover,
// click-to-rename title, date, who it belongs to, View gallery / Copy link.
// Guest Reel lives in the Details tab (2026-11-24, simpler page).
// Below it the full manage toolset, opened on Photos & albums by default.

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import GalleryManage from "./GalleryManage";
import { isNoEmail } from "../lib/no-email";
import { sharingOn } from "../lib/design";

function fmtDate(iso) {
  if (!iso) return "";
  return new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export default function GalleryPage({ gallery, tab = "photos" }) {  // old tab keys (edit/cover/…/delete) are aliased inside GalleryManage
  const g = gallery;
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(g.title);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [claimCopied, setClaimCopied] = useState(false);
  const [askEmail, setAskEmail] = useState(0); // bump = open Send, set to the whole gallery

  async function saveTitle(e) {
    e?.preventDefault?.();
    const to = title.trim();
    if (!to || to === g.title) { setEditing(false); setTitle(g.title); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/admin/gallery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "update", galleryId: g.id, title: to }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || `Request failed (${res.status})`);
      setMsg("Renamed ✓");
      setEditing(false);
      router.refresh();
    } catch (err) {
      setMsg(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`https://rothmediaco.com/g/${g.share_token}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { setMsg("Couldn't copy — long-press the Open link instead."); }
  }

  // No email on this client yet: this link lets them add their own and take
  // the gallery (lib/gallery-claim.js). Send it only to the client.
  async function copyClaim() {
    try {
      await navigator.clipboard.writeText(g.claimLink);
      setClaimCopied(true);
      setTimeout(() => setClaimCopied(false), 1800);
    } catch { window.prompt("Copy the claim link:", g.claimLink); }
  }

  const who = g.clientName || (isNoEmail(g.clientEmail) ? "no email yet" : g.clientEmail);

  return (
    <>
      <p className="gpage-back"><Link href="/portal/admin">← All galleries</Link></p>
      <header className="gpage-head">
        <Link href={`/portal/gallery/${g.id}`} className="gpage-cover" title="View as the client sees it">
          {g.coverUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={g.coverUrl} alt="" />
          ) : (
            <span className="gcard-blank" aria-hidden="true">{(g.title || "?").slice(0, 1)}</span>
          )}
        </Link>
        <div className="gpage-info">
          {editing ? (
            <form className="gpage-rename" onSubmit={saveTitle}>
              <input
                autoFocus
                className="cform-input"
                value={title}
                maxLength={120}
                disabled={busy}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Escape") { setEditing(false); setTitle(g.title); } }}
                aria-label="Gallery title"
              />
              <button type="submit" className="achip" disabled={busy || !title.trim()}>Save</button>
              <button type="button" className="achip" disabled={busy} onClick={() => { setEditing(false); setTitle(g.title); }}>Cancel</button>
            </form>
          ) : (
            <h1 className="gpage-title">
              <button type="button" className="gpage-title-btn" title="Click to rename" onClick={() => setEditing(true)}>
                {g.title} <span aria-hidden="true">✎</span>
              </button>
            </h1>
          )}
          <p className="gpage-meta">
            {g.clientId ? <Link href={`/portal/admin/clients/${g.clientId}`}>{who}</Link> : who}
            {" · "}
            {g.event_date ? `Event ${fmtDate(g.event_date)}` : `Added ${fmtDate(g.created_at)}`}
            {" · "}
            {g.media_count} items
            {g.activity ? ` · opened ${g.activity.views}× · ${g.activity.saves} saved` : " · not opened yet"}
          </p>
          <div className="gcard-actions">
            <Link className="achip" href={`/portal/gallery/${g.id}`}>View gallery</Link>
            {g.clientId && <Link className="achip" href={`/portal/admin/clients/${g.clientId}`}>Client profile</Link>}
            {sharingOn(g.design) ? (
              <button type="button" className={"achip" + (copied ? " is-done" : "")} onClick={copyLink}>{copied ? "Copied ✓" : "Copy link"}</button>
            ) : (
              <a className="achip" href={`/portal/admin/gallery/${g.id}?tab=details`} title="Links to this gallery only open for people on it. Tap to change it.">Sharing is off</a>
            )}
            <button type="button" className="achip" onClick={() => setAskEmail((n) => n + 1)} title="Opens the Send page, set to email a button that opens this gallery">✉ Email it</button>
            {g.claimLink && <button type="button" className={"achip" + (claimCopied ? " is-done" : "")} onClick={copyClaim} title="A link that lets this client add their own email and take the gallery">{claimCopied ? "Copied ✓" : "Copy claim link"}</button>}
          </div>
          {g.claimLink && <p className="gpage-claimhint">No email on this client yet. <strong>Copy claim link</strong> gives you a link to text them: they add their own email and the gallery becomes theirs. Send it only to the client. It works one time.</p>}
          {msg && <p className="cform-error" role="status">{msg}</p>}
        </div>
        {/* The manage tabs live here, inside the top box (2026-12-04). */}
        <div className="gpage-tabs" id={`gpage-tabs-${g.id}`} />
      </header>

      <section className="gpage-manage">
        <GalleryManage gallery={g} open askEmail={askEmail} defaultTab={tab} tabsSlot={`gpage-tabs-${g.id}`} onChanged={() => router.refresh()} />
      </section>
    </>
  );
}
