"use client";

// Studio → a gallery → Feedback (2026-12-31): everything clients asked for on
// this gallery's videos, in one list. Tap a time to see that moment, tick a
// note off when it's fixed, upload the new version right there, then email
// them "Your changes are in". Below it: which videos are up for review.
// Data: /api/admin/video-review. The client's side is components/VideoReview.js.

import "../app/theme/video-review.css";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { uploadFilm } from "./AdminUploader";
import { Stamp } from "./VideoReview";
import { useDialog } from "../lib/use-dialog";
import { plural, versionName } from "../lib/video-review-core";

async function post(url, payload) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
const VIDEO = "video/*,.mp4,.mov,.m4v,.webm";
const words = (v) =>
  v.status === "approved" ? `Approved ✓ ${v.approvedBy ? `by ${v.approvedBy}, ` : ""}${v.approvedOn}`
  : v.status === "changes" ? (v.open ? `${plural(v.open, "open note")}` : "All fixed. Upload the new version")
  : v.v > 1 ? "New version up, waiting on them" : "Waiting on them";

export default function ReviewDesk({ gallery, openVideo = null, refresh = 0, onChanged, onSwapped }) {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const [watch, setWatch] = useState(null); // { id, t }: the video open big
  const [picking, setPicking] = useState(null); // null = open by itself when nothing is up yet
  const [ups, setUps] = useState({}); // media id → upload progress words
  const [copied, setCopied] = useState("");

  const act = useCallback(async (key, payload, said) => {
    setBusy(key); setMsg("");
    try {
      const j = await post("/api/admin/video-review", { galleryId: gallery.id, ...payload });
      setData(j);
      if (said) setMsg(said(j));
      if (payload.action !== "list") onChanged?.();
      return j;
    } catch (e) { setMsg(e.message); return null; }
    finally { setBusy(""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gallery.id]);

  useEffect(() => { act("list", { action: "list" }); }, [act, refresh]);
  useEffect(() => { if (openVideo?.id) setWatch({ id: openVideo.id, t: null }); }, [openVideo]);
  const uploading = Object.keys(ups).length > 0;
  useEffect(() => {
    if (!uploading) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);

  if (!data) return <p className="cover-picker-hint">{msg || "Loading feedback…"}</p>;

  const { videos, people } = data;
  const talked = videos.filter((v) => v.on || v.notes.length > 0);
  // Open notes first, then the ones waiting on Brandon's upload, then the rest.
  const rank = (v) => (v.open ? 0 : v.status === "changes" ? 1 : v.status === "waiting" ? 2 : 3);
  const list = [...talked].sort((a, b) => rank(a) - rank(b));
  const open = videos.reduce((n, v) => n + v.open, 0);
  const withOpen = videos.filter((v) => v.open).length;
  const news = videos.filter((v) => v.on && v.status === "waiting" && v.told < v.v);
  const again = news.some((v) => v.v > 1);
  const watching = watch && videos.find((v) => v.id === watch.id);
  const showPick = picking ?? talked.length === 0;

  const tick = (n) => act(`n${n.id}`, { action: "tick", id: n.id, done: !n.done });
  const drop = (n) => { if (window.confirm(`Delete this note for good?\n\n“${n.text}”`)) act(`n${n.id}`, { action: "remove-note", id: n.id }); };
  const toggle = (v) => act(`s${v.id}`, { action: "set", media: [v.id], on: !v.on }, () => (v.on ? `“${v.name}” is not up for review any more.` : `“${v.name}” is up for review.`));

  async function copy(v) {
    const url = `https://rothmediaco.com/g/${gallery.share_token}?watch=${v.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(v.id); setMsg("Link copied. It opens right on this video, no login.");
      setTimeout(() => setCopied(""), 2500);
    } catch { setMsg(`Copy this link: ${url}`); }
  }

  async function newVersion(v, file, fixed) {
    if (!file || ups[v.id]) return;
    if (!/\.(mp4|mov|m4v|webm)$/i.test(file.name)) return setMsg("Pick a video file (mp4 or mov).");
    const say = (t) => setUps((u) => ({ ...u, [v.id]: t }));
    setMsg(""); say("Starting…");
    try {
      const { filenames } = await post("/api/admin/gallery", { action: "media-names", galleryId: gallery.id });
      const taken = new Set(filenames.map((f) => f.replace(/\.[^.]+$/, "").toLowerCase()));
      let name = versionName(v.filename, v.v + 1, file.name);
      const [stem, ext] = [name.replace(/\.[^.]+$/, ""), name.match(/\.[^.]+$/)[0]];
      for (let i = 2; taken.has(name.replace(/\.[^.]+$/, "").toLowerCase()); i++) name = `${stem}-${i}${ext}`;
      const parts = new Map();
      const moved = (k, n) => {
        parts.set(k, n);
        const sum = [...parts.values()].reduce((a, b) => a + b, 0);
        say(`Uploading ${Math.min(99, Math.round((sum / file.size) * 100))}%`);
      };
      const { filename } = await uploadFilm(gallery.id, file, name, { onOrig: (n) => moved(0, n), onPart: moved });
      say("Finishing…");
      const r = await post("/api/admin/gallery", { action: "new-version", galleryId: gallery.id, mediaId: v.id, filename, fixed });
      await act("list", { action: "list" });
      setMsg(`Version ${r.v} of “${v.name}” is up.${r.notesOff === false ? " Its notes didn't tick off, so tick them by hand." : ""}${r.zipCleared ? " The “download everything” zip had the old one in it, so it was taken down." : ""}`);
      onSwapped?.();
      onChanged?.();
    } catch (e) { setMsg(`The new version of “${v.name}” didn't go up: ${e.message}`); }
    finally { setUps((u) => { const n = { ...u }; delete n[v.id]; return n; }); }
  }

  const tools = (v) => (
    <span className="rdesk-tools">
      <Upload video={v} progress={ups[v.id]} onFile={(f, fixed) => newVersion(v, f, fixed)} />
      {v.on && gallery.share_token && <button type="button" className="achip" onClick={() => copy(v)}>{copied === v.id ? "Copied ✓" : "🔗 Copy link"}</button>}
    </span>
  );
  const notes = (v, onJump) => (
    <ul className="rdesk-notes">
      {v.notes.map((n) => (
        <li key={n.id} className={n.done ? "is-done" : ""}>
          <input type="checkbox" checked={n.done} disabled={busy === `n${n.id}`} onChange={() => tick(n)} aria-label={`Fixed: ${n.text}`} />
          <Stamp t={n.t} onJump={onJump} />
          <span className="rdesk-text">{n.text}<em>{[n.by, n.sent, v.v > 1 && `version ${n.v}`].filter(Boolean).join(" · ")}</em></span>
          <button type="button" className="rdesk-x" aria-label={`Delete note: ${n.text}`} title="Delete this note" onClick={() => drop(n)}>×</button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="rdesk">
      <p className="rdesk-sum">
        {open ? <><strong>{plural(open, "open note")}</strong> on {plural(withOpen, "video")}</> : talked.length ? "No open notes." : "Put a video up for review and your client can ask for changes right on it, or approve it as is."}
      </p>

      {news.length > 0 && (
        <div className="rdesk-tell">
          <p>
            <strong>{again ? "Tell them their changes are in" : "Let them know"}</strong>
            <span>{news.map((v) => v.name).join(", ")} {news.length === 1 ? "is" : "are"} up and they haven&apos;t been emailed.{people.length ? ` Goes to ${people.join(", ")}.` : " Nobody on this gallery has an email yet, so copy the link and text it."}</span>
          </p>
          {people.length > 0 && (
            <button type="button" className="abtn" disabled={Boolean(busy) || uploading} onClick={() => act("tell", { action: "tell" }, (j) => {
              const bad = j.results.filter((r) => !r.sent);
              return bad.length ? `Didn't reach ${bad.map((r) => `${r.name} (${r.error})`).join(", ")}.` : `Emailed ${j.results.map((r) => r.name).join(", ")} ✓`;
            })}>{busy === "tell" ? "Sending…" : again ? "Email “Your changes are in”" : "Email “Ready for your review”"}</button>
          )}
        </div>
      )}

      {msg && <p className="cover-picker-hint gfiles-msg" role="status">{msg}</p>}

      {list.length > 0 && (
        <ul className="rdesk-list">
          {list.map((v) => (
            <li key={v.id} className={"rdesk-video is-" + v.status}>
              <button type="button" className="rdesk-shot" onClick={() => setWatch({ id: v.id, t: null })} aria-label={`Watch ${v.name} with its notes`}>
                <Thumb url={v.thumbUrl} />
              </button>
              <div className="rdesk-body">
                <p className="rdesk-head">
                  <strong>{v.name}</strong>
                  {v.v > 1 && <span className="dchip">Version {v.v}</span>}
                  <span className={"dchip" + (v.open ? " is-over" : "")}>{v.on ? words(v) : "Not up for review"}</span>
                </p>
                {v.notes.length > 0 && notes(v, (t) => setWatch({ id: v.id, t }))}
                {tools(v)}
              </div>
            </li>
          ))}
        </ul>
      )}

      <section className="rdesk-pick">
        <button type="button" className="achip" aria-expanded={showPick} onClick={() => setPicking(!showPick)}>{showPick ? "Hide the video list" : "Choose which videos are up for review"}</button>
        {showPick && (videos.length === 0 ? <p className="cover-picker-hint">No videos in this gallery yet.</p> : (
          <>
            <p className="cover-picker-hint">Leave finished videos off, so they don&apos;t invite more changes.</p>
            <ul className="rdesk-all">
              {videos.map((v) => (
                <li key={v.id}>
                  <label>
                    <Thumb url={v.thumbUrl} />
                    <span className="rdesk-allname">{v.name}{v.album && <em>{v.album}</em>}</span>
                    <input type="checkbox" checked={v.on} disabled={busy === `s${v.id}`} onChange={() => { setPicking(true); toggle(v); }} aria-label={`${v.name} up for review`} />
                  </label>
                </li>
              ))}
            </ul>
          </>
        ))}
      </section>

      {watching && (
        <Watch key={watching.id} video={watching} start={watch.t} words={watching.on ? words(watching) : "Not up for review"} onClose={() => setWatch(null)} msg={msg}>
          {(jump) => (
            <>
              {watching.notes.length > 0 ? notes(watching, jump) : <p className="vroom-how">No notes on this one yet.</p>}
              {tools(watching)}
              <label className="vroom-whole"><input type="checkbox" checked={watching.on} disabled={busy === `s${watching.id}`} onChange={() => toggle(watching)} /> Up for review</label>
            </>
          )}
        </Watch>
      )}
    </div>
  );
}

function Thumb({ url }) {
  const [bad, setBad] = useState(false);
  return (
    <span className="rdesk-thumb">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && !bad ? <img src={url} alt="" loading="lazy" onError={() => setBad(true)} /> : <span aria-hidden="true">▶</span>}
    </span>
  );
}

// "Upload new version": pick the file, then it goes. With notes still open it
// asks first whether this one fixes them, so the client never sees fixed work
// marked as not done.
function Upload({ video, progress, onFile }) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  if (progress) return <span className="dchip" role="status">{progress}</span>;
  if (file) {
    const go = (fixed) => { onFile(file, fixed); setFile(null); };
    return (
      <span className="rdesk-ask" role="group" aria-label="Does this version fix the open notes?">
        <span>Does {file.name} fix {video.open === 1 ? "the open note" : `all ${video.open} open notes`}?</span>
        <button type="button" className="achip" onClick={() => go(true)}>Yes, tick {video.open === 1 ? "it" : "them"} off</button>
        <button type="button" className="achip" onClick={() => go(false)}>Not all of it</button>
        <button type="button" className="achip" onClick={() => setFile(null)}>Cancel</button>
      </span>
    );
  }
  return (
    <>
      <input ref={input} type="file" accept={VIDEO} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) video.open ? setFile(f) : onFile(f, false); }} />
      <button type="button" className="achip" onClick={() => input.current?.click()}>⬆ Upload new version</button>
    </>
  );
}

// The video with its notes beside it.
function Watch({ video, start, words: state, onClose, msg, children }) {
  const box = useDialog(true);
  const film = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [video.filename]);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const was = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = was; };
  }, [onClose]);
  const jump = (t) => { if (film.current) { film.current.pause(); film.current.currentTime = t; } };
  return createPortal(
    <div className="vroom is-desk" role="dialog" aria-modal="true" aria-label={`${video.name} with its notes`} ref={box}>
      <header className="vroom-top">
        <p className="vroom-title"><strong>{video.name}</strong><span>{video.v > 1 ? `Version ${video.v} · ` : ""}{state}</span></p>
        <button type="button" className="vroom-x" aria-label="Close" onClick={onClose}>×</button>
      </header>
      <div className="vroom-film">
        {failed && <p className="vroom-fail">This video won&apos;t play here. <a href={video.rawUrl || video.viewUrl} target="_blank" rel="noreferrer">Open it in a new tab ↗</a></p>}
        <video key={video.filename} ref={film} src={video.viewUrl || undefined} poster={video.thumbUrl || undefined} controls playsInline preload="metadata" hidden={failed} onError={() => setFailed(true)} onLoadedMetadata={() => { if (start !== null) jump(start); }} />
      </div>
      <div className="vroom-side">
        {children(jump)}
        {msg && <p className="vroom-how" role="status">{msg}</p>}
      </div>
    </div>,
    document.body
  );
}
