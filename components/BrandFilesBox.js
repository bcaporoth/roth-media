"use client";

// Studio → client page: what they uploaded on their "Logo & files" page
// (lib/brand-files.js, 2026-12-16). Sits at the top beside "Their website" so
// it shows on every tab. Tap a file to download the original.
import "../app/portal/admin/brand-files.css";
import { useState } from "react";

const isImage = (a) => /^image\//.test(a?.mime || "") || /\.(png|jpe?g|webp|gif|svg)$/i.test(a?.filename || "");
const ext = (name) => (String(name || "").split(".").pop() || "file").toUpperCase().slice(0, 4);
const fmt = (iso) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");

export default function BrandFilesBox({ files, firstName }) {
  const [copied, setCopied] = useState(false);
  if (!files?.ready) return null;
  const all = [...(files.logos || []), ...(files.others || [])];
  const latest = all.reduce((m, a) => (a.created_at > m ? a.created_at : m), "");
  const who = firstName || "They";
  async function copy() {
    try { await navigator.clipboard.writeText(`${window.location.origin}/portal/logo`); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {}
  }
  const tile = (a) => (
    <li key={a.id}>
      <a className="cprof-bf-tile" href={a.download || a.url} target="_blank" rel="noreferrer" title={`Download ${a.filename}`}>
        {isImage(a) && a.url ? <img src={a.url} alt={a.filename} /> : <span>{ext(a.filename)}</span>}
      </a>
      <small>{a.filename}</small>
    </li>
  );
  return (
    <div className="cprof-musicq cprof-bf" id="brand-files">
      <strong>Logo &amp; brand files <em className={"cprof-musicq-state" + (all.length ? " is-on" : "")}>{all.length ? `${all.length} file${all.length === 1 ? "" : "s"}` : "None yet"}</em></strong>
      {files.logos?.length > 0 && <ul className="cprof-bf-list cprof-bf-logos" aria-label="Logos">{files.logos.map(tile)}</ul>}
      {files.others?.length > 0 && <ul className="cprof-bf-list" aria-label="Other brand files">{files.others.map(tile)}</ul>}
      {files.note && <p className="cprof-bf-note"><span>Colors and fonts:</span> {files.note}</p>}
      <p className="gcard-meta" role="status">
        {all.length ? `Last upload ${fmt(latest)}. Tap a file to download it. ` : `${who} can upload a logo and brand files from "Logo & files" in their menu. `}
        <button type="button" className="achip" onClick={copy}>{copied ? "Copied" : "Copy link to their page"}</button>
      </p>
    </div>
  );
}
