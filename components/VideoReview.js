"use client";

// "Ready for you to look over", at the top of a client's gallery: every video
// Brandon put up for review. Tap one and it opens big, with the notes beside
// it: pause where something is off, say what to change, send it all at once;
// or "Approve as is". Works from the share link with no login.
// See lib/video-review-core.js for how a video's state is worked out.
//
// Opened from three places: a card here, the video's own tile or viewer in the
// gallery below (components/PortalGallery.js fires "rm-review"), or a link
// with ?watch=<media id> (Brandon's email).

import "../app/theme/video-review.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "../lib/use-dialog";
import { NOTE_MAX, NOTES_PER_SEND, clock, filmName, plural, reviewWords } from "../lib/video-review-core";

const read = (k) => { try { return JSON.parse(window.localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v ? window.localStorage.setItem(k, JSON.stringify(v)) : window.localStorage.removeItem(k); } catch {} };

// who: { token } on a share link, { galleryId } when signed in.
export default function VideoReview({ items = [], who, videoPoster = null, asBrandon = false }) {
  const videos = items.filter((it) => it.review);
  const [said, setSaid] = useState({}); // media id → the state after they answered
  const [openId, setOpenId] = useState(null);
  const ids = videos.map((v) => v.id).join();

  useEffect(() => {
    const open = (e) => { if (ids.split(",").includes(e.detail)) setOpenId(e.detail); };
    window.addEventListener("rm-review", open);
    const want = new URLSearchParams(window.location.search).get("watch");
    if (want) open({ detail: want });
    return () => window.removeEventListener("rm-review", open);
  }, [ids]);

  const close = useCallback(() => {
    setOpenId(null);
    // So a reload, or sharing the page, doesn't open the video again.
    const u = new URL(window.location.href);
    if (u.searchParams.has("watch")) { u.searchParams.delete("watch"); window.history.replaceState(window.history.state, "", u); }
  }, []);

  if (!videos.length) return null;
  const stateOf = (v) => said[v.id] || v.review;
  const answered = (id, state) => {
    setSaid((s) => ({ ...s, [id]: state }));
    window.dispatchEvent(new CustomEvent("rm-review-said", { detail: { id, words: reviewWords(state) } }));
  };
  const left = videos.filter((v) => stateOf(v).status === "waiting");
  const back = left.filter((v) => stateOf(v).v > 1).length;
  const open = videos.find((v) => v.id === openId);
  const next = left.find((v) => v.id !== openId);

  return (
    <section className="vrv" aria-labelledby="vrv-h">
      <div className="vrv-in">
        <h2 id="vrv-h" className="vrv-title">{back ? "Your changes are in" : left.length ? "Ready for you to look over" : "Your videos"}</h2>
        <p className="vrv-sub">
          {left.length
            ? `Watch ${left.length === 1 ? "it" : "each one"} through. Approve it, or tell me what to change.`
            : "You've answered on every video. Open one to see your notes or add another."}
        </p>
        <ul className="vrv-list">
          {videos.map((v) => {
            const s = stateOf(v);
            const poster = v.thumbUrl || videoPoster;
            const name = filmName(v.filename, v.name);
            return (
              <li key={v.id}>
                <button type="button" className={"vrv-card is-" + s.status} onClick={() => setOpenId(v.id)} aria-label={`${name}: ${reviewWords(s)}. Open it`}>
                  <span className="vrv-shot">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {poster && <img src={poster} alt="" loading="lazy" />}
                    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
                  </span>
                  <span className="vrv-name">{name}</span>
                  <span className="vrv-state">{reviewWords(s)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {open && (
        <Room
          key={open.id}
          video={open}
          state={stateOf(open)}
          who={who}
          poster={open.thumbUrl || videoPoster}
          asBrandon={asBrandon}
          onAnswered={(s) => answered(open.id, s)}
          onNext={next ? () => setOpenId(next.id) : null}
          onClose={close}
        />
      )}
    </section>
  );
}

function Room({ video, state, who, poster, asBrandon, onAnswered, onNext, onClose }) {
  const name = filmName(video.filename, video.name);
  const box = useDialog(true);
  const film = useRef(null);
  const field = useRef(null);
  const side = useRef(null);
  const batch = useRef({ of: "", id: "" });
  const draftKey = `rm-review:${video.id}:${state.v}`;
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(0);
  const [at, setAt] = useState(null); // the moment this note is about, set when they start typing
  const [whole, setWhole] = useState(false); // "about the whole video"
  const [text, setText] = useState("");
  const [drafts, setDrafts] = useState([]); // [{ t, text }] not sent yet
  const [writing, setWriting] = useState(state.status === "waiting" ? null : false); // null = nothing picked yet
  const [person, setPerson] = useState("");
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [told, setTold] = useState("");
  const loaded = useRef(false);
  const needName = Boolean(who.token) && !asBrandon;

  // Notes not sent yet are kept on this phone or computer, so closing the
  // video (or the browser) never loses them.
  useEffect(() => {
    const d = read(draftKey);
    if (Array.isArray(d?.drafts)) {
      setDrafts(d.drafts); setText(d.text || ""); setAt(typeof d.at === "number" ? d.at : null); setWhole(d.whole === true);
      if (d.drafts.length || d.text) setWriting(true);
    }
    setPerson(String(read("rm-review-name") || ""));
    loaded.current = true;
  }, [draftKey]);
  useEffect(() => {
    if (loaded.current) write(draftKey, drafts.length || text.trim() ? { drafts, text, at, whole } : null);
  }, [draftKey, drafts, text, at, whole]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = was; };
  }, [onClose]);

  const jump = (t) => {
    const v = film.current;
    if (!v || t === null) return;
    v.pause();
    v.currentTime = t;
    setNow(t);
  };
  const start = () => {
    setWriting(true); setTold(""); setMsg("");
    film.current?.pause();
    setAt(film.current?.currentTime || 0);
    setTimeout(() => field.current?.focus(), 30);
  };
  const type = (v) => {
    // The note belongs to where the video was when they began to type it.
    if (!text && v && film.current) { film.current.pause(); setAt(film.current.currentTime || 0); }
    setText(v); setMsg("");
  };
  const typed = () => (text.trim() ? [{ t: whole ? null : at ?? now, text: text.trim() }] : []);
  const add = () => {
    if (!text.trim()) return setMsg("Write what you want changed first.");
    if (drafts.length >= NOTES_PER_SEND - 1) return setMsg("That's a full page of notes. Send these first, then add more.");
    setDrafts([...drafts, ...typed()].sort((a, b) => (a.t ?? -1) - (b.t ?? -1)));
    setText(""); setAt(null); setWhole(false); setMsg("");
    setTold("Note added. Keep watching, or send it to Brandon.");
  };
  const all = [...drafts, ...typed()];

  async function send(kind) {
    if (busy) return;
    if (kind === "notes" && !all.length) return setMsg("Write what you want changed first.");
    if (needName && !person.trim()) { setMsg("Type your name first, so Brandon knows who it's from."); return; }
    setBusy(kind); setMsg(""); setTold("");
    // The same words keep the same id, so a retry after a dropped connection never doubles them.
    const of = kind + JSON.stringify(all);
    if (batch.current.of !== of) batch.current = { of, id: crypto.randomUUID() };
    try {
      const res = await fetch("/api/gallery/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...who, media: video.id, v: state.v, kind, batch: batch.current.id, name: person, notes: all }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "That did not send. Try once more.");
      batch.current = { of: "", id: "" };
      if (needName) write("rm-review-name", person.trim());
      if (kind === "notes") { setDrafts([]); setText(""); setAt(null); setWhole(false); }
      film.current?.pause();
      setWriting(false);
      onAnswered(json.state);
      side.current?.scrollTo({ top: 0 }); // on a phone the thank-you would land above what they see
      setTold(kind === "approve" ? "Approved. Brandon knows it's good to go." : `Sent to Brandon: ${plural(all.length, "change")}. You'll hear from him when the new version is up.`);
    } catch (err) {
      setMsg(err.message === "Failed to fetch" || err.message === "Load failed" ? "No connection. Your notes are still here. Try once more." : err.message);
    } finally { setBusy(""); }
  }

  const nameField = needName && (
    <label className="vroom-name">Your name
      <input type="text" value={person} maxLength={60} autoComplete="name" onChange={(e) => { setPerson(e.target.value); setMsg(""); }} />
    </label>
  );
  const approve = (
    <button type="button" className="vroom-btn is-main" disabled={Boolean(busy)} onClick={() => send("approve")}>{busy === "approve" ? "Saving…" : "Approve as is"}</button>
  );

  return createPortal(
    <div className="vroom" role="dialog" aria-modal="true" aria-label={`Look over ${name}`} ref={box}>
      <header className="vroom-top">
        <p className="vroom-title"><strong>{name}</strong>{state.v > 1 && <span>Version {state.v}</span>}</p>
        <button type="button" className="vroom-x" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <div className="vroom-film">
        {failed && <p className="vroom-fail">This video won&apos;t play in this browser. <a href={video.webUrl} target="_blank" rel="noopener noreferrer">Open it on its own</a>, or try Safari.</p>}
        <video ref={film} src={video.reviewUrl || video.webUrl} poster={poster || undefined} controls controlsList="nodownload" playsInline preload="metadata" hidden={failed} onError={() => setFailed(true)} onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} onSeeked={(e) => { setNow(e.currentTarget.currentTime); if (text && !whole && e.currentTarget.paused) setAt(e.currentTarget.currentTime); }} />
      </div>
      <div className="vroom-side" ref={side}>
        {state.v > 1 && state.status === "waiting" && <p className="vroom-in"><strong>Your changes are in.</strong> This is the new version. Watch it through and tell me if it&apos;s right.</p>}
        {state.status === "approved" && writing !== true && <p className="vroom-in is-ok"><strong>Approved ✓</strong> {state.approvedBy ? `${state.approvedBy}, ` : ""}{state.approvedOn}</p>}
        <p className="vroom-told" role="status" aria-live="polite">{told}</p>

        {writing === true ? (
          <form className="vroom-form" onSubmit={(e) => { e.preventDefault(); send("notes"); }}>
            <label htmlFor="vroom-text">What should change?</label>
            <p className="vroom-at" id="vroom-at">{whole ? "About the whole video" : <>At <b>{clock(text ? at : now)}</b>. Move the video to change the spot.</>}</p>
            <textarea ref={field} id="vroom-text" aria-describedby="vroom-at" rows={3} maxLength={NOTE_MAX} value={text} onChange={(e) => type(e.target.value)} placeholder="Example: use the other shot of the front door here" />
            <label className="vroom-whole"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> This is about the whole video</label>
            {drafts.length > 0 && (
              <ul className="vroom-drafts" aria-label="Not sent yet">
                {drafts.map((d, i) => (
                  <li key={i}>
                    <Stamp t={d.t} onJump={jump} />
                    <span className="vroom-text">{d.text}</span>
                    <button type="button" className="vroom-drop" aria-label={`Take out the note: ${d.text}`} onClick={() => setDrafts(drafts.filter((_, k) => k !== i))}>×</button>
                  </li>
                ))}
              </ul>
            )}
            {nameField}
            <div className="vroom-acts">
              <button type="button" className="vroom-btn" disabled={Boolean(busy)} onClick={add}>Add another note</button>
              <button type="submit" className="vroom-btn is-main" disabled={Boolean(busy)}>{busy === "notes" ? "Sending…" : all.length > 1 ? `Send ${all.length} changes` : "Send to Brandon"}</button>
            </div>
            {!all.length && <button type="button" className="vroom-back" onClick={() => { setWriting(state.status === "waiting" ? null : false); setMsg(""); }}>Never mind</button>}
          </form>
        ) : (
          <>
            {writing === null && state.status === "waiting" && (
              <>
                <p className="vroom-how">Something off? Pause right there and tap Request a change.</p>
                {nameField}
              </>
            )}
            <div className="vroom-acts">
              <button type="button" className="vroom-btn" onClick={start}>{state.status === "waiting" ? "Request a change" : "Request another change"}</button>
              {state.status === "waiting" && approve}
              {state.status === "approved" && video.downloadUrl && <a className="vroom-btn" href={video.downloadUrl}>Save the video ↓</a>}
              {state.status !== "waiting" && onNext && <button type="button" className="vroom-btn is-main" onClick={onNext}>Next video →</button>}
            </div>
          </>
        )}
        {msg && <p className="vroom-err" role="alert">{msg}</p>}
        {asBrandon && <p className="vroom-how">You&apos;re signed in as Brandon. What you send here is saved as your own note, and nothing is emailed.</p>}

        {state.notes.length > 0 && (
          <section className="vroom-sent">
            <h3>{state.v > 1 && state.status === "waiting" ? "What you asked for" : "Your notes"}</h3>
            <ul>
              {state.notes.map((n) => (
                <li key={n.id} className={n.done ? "is-done" : ""}>
                  <Stamp t={n.t} onJump={jump} />
                  <span className="vroom-text">{n.text}<em>{n.by ? `${n.by} · ` : ""}{n.done ? "Done ✓" : `Sent ${n.sent}`}{state.v > 1 && ` · version ${n.v}`}</em></span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>,
    document.body
  );
}

export function Stamp({ t, onJump }) {
  return t === null || t === undefined
    ? <span className="vroom-stamp is-whole">All</span>
    : <button type="button" className="vroom-stamp" aria-label={`Go to ${clock(t)}`} onClick={() => onJump(t)}>{clock(t)}</button>;
}
