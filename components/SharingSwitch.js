"use client";
// Gallery sharing for ONE gallery: a switch on the gallery's Details tab
// (2026-12-25, Brandon: the client can send anyone the gallery, an album, a
// folder or a single picture or video "so long as gallery sharing is on").
// ON by default. What it does is in lib/design.js (sharingOn).

import { useEffect, useState } from "react";

async function api(payload) {
  const res = await fetch("/api/admin/gallery", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

export default function SharingSwitch({ galleryId, onChanged }) {
  const [st, setSt] = useState(undefined); // undefined = loading
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    api({ action: "set-sharing", galleryId }).then(setSt).catch((e) => setError(e.message));
  }, [galleryId]);

  async function flip(next) {
    setBusy(true); setError("");
    try { setSt(await api({ action: "set-sharing", galleryId, on: next })); onChanged?.(); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  const on = st ? st.on : true;
  return (
    <section className="grbox" aria-label="Gallery sharing">
      <label className="grswitch">
        <input type="checkbox" role="switch" checked={on} disabled={busy || st === undefined} onChange={(e) => flip(e.target.checked)} />
        <span className="grswitch-track" aria-hidden="true" />
        <span className="grswitch-text">
          <strong>Gallery sharing {st === undefined ? "…" : busy ? "saving…" : on ? "on" : "off"}</strong>
          <span>
            {st === undefined
              ? "Checking…"
              : on
                ? "On. This client can send anyone the whole gallery, an album, a folder, or one photo or video. Whoever gets the link can open it without a login."
                : "Off. The Share buttons are gone, and every link to this gallery, even ones already sent, only opens for people who are on the gallery and sign in."}
          </span>
          {st?.noEmail && <span>{on ? "This client has no email yet, so the share link is their only way in. If you turn this off, they can't open it." : "This client has no email yet, so right now they can't open the gallery. Add their email, or turn sharing back on."}</span>}
        </span>
      </label>
      {error && <p className="cform-error" role="status">{error}</p>}
    </section>
  );
}
