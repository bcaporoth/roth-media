"use client";
// Download lock for ONE gallery: a switch on the gallery's Details tab.
// 2026-12-11, Brandon: don't put the gallery behind a paywall; let the client
// look, and unlock saving when the bill is paid. OFF by default ("make sure
// the lock is disabled"); he switches it on for one gallery when he wants it. The rule itself is lib/gallery-lock.js.

import { useEffect, useState } from "react";

async function api(payload) {
  const res = await fetch("/api/admin/gallery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

export default function DownloadLockSwitch({ galleryId }) {
  const [st, setSt] = useState(undefined); // undefined = loading
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api({ action: "set-lock", galleryId }).then(setSt).catch((e) => { setError(e.message); setSt({ on: false, locked: false }); });
  }, [galleryId]);

  async function flip(next) {
    setBusy(true); setError("");
    try { setSt(await api({ action: "set-lock", galleryId, on: next })); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const on = st ? st.on : false;
  return (
    <section className={"grbox" + (st?.locked ? " is-locked" : "")} aria-label="Download lock">
      <label className="grswitch">
        <input type="checkbox" role="switch" checked={on} disabled={busy || st === undefined} onChange={(e) => flip(e.target.checked)} />
        <span className="grswitch-track" aria-hidden="true" />
        <span className="grswitch-text">
          <strong>Download lock {st === undefined ? "…" : busy ? "saving…" : on ? "on" : "off"}</strong>
          <span>
            {st === undefined
              ? "Checking…"
              : !on
                ? "Off. This client can always save and download. Turn it on to hold the downloads until their bill is paid. They can still look at everything."
                : st.locked
                  ? `Locked right now. This client has ${st.amount} open. They can look at everything. Saving and downloading unlock by themselves when it is paid.`
                  : "Open right now. This client has no open bill. If you send them a bill, saving and downloading lock until it is paid."}
          </span>
        </span>
      </label>
      {error && <p className="cform-error" role="status">{error}</p>}
    </section>
  );
}
