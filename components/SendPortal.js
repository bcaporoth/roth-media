"use client";

// Client page → "Send <first> their page" (2026-12-04). Brandon: "is there an
// easy button that I can use to send to their clients… if they don't have an
// account create the proper path that then lands them onto their page."
// One tap makes the link (lib/portal-invite.js) and shows the words; he picks
// Copy it, Text it (his own Messages app) or Email it. Nothing goes out until
// he taps one of those.

import { useState } from "react";
import { isNoEmail } from "../lib/no-email";

async function api(payload) {
  const res = await fetch("/api/admin/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

export function SendPortalButton({ first, open, busy, onClick }) {
  return <button type="button" className="achip" onClick={onClick} aria-expanded={open} disabled={busy}>{busy ? "Making the link…" : open ? "Close" : `Send ${first} their page`}</button>;
}

export default function SendPortal({ client }) {
  const first = String(client.name || "").trim().split(/\s+/)[0] || "them";
  const [made, setMade] = useState(null); // { url, words, note, kind }
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const noEmail = isNoEmail(client.email);

  async function toggle() {
    if (open) { setOpen(false); return; }
    setOpen(true); setMsg(""); setCopied(false);
    if (made || noEmail) return;
    setBusy("link");
    try { setMade(await api({ action: "portal-link", clientId: client.id })); }
    catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(made.words); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { window.prompt("Copy:", made.words); }
  }
  async function email() {
    if (busy) return;
    setBusy("email"); setMsg("");
    try { const r = await api({ action: "portal-email", clientId: client.id }); setMade(r); setMsg(`Sent to ${r.sent}. You are copied on it.`); }
    catch (e) { setMsg(e.message); }
    finally { setBusy(""); }
  }
  const sms = made && client.phone ? `sms:${client.phone.replace(/[^\d+]/g, "")}&body=${encodeURIComponent(made.words)}` : "";

  return (
    <>
      <SendPortalButton first={first} open={open} busy={busy === "link"} onClick={toggle} />
      {open && (
        <div className="sendp" role="region" aria-label={`Send ${first} their page`}>
          {noEmail ? (
            <p className="gcard-meta">Add their email first. Their page opens with their email.</p>
          ) : !made ? (
            <p className="gcard-meta">{msg || "Making the link…"}</p>
          ) : (
            <>
              <p className="sendp-words">{made.words}</p>
              <div className="gcard-actions">
                <button type="button" className={"achip achip-primary" + (copied ? " is-done" : "")} onClick={copy}>{copied ? "Copied ✓" : "Copy it"}</button>
                {sms && <a className="achip" href={sms}>Text it</a>}
                <button type="button" className="achip" onClick={email} disabled={busy === "email"}>{busy === "email" ? "Sending…" : "Email it"}</button>
              </div>
              <p className="gcard-meta">{made.note}</p>
              {msg && <p className="gcard-meta" role="status"><strong>{msg}</strong></p>}
            </>
          )}
        </div>
      )}
    </>
  );
}
