"use client";

// "Send Brandon my post link": the Clear-the-music card for a client who has
// no Epidemic invite link yet (components/MusicCard.js). They paste the link
// of their post; it lands on Brandon's Today page and he clears it himself.
// ask: { token } on a share link, { galleryId } in a signed-in gallery, {} on
// their home (their sign-in says who they are).
import { useState } from "react";

export default function MusicAsk({ ask = {}, preview = false }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(0);
  const [msg, setMsg] = useState("");

  async function send(e) {
    e.preventDefault();
    if (busy || preview) return;
    const v = url.trim();
    if (!v) return setMsg("Paste the link of your post first.");
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/gallery/music-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...ask, url: v }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "That did not send. Try once more.");
      setSent((n) => n + 1); setUrl("");
    } catch (err) { setMsg(err.message); }
    finally { setBusy(false); }
  }

  return (
    <form className="pt-music-ask" onSubmit={send}>
      <input
        type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="off" value={url} disabled={preview}
        onChange={(e) => { setUrl(e.target.value); setMsg(""); }}
        placeholder="Paste your post's link" aria-label="The link of your post"
      />
      <button type="submit" className="pt-pay-go" disabled={busy || preview}>{busy ? "Sending…" : "Send Brandon my post link"}</button>
      <p className="pt-music-said" role="status" aria-live="polite">
        {msg ? <span className="pt-music-err">{msg}</span> : sent ? "Sent to Brandon. He clears the music from his side. Posting it somewhere else too? Send that link as well." : ""}
      </p>
    </form>
  );
}
