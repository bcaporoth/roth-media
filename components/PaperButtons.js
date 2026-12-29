"use client";

// Print, download, or email yourself the invoice or agreement behind a
// private link (/sign/<token>/pdf). On the client's own pages.

import { useState } from "react";

export default function PaperButtons({ token, what = "invoice", email = "" }) {
  const [state, setState] = useState("idle");
  const [msg, setMsg] = useState("");
  async function send() {
    setState("going"); setMsg("");
    try {
      const res = await fetch("/api/paper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || "Couldn't send it");
      setState("sent"); setMsg(`Sent to ${j.sent}. It comes from brandon@rothventures.co.`);
    } catch (e) { setState("idle"); setMsg(e.message); }
  }
  return (
    <section className="paper" aria-label={`Your ${what}`}>
      <p className="paper-t">Your {what}</p>
      <div className="paper-row">
        <a className="cx-btn cx-btn--ghost" href={`/sign/${token}/pdf`} target="_blank" rel="noopener">Print</a>
        <a className="cx-btn cx-btn--ghost" href={`/sign/${token}/pdf?download=1`}>Download</a>
        {email && <button type="button" className="cx-btn cx-btn--ghost" onClick={send} disabled={state !== "idle"}>{state === "going" ? "Sending…" : state === "sent" ? "Sent ✓" : "Email me a copy"}</button>}
      </div>
      {msg && <p className="cx-help" role="status">{msg}</p>}
    </section>
  );
}
