"use client";

// Logo & brand files (lib/brand-files.js, 2026-12-16): the client's simple
// page. Three things, top to bottom: their logo, any other brand files, and
// one box for colors and fonts. Uploads go straight to storage on a signed
// link (the same sign → PUT → done steps as the brand palette).
import { useRef, useState } from "react";
import { confirmTap } from "../lib/confirm-tap";

const isImage = (a) => /^image\//.test(a?.mime || "") || /\.(png|jpe?g|webp|gif|svg)$/i.test(a?.filename || "");
const ext = (name) => (String(name || "").split(".").pop() || "file").toUpperCase().slice(0, 4);

async function post(payload) {
  const res = await fetch("/api/portal/brand-files", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.error) throw new Error(json.error || `Something went wrong (${res.status})`);
  return json;
}

async function size(file) {
  if (!/^image\//.test(file.type) || /svg/.test(file.type)) return { width: null, height: null };
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
    return { width: img.naturalWidth, height: img.naturalHeight };
  } catch { return { width: null, height: null }; } finally { URL.revokeObjectURL(url); }
}

function Files({ kind, list, setList, onError }) {
  const [busy, setBusy] = useState("");
  const input = useRef(null);
  const isLogo = kind === "logo";
  async function upload(files) {
    onError("");
    for (const file of [...files]) {
      setBusy(`Uploading ${file.name}…`);
      try {
        const m = await size(file);
        const contentType = file.type || "application/octet-stream";
        const s = await post({ action: "sign", kind, filename: file.name, contentType, bytes: file.size });
        const put = await fetch(s.url, { method: "PUT", headers: { "Content-Type": s.contentType }, body: file });
        if (!put.ok) throw new Error(`Upload failed (${put.status})`);
        const label = isLogo ? (list.some((a) => a.label === "Main logo") ? "Other" : "Main logo") : "";
        const r = await post({ action: "done", id: s.id, key: s.key, kind, label, filename: file.name, contentType, bytes: file.size, width: m.width, height: m.height });
        setList((a) => [...a, r.asset]);
      } catch (err) { onError(`${file.name}: ${err.message}`); }
    }
    setBusy("");
    if (input.current) input.current.value = "";
  }
  async function remove(a) {
    if (!confirmTap(`Remove ${a.filename || "this file"}?`)) return;
    try { await post({ action: "remove", id: a.id }); setList((x) => x.filter((y) => y.id !== a.id)); } catch (err) { onError(err.message); }
  }
  const accept = isLogo ? "image/*,.svg,.pdf,.ai,.eps" : undefined;
  return (
    <div className="bp-assets">
      {list.length > 0 && (
        <ul className={"bp-tiles" + (isLogo ? " bp-tiles--logo" : "")}>
          {list.map((a) => (
            <li key={a.id} className="bp-tile">
              <a href={a.download || a.url} className="bp-tile-img" target="_blank" rel="noreferrer" title="Download the original">
                {isImage(a) && a.url ? <img src={a.url} alt={a.label || a.filename} /> : <span className="bp-tile-file">{ext(a.filename)}</span>}
              </a>
              <span className="bp-tile-name">{a.filename}</span>
              <button type="button" className="bp-x" onClick={() => remove(a)} aria-label={`Remove ${a.filename}`}>×</button>
            </li>
          ))}
        </ul>
      )}
      <label className={"bp-drop" + (busy ? " is-busy" : "")}>
        <input ref={input} type="file" multiple accept={accept} onChange={(e) => e.target.files?.length && upload(e.target.files)} disabled={!!busy} />
        <span>{busy || (list.length ? (isLogo ? "+ Add a new or different logo" : "+ Add more files") : isLogo ? "Upload your logo" : "Upload files")}</span>
      </label>
    </div>
  );
}

export default function BrandFiles({ initial }) {
  const [logos, setLogos] = useState(initial.logos || []);
  const [others, setOthers] = useState(initial.others || []);
  const [note, setNote] = useState(initial.note || "");
  const [saved, setSaved] = useState(initial.note || "");
  const [state, setState] = useState("");
  const [error, setError] = useState("");
  async function saveNote(e) {
    e.preventDefault();
    setState("Saving…"); setError("");
    try { const r = await post({ action: "note", note }); setNote(r.note); setSaved(r.note); setState("Saved"); } catch (err) { setState(""); setError(err.message); }
  }
  return (
    <div className="bp bf">
      {error && <p className="bp-error" role="alert">{error}</p>}
      <section className="bf-block" aria-labelledby="bf-logo">
        <h2 id="bf-logo" className="bp-label">Your logo</h2>
        <p className="bp-help">PNG, SVG, PDF or AI. The biggest, cleanest version you have. Got a light and a dark version? Add both.</p>
        <Files kind="logo" list={logos} setList={setLogos} onError={setError} />
      </section>
      <section className="bf-block" aria-labelledby="bf-other">
        <h2 id="bf-other" className="bp-label">Other brand files</h2>
        <p className="bp-help">Anything else with your brand on it: a brand guide, fonts, product photos, a zip from your designer.</p>
        <Files kind="other" list={others} setList={setOthers} onError={setError} />
      </section>
      <form className="bf-block" aria-labelledby="bf-note" onSubmit={saveNote}>
        <label id="bf-note" htmlFor="bf-note-box" className="bp-label">Colors and fonts <span className="bp-help">(optional)</span></label>
        <textarea id="bf-note-box" className="bp-input" rows={3} maxLength={1000} value={note} onChange={(e) => { setNote(e.target.value); setState(""); }} placeholder={"Like: green #2F5D3A, cream #F4EEDC. Font: Playfair Display."} />
        <div className="bf-row">
          <button type="submit" className="bf-save" disabled={note === saved || state === "Saving…"}>Save</button>
          {state && <span className="bp-help" role="status">{state}</span>}
        </div>
      </form>
    </div>
  );
}
