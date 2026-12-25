"use client";

// "Request a change", next to "View your website" (components/WebsiteCard.js).
// The button opens a box; what they write goes to Brandon's Today page and his
// email. Under it: what they asked for, and whether it is done
// (lib/website-requests.js).
import { useEffect, useRef, useState } from "react";

export default function WebsiteAsk({ requests = [], preview = false, children }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [items, setItems] = useState(requests);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState("");
  const box = useRef(null);
  useEffect(() => { if (open) box.current?.focus(); }, [open]);

  async function send(e) {
    e.preventDefault();
    if (busy) return;
    if (!text.trim()) return setMsg("Write what you want changed first.");
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/portal/website-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "That did not send. Try once more.");
      setItems((l) => [json.item, ...l.filter((x) => x.id !== json.item.id)]);
      setText(""); setOpen(false); setSent(true);
    } catch (err) { setMsg(err.message); }
    finally { setBusy(false); }
  }

  return (
    <>
      <div className="pt-site-go">
        {children}
        {preview
          ? <span className="pt-see" aria-disabled="true">Request a change</span>
          : <button type="button" className="pt-see" aria-expanded={open} aria-controls="pt-site-form" onClick={() => { setOpen(!open); setSent(false); setMsg(""); }}>Request a change</button>}
      </div>
      {open && (
        <form id="pt-site-form" className="pt-site-form" onSubmit={send}>
          <label htmlFor="pt-site-text">What would you like changed?</label>
          <textarea ref={box} id="pt-site-text" rows={4} maxLength={2000} value={text} onChange={(e) => { setText(e.target.value); setMsg(""); }} placeholder="Example: our Saturday hours are now 9 to 2" />
          <div className="pt-site-send">
            <button type="submit" className="pt-pay-go" disabled={busy}>{busy ? "Sending…" : "Send to Brandon"}</button>
            <span className="pt-pay-detail">Put everything in one message if you can. I&apos;ll take care of it.</span>
          </div>
        </form>
      )}
      <p className="pt-music-said" role="status" aria-live="polite">{msg ? <span className="pt-music-err">{msg}</span> : sent ? "Sent to Brandon. It says Done here when it's changed." : ""}</p>
      {items.length > 0 && (
        <ul className="pt-site-asks" aria-label="Changes you asked for">
          {items.map((r) => (
            <li key={r.id}>
              <span className="pt-site-what">{r.text}</span>
              <span className={"pt-site-state" + (r.done ? " is-done" : "")}>{r.done ? `✓ Done ${r.done}` : `Sent ${r.sent}`}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
