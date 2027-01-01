"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AdminUploader from "./AdminUploader";
import { isNoEmail } from "../lib/no-email";
import { SORTS, DEFAULT_SORT, cleanSort, sortGalleries } from "../lib/gallery-sort";

const SORT_KEY = "studio-gallery-sort"; // the last pick, kept on this device

// Studio → Galleries: compact counts, search/sort, cover-photo cards, the
// uploader and Guest Reel. The frame around it (tabs, Look, footer) is the
// shared StudioShell — the page wraps this in it.

function fmtDate(d) {
  if (!d) return null;
  return new Date(d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

// A moment (not a calendar date), on Brandon's clock.
function fmtMoment(iso) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });
}

function initials(title) {
  return (title || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
}

export default function AdminDashboard({ galleries }) {
  const [uploaderOpen, setUploaderOpen] = useState(false);
  // "+ New gallery" on a client's page lands here with ?client=<id>: the form
  // opens by itself with that client already picked (2026-12-04).
  const [presetClient, setPresetClient] = useState("");
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("client") || "";
    if (id) { setPresetClient(id); setUploaderOpen(true); }
  }, []);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(DEFAULT_SORT);
  useEffect(() => {
    try { setSort(cleanSort(JSON.parse(window.localStorage.getItem(SORT_KEY)))); } catch {}
  }, []);
  // Picking the one that's already on turns it around.
  function pickSort(id) {
    const next = { id, flip: sort.id === id ? !sort.flip : false };
    setSort(next);
    try { window.localStorage.setItem(SORT_KEY, JSON.stringify(next)); } catch {}
  }
  const [copiedId, setCopiedId] = useState(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = galleries;
    if (q) {
      list = list.filter((g) =>
        [g.title, g.clientName, g.clientEmail]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }
    return sortGalleries(list, sort);
  }, [galleries, query, sort]);

  const totalItems = galleries.reduce((n, g) => n + (g.media_count || 0), 0);
  const clientCount = new Set(
    galleries.map((g) => g.clientEmail).filter(Boolean)
  ).size;
  const latest = galleries.reduce(
    (best, g) =>
      !best || new Date(g.created_at) > new Date(best.created_at) ? g : best,
    null
  );

  async function copyLink(g) {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/g/${g.share_token}`
      );
      setCopiedId(g.id);
      setTimeout(() => setCopiedId((id) => (id === g.id ? null : id)), 2000);
    } catch {
      window.prompt("Copy the share link:", `${window.location.origin}/g/${g.share_token}`);
    }
  }

  const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

  return (
    <>
        <p className="gcounts" aria-label="What you're hosting">
          <span title="Every gallery you've published, sneak peeks included."><b>{plural(galleries.length, "gallery", "galleries")}</b></span>
          <span title="Photos and videos across all galleries."><b>{plural(totalItems, "file")}</b></span>
          <span title="People who own a gallery — manage them under Clients."><b>{plural(clientCount, "client")}</b></span>
          {latest && <span title="The most recently published gallery.">Latest: <b>{latest.title}</b> · {fmtDate(latest.created_at)}</span>}
        </p>

        <div className="atoolbar">
          <input
            type="search"
            placeholder="Search galleries or clients…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search galleries"
          />
          <button
            type="button"
            className="abtn"
            onClick={() => setUploaderOpen(!uploaderOpen)}
          >
            {uploaderOpen ? "Close" : "+ New gallery"}
          </button>
        </div>

        <div className="gsort" role="group" aria-label="Sort galleries by">
          <span className="gsort-label" aria-hidden="true">Sort by</span>
          {SORTS.map((s) => {
            const on = s.id === sort.id;
            return (
              <button key={s.id} type="button" className={"achip" + (on ? " is-on" : "")} aria-pressed={on} title={on ? "Tap again to flip the order" : undefined} onClick={() => pickSort(s.id)}>
                {s.label}
                {on && <span className="gsort-way"> · {s.ways[sort.flip ? 1 : 0]}</span>}
              </button>
            );
          })}
        </div>

        {uploaderOpen && (
          <section className="anew">
            <h2>Add a gallery</h2>
            <p className="anew-hint">
              Upload straight from this page — photos get web sizes made
              automatically, videos get a preview frame, and you get a share
              link anyone can open.
            </p>
            <AdminUploader presetClient={presetClient} />
          </section>
        )}

        <section className="agrid-wrap">
          {shown.length === 0 && (
            <p className="portal-empty">
              {galleries.length === 0
                ? "No galleries yet — hit “+ New gallery” to add your first."
                : "Nothing matches that search."}
            </p>
          )}
          <div className="agrid">
            {shown.map((g) => (
              <article
                className="gcard"
                key={g.id}
              >
                <Link
                  href={`/portal/gallery/${g.id}`}
                  className="gcard-cover"
                  title="Open gallery"
                >
                  {g.coverUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={g.coverUrl} alt="" loading="lazy" />
                  ) : (
                    <span className="gcard-blank" aria-hidden="true">
                      {initials(g.title)}
                    </span>
                  )}
                  <span className="gcard-count">
                    {g.media_count || 0} items
                  </span>
                </Link>
                <div className="gcard-body">
                  <strong className="gcard-title">{g.title}</strong>
                  <span className="gcard-meta">
                    {g.clientName || (isNoEmail(g.clientEmail) ? "no email yet" : g.clientEmail)}
                    {g.clientName && g.clientEmail
                      ? ` · ${isNoEmail(g.clientEmail) ? "no email yet" : g.clientEmail}`
                      : ""}
                  </span>
                  {g.event_date && <span className="gcard-meta">Event {fmtDate(g.event_date)}</span>}
                  <span className="gcard-meta">
                    {g.lastUploadAt ? `Last upload ${fmtMoment(g.lastUploadAt)}` : "Nothing uploaded yet"}
                  </span>
                  <span className="gcard-meta">Made {fmtMoment(g.created_at)}</span>
                  <span className="gcard-meta gcard-activity">
                    {g.activity
                      ? `Opened ${g.activity.views}× · ${g.activity.saves} saved · last ${fmtDate(g.activity.last)}`
                      : "Not opened yet"}
                  </span>
                  <div className="gcard-actions">
                    <Link className="achip" href={`/portal/gallery/${g.id}`}>
                      View
                    </Link>
                    <button
                      type="button"
                      className={
                        "achip" + (copiedId === g.id ? " is-done" : "")
                      }
                      onClick={() => copyLink(g)}
                    >
                      {copiedId === g.id ? "Copied ✓" : "Copy link"}
                    </button>
                    <a
                      className="achip"
                      href={`/g/${g.share_token}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open ↗
                    </a>
                    <Link className="achip gcard-manage" href={`/portal/admin/gallery/${g.id}`}>
                      Edit →
                    </Link>
                    <Link
                      className="achip achip-danger"
                      title="Delete this gallery"
                      href={`/portal/admin/gallery/${g.id}?tab=delete`}
                    >
                      Delete
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
    </>
  );
}
