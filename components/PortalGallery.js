"use client";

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

// layout (2026-11-29, Look tab): "masonry" (natural shapes, the default),
// "grid" (neat squares, read left to right) or "story" (one big photo at a
// time, down the page).
export default function PortalGallery({ items, title, videoPoster = null, groupWord = "album", startFolder = null, onTab = null, layout = "masonry" }) {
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
  const visibleRef = useRef(null); // indices the viewer's ‹ › walk through
  const [cols, setCols] = useState(3);
  const [saving, setSaving] = useState(null);
  const [touchShare, setTouchShare] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set());
  const [bulk, setBulk] = useState(null); // { done, total } while fetching/downloading
  const [pendingCount, setPendingCount] = useState(0);
  const touchRef = useRef(null);
  // Files fetched for a bulk save whose share sheet needs one more tap
  // (Safari's user-activation window expired during the fetches).
  const pendingRef = useRef(null);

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
  const SHARE_MAX_BYTES = 60 * 1024 * 1024;
  const [savePct, setSavePct] = useState(null); // 0-100 while a file comes down
  const saveAbortRef = useRef(null);

  const saveItem = async (e, item) => {
    if (!touchShare) return; // desktop: the link itself downloads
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
      if (item.kind === "video" && (!total || total > SHARE_MAX_BYTES)) {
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
  const albumPhotos = (group) =>
    group.entries.map(([it]) => it).filter((it) => it.kind !== "video");
  const albumAllSelected = (group) => {
    const ph = albumPhotos(group);
    return ph.length > 0 && ph.every((it) => selected.has(it.filename));
  };
  const toggleAlbum = (group) => {
    setPendingCount(0);
    pendingRef.current = null;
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
    setPendingCount(0);
    pendingRef.current = null;
  }, []);

  const toggleSelect = (filename) => {
    setPendingCount(0);
    pendingRef.current = null;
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
  const fetchSelected = async (chosen, onProgress = setBulk) => {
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

  const bulkSave = async () => {
    if (bulk) return;

    // Second tap after the share sheet needed a fresh gesture: the files
    // are already in memory, share immediately.
    if (pendingRef.current) {
      const files = pendingRef.current;
      pendingRef.current = null;
      setPendingCount(0);
      try {
        await navigator.share({ files });
        exitSelect();
      } catch {
        /* client closed the sheet — keep the selection */
      }
      return;
    }

    const chosen = items.filter(
      (it) => it.kind !== "video" && selected.has(it.filename)
    );
    if (!chosen.length) return;

    if (touchShare) {
      let files = null;
      try {
        setBulk({ done: 0, total: chosen.length, phase: "fetch" });
        files = await fetchSelected(chosen);
        setBulk(null);
        if (!navigator.canShare({ files })) throw new Error("no file share");
        await navigator.share({ files });
        exitSelect();
        return;
      } catch (err) {
        setBulk(null);
        if (err?.name === "AbortError") return; // sheet dismissed
        if (err?.name === "NotAllowedError" && files) {
          // Fetches outlived the tap's activation window — hold the files
          // and turn the button into a one-tap share.
          pendingRef.current = files;
          setPendingCount(files.length);
          return;
        }
        // Anything else (share of many files refused, fetch failed) falls
        // through to plain downloads below.
      }
    }

    // Sequential downloads of the originals — the browser may ask once to
    // allow multiple downloads.
    setBulk({ done: 0, total: chosen.length, phase: "download" });
    for (let i = 0; i < chosen.length; i++) {
      const a = document.createElement("a");
      a.href = chosen[i].downloadUrl;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setBulk({ done: i + 1, total: chosen.length, phase: "download" });
      await new Promise((r) => setTimeout(r, 450));
    }
    setBulk(null);
    exitSelect();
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
    if (!total || total > SHARE_MAX_BYTES) {
      ac.abort();
      return null; // too big to hold: left for its own Save button
    }
    const blob = await res.blob();
    return new File([blob], item.saveName || item.filename, { type: blob.type || "video/mp4" });
  };

  const saveAll = async (list) => {
    if (allBusy || bulk) return;
    setAllNote("");
    if (allPendingRef.current) {
      const files = allPendingRef.current;
      allPendingRef.current = null;
      setAllPending(false);
      try {
        await navigator.share({ files });
      } catch {
        /* sheet closed — nothing to undo */
      }
      return;
    }
    if (!list.length) return;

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
          const f = await fetchFilm(film);
          if (f) filmFiles.push(f);
          else skipped += 1;
          setAllBusy({ done: photoFiles.length + filmFiles.length + skipped, total: list.length, phase: "fetch" });
        }
        files = [...photoFiles, ...filmFiles];
        setAllBusy(null);
        if (skipped) setAllNote(`${skipped} ${skipped === 1 ? "film is" : "films are"} too big to save together. Tap Save on ${skipped === 1 ? "it" : "each one"}.`);
        if (!files.length) return;
        if (!navigator.canShare({ files })) throw new Error("no file share");
        await navigator.share({ files });
        return;
      } catch (err) {
        setAllBusy(null);
        if (err?.name === "AbortError") return;
        if (err?.name === "NotAllowedError" && files) {
          allPendingRef.current = files;
          setAllPending(true);
          return;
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
  const dealt = (entries) => {
    const columns = Array.from({ length: cols }, () => []);
    const heights = Array.from({ length: cols }, () => 0);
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
    const selectable = selectMode && item.kind !== "video";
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
              : setLightbox(i)
          }
          aria-label={
            selectMode
              ? selectable
                ? `Select photo ${i + 1} of ${title}`
                : `Videos can't be multi-selected`
              : item.name ? `View “${item.name}”` : `View ${item.kind} ${i + 1} of ${title}`
          }
          aria-pressed={selectMode ? isSel : undefined}
        >
          {tileSrc ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={tileSrc}
              alt={`${title} — ${item.kind} ${i + 1}`}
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
          {selectable && (
            <span className={`pgal-check${isSel ? " on" : ""}`} aria-hidden="true">
              ✓
            </span>
          )}
        </button>
        {!selectMode && (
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

  const photoCount = items.filter((it) => it.kind !== "video").length;
  // Everything the open tab shows, in page order: what "Download all" takes.
  const shownItems = shown.flatMap((g) => g.entries.map(([it]) => it));

  const bulkLabel = () => {
    if (bulk)
      return bulk.phase === "fetch"
        ? `Preparing ${bulk.done}/${bulk.total}…`
        : `Downloading ${bulk.done}/${bulk.total}…`;
    if (pendingCount) return `Tap to save ${pendingCount} photos`;
    if (touchShare) return `Save ${selected.size || ""} to Photos`;
    return `Download ${selected.size || ""}`;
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
      {(shownItems.length > 1 || photoCount > 1) && (
        <div className="pgal-toolbar">
          {!selectMode ? (
            <>
              {allNote && <span className="pgal-tool-count">{allNote}</span>}
              {shownItems.length > 1 && (
                <button
                  type="button"
                  className="pgal-tool-btn"
                  onClick={() => saveAll(shownItems)}
                  disabled={!!bulk}
                  aria-busy={!!allBusy}
                >
                  {allLabel(shownItems.length)}
                </button>
              )}
              {photoCount > 1 && (
                <button
                  className="pgal-tool-btn"
                  onClick={() => setSelectMode(true)}
                >
                  Select photos
                </button>
              )}
            </>
          ) : (
            <>
              <span className="pgal-tool-count">
                {selected.size} selected
              </span>
              <button
                className="pgal-tool-btn primary"
                disabled={(!selected.size && !pendingCount) || !!bulk}
                aria-busy={!!bulk}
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
          className="lightbox"
          role="dialog"
          aria-label="Media viewer"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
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
              src={current.webUrl}
              poster={current.thumbUrl || videoPoster || undefined}
              controls
              autoPlay
              playsInline
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={current.webUrl} alt={current.name || `${title} — photo ${lightbox + 1}`} />
          )}
          {current.name && <p className="pgal-lightbox-name">{current.name}</p>}
          <a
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
          </a>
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
