"use client";

import { useDialog } from "../lib/use-dialog";
import "../app/theme/portal.css";
import { useState, useEffect, useCallback, useRef } from "react";

// Client-side gallery viewer: order-preserving masonry, lightbox with
// keyboard + swipe nav, per-item download. Handles photos and videos;
// all URLs arrive pre-signed from the server.
//
// Layout note: the grid used to be CSS multi-columns, which flow items
// DOWN each column — so the top row showed photo #1 next to photos from
// the middle and end of the day. Items are now dealt round-robin into
// explicit columns (item i → column i % N), which keeps the masonry look
// while reading left-to-right in true album order.
import { albumSlug } from "../lib/albums";
import { PHONE_SAVE_MAX } from "../lib/phone-save";
import { reviewWords } from "../lib/video-review-core";

// layout (2026-11-29, Look tab): "masonry" (natural shapes, the default),
// "grid" (neat squares, read left to right) or "story" (one big photo at a
// time, down the page).
// A drawn padlock (no emoji: it matches the thin icons on the rest of the page).
function LockIcon() {
  return (
    <svg className="pgal-lock-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export default function PortalGallery({ items, title, videoPoster = null, groupWord = "album", startFolder = null, onTab = null, layout = "masonry", lock = null, musicLink = "" }) {
  // lock (lib/gallery-lock.js): a bill is open, so everything can be seen and nothing saved.
  // The server sends no download links then; this only swaps the buttons for one plain line.
  const [lightbox, setLightbox] = useState(null);
  // Folder tabs: null = everything; otherwise one group's key. A new set of
  // items (another day opened) starts back on "All".
  const [tab, setTab] = useState(null);
  // A link can open on one folder (startFolder = its slug, see lib/albums.js).
  useEffect(() => {
    const hit = startFolder ? items.find((it) => it.section && albumSlug(it.section) === startFolder) : null;
    setTab(hit ? hit.section : null);
  }, [items, startFolder]);
  const pickTab = (key) => { setTab(key); onTab?.(key); };
  // Videos up for review (components/VideoReview.js, further up the page): their
  // tile says where they stand, and tapping one opens the review screen.
  const [reviewSaid, setReviewSaid] = useState({});
  useEffect(() => {
    const on = (e) => setReviewSaid((r) => ({ ...r, [e.detail.id]: e.detail.words }));
    window.addEventListener("rm-review-said", on);
    return () => window.removeEventListener("rm-review-said", on);
  }, []);
  const openReview = (item) => { setLightbox(null); window.dispatchEvent(new CustomEvent("rm-review", { detail: item.id })); };
  const visibleRef = useRef(null); // indices the viewer's ‹ › walk through
  const [cols, setCols] = useState(3);
  const [saving, setSaving] = useState(null);
  const [touchShare, setTouchShare] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const touchRef = useRef(null);

  // Phones/tablets that can hand a file to the native share sheet get a
  // "save to Photos" flow; everyone else keeps the plain download link.
  useEffect(() => {
    setTouchShare(
      typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        window.matchMedia("(hover: none) and (pointer: coarse)").matches
    );
  }, []);

  // Fetch the original and open the OS share sheet — on iOS/Android that
  // includes "Save Image" / "Save Video", which drops it straight into the
  // photo library (a plain download link can only reach the Files app).
  // Photos AND videos go through here. Large files can outlive the tap's
  // user-activation window (Safari then throws NotAllowedError), so the
  // fetched file is held and the button becomes a one-tap "Save" — the
  // second tap shares instantly. Only a real failure (CORS not set up,
  // file type the sheet refuses) falls back to the normal download.
  const [heldItem, setHeldItem] = useState(null); // filename awaiting one more tap
  const heldRef = useRef(null); // { filename, file }

  // Anything bigger than this never goes through the phone's memory: a film
  // held in RAM while it downloads stalls for minutes with nothing on screen
  // and can crash the tab. Those go straight to the phone's own download.
  // item.big says so up front (the page checks the size), so those skip the try.
  const [savePct, setSavePct] = useState(null); // 0-100 while a file comes down
  const saveAbortRef = useRef(null);

  const saveItem = async (e, item) => {
    if (!touchShare || item.big) return; // the link itself downloads
    if (saving) {
      // A second tap on the busy button means "just download it": stop the
      // fetch and let the link do a normal download. Other buttons wait.
      if (saving === item.filename) saveAbortRef.current?.abort();
      else e.preventDefault();
      return;
    }
    e.preventDefault();

    const held = heldRef.current;
    if (held && held.filename === item.filename) {
      heldRef.current = null;
      setHeldItem(null);
      try {
        await navigator.share({ files: [held.file] });
      } catch {
        /* sheet closed — nothing to undo */
      }
      return;
    }
    heldRef.current = null;
    setHeldItem(null);

    setSaving(item.filename);
    setSavePct(0);
    const ac = new AbortController();
    saveAbortRef.current = ac;
    let file = null;
    try {
      const res = await fetch(item.downloadUrl, { signal: ac.signal, cache: "no-store" });
      if (!res.ok) throw new Error(`fetch ${res.status}`);
      const total = Number(res.headers.get("content-length")) || 0;
      if (item.kind === "video" && (!total || total > PHONE_SAVE_MAX)) {
        ac.abort();
        throw new Error("too big for the share sheet");
      }
      // Read it in pieces so the button can show how far along it is.
      let blob;
      if (res.body && total) {
        const reader = res.body.getReader();
        const parts = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parts.push(value);
          got += value.length;
          setSavePct(Math.min(99, Math.round((got / total) * 100)));
        }
        blob = new Blob(parts, { type: res.headers.get("content-type") || "" });
      } else {
        blob = await res.blob();
      }
      const fallbackType = item.kind === "video" ? "video/mp4" : "image/jpeg";
      file = new File([blob], item.saveName || item.filename, { type: blob.type || fallbackType });
      if (!navigator.canShare({ files: [file] })) throw new Error("no file share");
      await navigator.share({ files: [file] });
    } catch (err) {
      // The client tapped the busy button again: the link is already
      // downloading it the normal way.
      if (ac.signal.aborted && err?.name === "AbortError") return;
      // AbortError = the client closed the share sheet — not a failure.
      if (err?.name === "AbortError") return;
      if (err?.name === "NotAllowedError" && file) {
        heldRef.current = { filename: item.filename, file };
        setHeldItem(item.filename);
        return;
      }
      window.location.href = item.downloadUrl;
    } finally {
      saveAbortRef.current = null;
      setSaving(null);
      setSavePct(null);
    }
  };

  // Select mode: one tap selects (or clears) every photo in an album, so a
  // client scrolled down to album 3 doesn't have to tap 40 tiles.
  // 2026-12-04: films can be selected too (Brandon couldn't tick the videos).
  const albumPhotos = (group) => group.entries.map(([it]) => it);
  const albumAllSelected = (group) => {
    const ph = albumPhotos(group);
    return ph.length > 0 && ph.every((it) => selected.has(it.filename));
  };
  const toggleAlbum = (group) => {
    allPendingRef.current = null;
    setAllPending(false);
    const ph = albumPhotos(group);
    const all = albumAllSelected(group);
    setSelected((prev) => {
      const next = new Set(prev);
      ph.forEach((it) => (all ? next.delete(it.filename) : next.add(it.filename)));
      return next;
    });
  };

  const exitSelect = useCallback(() => {
    setSelectMode(false);
    setSelected(new Set());
    allPendingRef.current = null;
    setAllPending(false);
  }, []);

  const toggleSelect = (filename) => {
    allPendingRef.current = null;
    setAllPending(false);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(filename)) next.delete(filename);
      else next.add(filename);
      return next;
    });
  };

  // Fetch the selected photos' web-size versions a few at a time. Web size
  // (2200px) keeps a 20-photo save around 30 MB — the share sheet chokes on
  // gigabytes of originals, and full res stays a tap away per photo or via
  // the album zip.
  const fetchSelected = async (chosen, onProgress) => {
    const files = new Array(chosen.length);
    let done = 0;
    let idx = 0;
    let failed = false; // one photo failing stops the other workers too
    const worker = async () => {
      while (idx < chosen.length && !failed) {
        const i = idx++;
        // "no-store": a photo the page already SHOWED (opened full screen, or
        // the cover) sits in the browser's cache without the header that lets
        // a script read it, so a normal fetch of it fails and the whole save
        // fell back to one-by-one downloads. Always ask the server fresh.
        const res = await fetch(chosen[i].webUrl, { cache: "no-store" });
        if (!res.ok) throw new Error(`fetch ${res.status}`);
        const blob = await res.blob();
        if (failed) return;
        const base = (chosen[i].saveName || chosen[i].filename).replace(/\.[^.]+$/, "");
        files[i] = new File([blob], `${base}.jpg`, {
          type: blob.type || "image/jpeg",
        });
        done += 1;
        onProgress({ done, total: chosen.length, phase: "fetch" });
      }
    };
    try {
      await Promise.all(
        Array.from({ length: Math.min(4, chosen.length) }, worker)
      );
    } catch (err) {
      failed = true;
      throw err;
    }
    return files;
  };

  // Save what's ticked (photos and films) the same way "Download all" does.
  const bulkSave = async () => {
    const chosen = items.filter((it) => selected.has(it.filename));
    if (!chosen.length && !allPendingRef.current) return;
    const ok = await saveAll(chosen);
    if (ok) exitSelect();
  };

  // "Download all" (2026-12-04, Brandon: the Photos section had its own
  // Download all but Videos didn't; he wanted ONE button up top that takes
  // everything below it). It saves every photo AND film in what's on screen:
  // all of it on "All", or just the open folder tab. Desktop downloads the
  // originals one after another. Phones get the share sheet: web-size photos
  // plus any film small enough to hold in memory; a bigger film is left out
  // and the button says so (its own Save button downloads it).
  const [allBusy, setAllBusy] = useState(null); // { done, total, phase }
  const [allPending, setAllPending] = useState(false); // files await one more tap
  const [allNote, setAllNote] = useState("");
  const allPendingRef = useRef(null);

  const fetchFilm = async (item) => {
    const ac = new AbortController();
    const res = await fetch(item.downloadUrl, { signal: ac.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`fetch ${res.status}`);
    const total = Number(res.headers.get("content-length")) || 0;
    if (!total || total > PHONE_SAVE_MAX) {
      ac.abort();
      return null; // too big to hold: left for its own Save button
    }
    const blob = await res.blob();
    return new File([blob], item.saveName || item.filename, { type: blob.type || "video/mp4" });
  };

  const saveAll = async (list) => {
    if (allBusy) return false;
    setAllNote("");
    if (allPendingRef.current) {
      const files = allPendingRef.current;
      allPendingRef.current = null;
      setAllPending(false);
      try {
        await navigator.share({ files });
        return true;
      } catch {
        return false; // sheet closed — nothing to undo
      }
    }
    if (!list.length) return false;

    if (touchShare) {
      let files = null;
      try {
        const photos = list.filter((it) => it.kind !== "video");
        const films = list.filter((it) => it.kind === "video");
        setAllBusy({ done: 0, total: list.length, phase: "fetch" });
        const photoFiles = photos.length
          ? await fetchSelected(photos, (p) => setAllBusy({ done: p.done, total: list.length, phase: "fetch" }))
          : [];
        const filmFiles = [];
        let skipped = 0;
        for (const film of films) {
          const f = film.big ? null : await fetchFilm(film);
          if (f) filmFiles.push(f);
          else skipped += 1;
          setAllBusy({ done: photoFiles.length + filmFiles.length + skipped, total: list.length, phase: "fetch" });
        }
        files = [...photoFiles, ...filmFiles];
        setAllBusy(null);
        if (skipped) setAllNote(`${skipped} ${skipped === 1 ? "film is" : "films are"} too big to save together. Tap Save on ${skipped === 1 ? "it" : "each one"}.`);
        if (!files.length) return false;
        if (!navigator.canShare({ files })) throw new Error("no file share");
        await navigator.share({ files });
        return true;
      } catch (err) {
        setAllBusy(null);
        if (err?.name === "AbortError") return false;
        if (err?.name === "NotAllowedError" && files) {
          allPendingRef.current = files;
          setAllPending(true);
          return false;
        }
        // Anything else falls through to plain downloads below.
      }
    }

    setAllBusy({ done: 0, total: list.length, phase: "download" });
    for (let i = 0; i < list.length; i++) {
      const a = document.createElement("a");
      a.href = list[i].downloadUrl;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setAllBusy({ done: i + 1, total: list.length, phase: "download" });
      await new Promise((r) => setTimeout(r, 450));
    }
    setAllBusy(null);
    return true;
  };

  const allLabel = (n) => {
    if (allBusy)
      return allBusy.phase === "fetch"
        ? `Preparing ${allBusy.done}/${allBusy.total}…`
        : `Downloading ${allBusy.done}/${allBusy.total}…`;
    if (allPending) return `Tap to save ${n}`;
    return touchShare ? `Save all ${n}` : `Download all ${n}`;
  };
  // Held files belong to one tab's list: switching tabs drops them.
  useEffect(() => {
    allPendingRef.current = null;
    setAllPending(false);
    setAllNote("");
  }, [tab, items]);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const apply = () => setCols(mq.matches ? 2 : 3);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const close = useCallback(() => setLightbox(null), []);
  const viewer = useDialog(lightbox !== null);
  // ‹ › stay inside the folder tab you're on.
  const step = useCallback(
    (dir) =>
      setLightbox((i) => {
        if (i === null) return null;
        const v = visibleRef.current;
        const p = v ? v.indexOf(i) : -1;
        if (p === -1) return (i + dir + items.length) % items.length;
        return v[(p + dir + v.length) % v.length];
      }),
    [items.length]
  );

  useEffect(() => {
    if (lightbox === null) return;
    const onKey = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox, close, step]);

  useEffect(() => {
    if (!selectMode || lightbox !== null) return;
    const onKey = (e) => {
      if (e.key === "Escape") exitSelect();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectMode, lightbox, exitSelect]);

  // Warm the neighbours so arrow / swipe feels instant.
  useEffect(() => {
    if (lightbox === null) return;
    [1, -1].forEach((dir) => {
      const n = items[(lightbox + dir + items.length) % items.length];
      if (n && n.kind !== "video" && n.webUrl) {
        const img = new Image();
        img.src = n.webUrl;
      }
    });
  }, [lightbox, items]);

  const onTouchStart = (e) => {
    const t = e.touches[0];
    touchRef.current = { x: t.clientX, y: t.clientY };
  };
  const onTouchEnd = (e) => {
    const start = touchRef.current;
    touchRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      step(dx < 0 ? 1 : -1);
    }
  };

  const current = lightbox !== null ? items[lightbox] : null;

  // Sections ("parts of the day"): group by item.section in first-appearance
  // order. Untitled items form a heading-less group. The lightbox keeps
  // global indices, so prev/next flows straight through section borders.
  const groups = [];
  items.forEach((item, i) => {
    const key = item.section || "";
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, title: item.section || null, entries: [] };
      groups.push(g);
    }
    g.entries.push([item, i]);
  });

  // Album tiles: when the gallery has more than one album, a strip at the
  // top shows each one (its first photo as the cover, title, count) and
  // jumps to that part of the page. A heading-less group among named
  // albums gets a "More" tile so nothing is unreachable.
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "album";
  const albumId = (g) => `album-${g.key ? slug(g.key) : "more"}`;
  const namedCount = groups.filter((g) => g.title).length;
  const albums =
    namedCount >= 2 || (namedCount === 1 && groups.length > 1)
      ? groups.map((g) => {
          const photos = g.entries.filter(([it]) => it.kind !== "video").length;
          const films = g.entries.length - photos;
          const coverItem =
            g.entries.find(([it]) => it.kind !== "video" && it.thumbUrl)?.[0] ||
            g.entries.find(([it]) => it.thumbUrl)?.[0] ||
            null;
          const cover = coverItem
            ? coverItem.kind === "video" ? coverItem.thumbUrl || videoPoster : coverItem.thumbUrl
            : null;
          const meta = [
            photos ? `${photos} photo${photos === 1 ? "" : "s"}` : "",
            films ? `${films} film${films === 1 ? "" : "s"}` : "",
          ].filter(Boolean).join(" · ");
          return { id: albumId(g), title: g.title || "More", meta, cover };
        })
      : [];
  const showTabs = albums.length > 0;
  const shown = tab === null || !showTabs ? groups : groups.filter((g) => g.key === tab);
  visibleRef.current = tab === null || !showTabs ? null : shown.flatMap((g) => g.entries.map(([, i]) => i));

  // Deal a group's items into columns without disturbing their order.
  // Each item goes to the currently-shortest column, weighted by its
  // aspect ratio — round-robin ignored heights, so 500 photos in, one
  // column could finish a dozen photos shorter than its neighbors.
  // Ratios come from the dims sidecar; fallbacks for items without one.
  const ratioOf = (item) => {
    if (item.kind === "video") return 9 / 16;
    return item.w && item.h ? item.h / item.w : 0.75;
  };
  // One film or photo on its own fills a phone's width instead of sitting in
  // the left half beside an empty column (2026-12-22).
  const dealt = (entries) => {
    const n = cols === 2 && entries.length === 1 ? 1 : cols;
    const columns = Array.from({ length: n }, () => []);
    const heights = Array.from({ length: n }, () => 0);
    entries.forEach(([item, i]) => {
      const c = heights.indexOf(Math.min(...heights));
      columns[c].push([item, i]);
      heights[c] += ratioOf(item);
    });
    return columns;
  };

  const tile = (item, i) => {
    const tileSrc =
      item.kind === "video" ? item.thumbUrl || videoPoster : item.thumbUrl;
    const selectable = selectMode;
    const isSel = selectable && selected.has(item.filename);
    return (
      <div className="item pgal-item" key={item.filename}>
        <button
          className={`pgal-view${isSel ? " is-selected" : ""}${
            selectMode && !selectable ? " pgal-unselectable" : ""
          }`}
          onClick={() =>
            selectMode
              ? selectable && toggleSelect(item.filename)
              : item.review ? openReview(item) : setLightbox(i)
          }
          aria-label={
            selectMode
              ? selectable
                ? `Select ${item.kind === "video" ? "film" : "photo"} ${i + 1} of ${title}`
                : `Videos can't be multi-selected`
              : item.name ? `View “${item.name}”` : `View ${item.kind} ${i + 1} of ${title}`
          }
          aria-pressed={selectMode ? isSel : undefined}
        >
          {tileSrc ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={tileSrc}
              alt={item.name || `${title}, ${item.kind === "video" ? "film" : "photo"} ${i + 1}`}
              loading={i < 6 ? "eager" : "lazy"}
              width={item.kind !== "video" && item.w ? item.w : undefined}
              height={item.kind !== "video" && item.h ? item.h : undefined}
            />
          ) : (
            <span className="pgal-video-tile" aria-hidden="true" />
          )}
          {item.name && <span className="pgal-name" aria-hidden="true">{item.name}</span>}
          {item.kind === "video" && (
            <span className="pgal-play" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="22" height="22">
                <path d="M8 5.5v13l11-6.5z" fill="currentColor" />
              </svg>
            </span>
          )}
          {item.review && !selectMode && <span className="pgal-review">{reviewSaid[item.id] || reviewWords(item.review)}</span>}
          {selectable && (
            <span className={`pgal-check${isSel ? " on" : ""}`} aria-hidden="true">
              ✓
            </span>
          )}
        </button>
        {!selectMode && !lock && (
          <a
            className={`pgal-dl${saving === item.filename ? " is-busy" : ""}${heldItem === item.filename ? " is-ready" : ""}`}
            href={item.downloadUrl}
            onClick={(e) => saveItem(e, item)}
            aria-label={`Save ${item.kind} ${i + 1}`}
            aria-busy={saving === item.filename}
            title={heldItem === item.filename ? "Tap again to save" : `Save this ${item.kind}`}
          >
            {saving === item.filename ? `${savePct ?? 0}%` : heldItem === item.filename ? "Tap to save" : "↓"}
          </a>
        )}
      </div>
    );
  };

  // Everything the open tab shows, in page order: what "Download all" takes.
  const shownItems = shown.flatMap((g) => g.entries.map(([it]) => it));

  // A phone can't take big films all at once, so say how it works before they tap.
  const bigOnPhone = touchShare && !lock ? shownItems.filter((it) => it.big).length : 0;

  const bulkLabel = () => {
    if (allBusy)
      return allBusy.phase === "fetch"
        ? `Preparing ${allBusy.done}/${allBusy.total}…`
        : `Downloading ${allBusy.done}/${allBusy.total}…`;
    if (allPending) return `Tap to save ${selected.size}`;
    if (touchShare) return selected.size ? `Save ${selected.size}` : "Save";
    return selected.size ? `Download ${selected.size}` : "Download";
  };

  return (
    <div className={"pt-gal" + (selectMode ? " is-selecting" : "")}>
      {showTabs && (
        <nav className="pgal-tabs" aria-label={`${groupWord === "folder" ? "Folders" : "Albums"} in this ${groupWord === "folder" ? "album" : "gallery"}`}>
          <button type="button" className={"pgal-tab" + (tab === null ? " is-on" : "")} aria-pressed={tab === null} onClick={() => pickTab(null)}>
            All <em>{items.length}</em>
          </button>
          {groups.map((g) => (
            <button
              type="button"
              key={g.key || "·"}
              className={"pgal-tab" + (tab === g.key ? " is-on" : "")}
              aria-pressed={tab === g.key}
              onClick={() => pickTab(g.key)}
            >
              {g.title || "More"} <em>{g.entries.length}</em>
            </button>
          ))}
        </nav>
      )}
      {lock && (
        <p className="pgal-lock" role="note">
          <span className="pgal-lock-text"><LockIcon /> {!lock.sale
            ? "Look through everything now. Saving and downloading unlock when the bill is paid."
            : lock.amount
              ? `Watch everything now. Pay ${lock.amount} once and it's all yours to save, right away.`
              : "Look through everything now. To save it, text Brandon."}</span>
          <a className="pgal-tool-btn primary" href={lock.href}>{lock.label}</a>
        </p>
      )}
      {bigOnPhone > 0 && (
        <p className="pgal-phone" role="note">
          {bigOnPhone === 1 ? "There's a big file here. Use Wi-Fi and tap ↓ on it." : "These are big files. Use Wi-Fi and tap ↓ on each one."}{" "}
          {/iPhone|iPad|Macintosh/.test(navigator.userAgent)
            ? "It lands in the Files app, under Downloads. To put it in Photos, open it there, tap Share, then Save Video."
            : "It lands in your Downloads."}
          {bigOnPhone > 1 && " Want them all in one go? Open this link on a computer."}
        </p>
      )}
      {!lock && items.length > 1 && (
        <div className="pgal-toolbar">
          {!selectMode ? (
            <>
              {allNote && <span className="pgal-tool-count">{allNote}</span>}
              {shownItems.length > 1 && bigOnPhone < shownItems.length && (
                <button
                  type="button"
                  className="pgal-tool-btn"
                  onClick={() => saveAll(shownItems)}
                  aria-busy={!!allBusy}
                >
                  {allLabel(shownItems.length)}
                </button>
              )}
              <button
                className="pgal-tool-btn"
                onClick={() => { setAllNote(""); setSelectMode(true); }}
              >
                Select
              </button>
            </>
          ) : (
            <>
              <span className="pgal-tool-count">
                {selected.size} selected
              </span>
              <button
                className="pgal-tool-btn primary"
                disabled={(!selected.size && !allPending) || !!allBusy}
                aria-busy={!!allBusy}
                onClick={bulkSave}
              >
                {bulkLabel()}
              </button>
              <button className="pgal-tool-btn" onClick={exitSelect}>
                Done
              </button>
            </>
          )}
        </div>
      )}
      {shown.map((group) => (
        <section className="pgal-section" key={group.key || "·"} id={albums.length ? albumId(group) : undefined}>
          {group.title && (
            <h2 className="pgal-section-title">
              {group.title}
              <span className="pgal-section-side">
                <span className="pgal-section-count">
                  {group.entries.length}
                </span>
                {selectMode && albumPhotos(group).length > 0 && (
                  <button
                    type="button"
                    className="pgal-tool-btn pgal-section-save"
                    onClick={() => toggleAlbum(group)}
                    aria-pressed={albumAllSelected(group)}
                    aria-label={`${albumAllSelected(group) ? "Clear" : "Select all"} photos in ${group.title}`}
                  >
                    {albumAllSelected(group) ? "Clear" : `Select all ${albumPhotos(group).length}`}
                  </button>
                )}
              </span>
            </h2>
          )}
          {layout === "grid" || layout === "story" ? (
            <div className={`gallery pgal-grid pgal-layout-${layout}`}>
              {group.entries.map(([item, i]) => tile(item, i))}
            </div>
          ) : (
            <div className="gallery pgal-grid">
              {dealt(group.entries).map((col, c) => (
                <div className="pgal-col" key={c}>
                  {col.map(([item, i]) => tile(item, i))}
                </div>
              ))}
            </div>
          )}
        </section>
      ))}
      {current && (
        <div
          ref={viewer}
          className="lightbox"
          role="dialog"
          aria-modal="true"
          aria-label="Photo and film viewer"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <p className="sr-only" aria-live="polite">
            {current.name ? `${current.name}, ` : ""}{current.kind === "video" ? "film" : "photo"} {lightbox + 1} of {items.length}
          </p>
          <span className="pgal-lightbox-count" aria-hidden="true">
            {lightbox + 1} / {items.length}
          </span>
          <button className="close" onClick={close} aria-label="Close">
            ×
          </button>
          <button
            className="arrow prev"
            onClick={() => step(-1)}
            aria-label="Previous"
          >
            ‹
          </button>
          {current.kind === "video" ? (
            <video
              className="pgal-lightbox-video"
              aria-label={current.name || `${title}, film ${lightbox + 1}`}
              src={current.webUrl}
              poster={current.thumbUrl || videoPoster || undefined}
              controls
              controlsList={lock ? "nodownload" : undefined}
              onContextMenu={lock ? (e) => e.preventDefault() : undefined}
              autoPlay
              playsInline
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={current.webUrl} alt={current.name || `${title} — photo ${lightbox + 1}`} onContextMenu={lock ? (e) => e.preventDefault() : undefined} draggable={lock ? false : undefined} />
          )}
          {current.review && <button type="button" className="pgal-lightbox-review" onClick={() => openReview(current)}>Request a change or approve</button>}
          {current.name && <p className="pgal-lightbox-name">{current.name}</p>}
          {lock ? <a className="pgal-lightbox-dl" href={lock.href}>{lock.amount ? `Saving unlocks when paid · ${lock.label}` : "To save this, text Brandon"}</a> : <a
            className={`pgal-lightbox-dl${heldItem === current.filename ? " is-ready" : ""}`}
            href={current.downloadUrl}
            onClick={(e) => saveItem(e, current)}
            aria-busy={saving === current.filename}
            title={`Save this ${current.kind}`}
          >
            {saving === current.filename
              ? `Getting it ready… ${savePct ?? 0}%`
              : heldItem === current.filename
                ? "Tap to save ↓"
                : touchShare
                  ? `Save ${current.kind} ↓`
                  : "Download ↓"}
          </a>}
          {musicLink && !lock && current.kind === "video" && (
            <a className="pgal-lightbox-music" href={musicLink} target="_blank" rel="noopener noreferrer">Posting this video? Clear the music →</a>
          )}
          <button
            className="arrow next"
            onClick={() => step(1)}
            aria-label="Next"
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}
