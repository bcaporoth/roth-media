"use client";

// The Scripts sheet (2026-12-02): every client's script in one table, for
// Brandon. Pick a client, or search, then tap a row to open that script on
// the editing page (…/days/<day>/edit#scr-<script>, components/DayDoc.js).
// On top, like opening Google Drive: the projects you touched last (2027-01-02).
//
// A row is NOT an <a> (2026-12-02, Brandon: "allow me to copy and paste"): a
// link swallows a drag on a computer and a long-press on a phone, so nothing
// in it could be selected. It is a row that opens on a plain tap or Enter, and
// leaves you alone when you have just selected some of its words.

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

// Always New York, so the server and the browser draw the same date.
const dayOf = (iso) => {
  try {
    const d = new Date(iso);
    const sameYear = d.toLocaleDateString("en-US", { year: "numeric", timeZone: "America/New_York" }) === new Date().toLocaleDateString("en-US", { year: "numeric", timeZone: "America/New_York" });
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }), timeZone: "America/New_York" });
  } catch { return ""; }
};

export default function ScriptsSheet({ initial }) {
  const rows = initial || [];
  const [client, setClient] = useState("");
  const [query, setQuery] = useState("");
  const router = useRouter();
  const hrefOf = (r) => `${r.client_id === "none" ? "/portal" : `/portal/admin/clients/${r.client_id}`}/days/${r.day_id}${r.client_id === "none" ? "" : "/edit"}#scr-${r.id}`;
  const selecting = () => Boolean(String(window.getSelection?.() || "").trim());
  const open = (r, newTab) => { if (newTab) window.open(hrefOf(r), "_blank", "noopener"); else router.push(hrefOf(r)); };
  // A tap waits a beat before it opens the script, so a double or triple
  // click (select a word, select the cell) and a drag never open it.
  const wait = useRef(null);
  useEffect(() => () => clearTimeout(wait.current), []);
  const tap = (e, r) => {
    clearTimeout(wait.current);
    if (e.detail > 1 || selecting()) return;
    const newTab = e.metaKey || e.ctrlKey;
    wait.current = setTimeout(() => { if (!selecting()) open(r, newTab); }, 260);
  };

  const clients = useMemo(() => {
    const by = new Map();
    // By name, not id: the same person can sit in the client list twice.
    for (const r of rows) { const k = r.client.toLowerCase(); const c = by.get(k) || { id: k, name: r.client, n: 0 }; c.n += 1; by.set(k, c); }
    return [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [rows]);

  const q = query.trim().toLowerCase();
  const shown = useMemo(() => rows.filter((r) => (!client || r.client.toLowerCase() === client) && (!q || `${r.client} ${r.title} ${r.goal} ${r.project}`.toLowerCase().includes(q))), [rows, client, q]);

  // One per project, last changed first.
  const [all, setAll] = useState(false);
  const projects = useMemo(() => {
    const by = new Map();
    for (const r of shown) {
      if (r.client_id === "none") continue;
      const p = by.get(r.day_id) || { id: r.day_id, client_id: r.client_id, client: r.client, name: r.project, n: 0, at: "" };
      p.n += 1;
      if (String(r.updated_at) > p.at) p.at = String(r.updated_at);
      by.set(r.day_id, p);
    }
    return [...by.values()].sort((a, b) => b.at.localeCompare(a.at));
  }, [shown]);

  if (!initial) return <p className="inbox-hint">The scripts could not be loaded. Refresh the page to try again.</p>;
  if (!rows.length) return <p className="inbox-hint">No scripts yet. Add one inside a client&apos;s project and it shows up here.</p>;

  return (
    <div className="ssheet">
      <div className="atoolbar">
        <input type="search" placeholder="Search a script, a client, a project…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search scripts" />
      </div>
      <div className="inbox-filters" aria-label="Whose scripts to show">
        <button type="button" aria-pressed={!client} className={"ifilter" + (!client ? " is-on" : "")} onClick={() => setClient("")}>Everyone <span className="ifilter-n">{rows.length}</span></button>
        {clients.map((c) => (
          <button key={c.id} type="button" aria-pressed={client === c.id} className={"ifilter" + (client === c.id ? " is-on" : "")} onClick={() => setClient(client === c.id ? "" : c.id)}>{c.name} <span className="ifilter-n">{c.n}</span></button>
        ))}
      </div>

      {projects.length > 0 && (
        <section className="sdocs" aria-label="Projects, last changed first">
          <ul>
            {(all ? projects : projects.slice(0, 6)).map((p) => (
              <li key={p.id}><a href={`/portal/admin/clients/${p.client_id}/days/${p.id}/edit`}><strong>{p.name}</strong><span>{p.client}</span><em>{p.n} script{p.n === 1 ? "" : "s"} · changed {dayOf(p.at)}</em></a></li>
            ))}
          </ul>
          {projects.length > 6 && <button type="button" className="achip" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${projects.length} projects`}</button>}
        </section>
      )}

      <div className="ssheet-grid" role="table" aria-label="Every script">
        <div className="ssheet-head" role="row">
          <span role="columnheader">#</span>
          <span role="columnheader">Client</span>
          <span role="columnheader">Script</span>
          <span role="columnheader">What it is for</span>
          <span role="columnheader">Project</span>
          <span role="columnheader">Changed</span>
        </div>
        {shown.map((r, n) => (
          <div key={r.id} className="ssheet-row" role="row" tabIndex={0} aria-label={`Open ${r.title || "this script"}, ${r.client}`} onClick={(e) => tap(e, r)} onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) open(r, e.metaKey || e.ctrlKey); }}>
            <span className="ssheet-n" role="cell">{n + 1}</span>
            <span className="ssheet-client" role="cell">{r.client}</span>
            <span className={"ssheet-title" + (r.title ? "" : " is-blank")} role="cell">{r.title || "No name yet"}</span>
            <span className="ssheet-goal" role="cell">{r.goal}</span>
            <span className="ssheet-proj" role="cell">{r.project}</span>
            <span className="ssheet-when" role="cell">{dayOf(r.updated_at)}</span>
          </div>
        ))}
        {!shown.length && <p className="ssheet-none">No script matches that.</p>}
      </div>
    </div>
  );
}
