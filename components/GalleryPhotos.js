"use client";

// Studio → Galleries → a gallery → Photos: every file, shown the way the
// client sees it. A gallery is the client's ("Kaci's gallery"); inside it,
// one DAY album per shoot day ("Oct 22 · Pop-up"); inside a day, FOLDERS
// ("Photos", "Funny reels", "Business"). Files with no day sit at the top.
//
// Tap photos to select them; the bar at the bottom moves them to any day +
// folder (or a new one), or removes them. Days and folders each have their
// own rename, ↑/↓ and "+ Add photos" (opens the uploader pointed there).
//
// Storage: media.section = "Day" or "Day › Folder" (lib/albums.js); the
// server's album-assign / album-rename / day-rename / album-order /
// remove-media actions do the work.

import { useEffect, useRef, useState } from "react";
import TypedConfirm from "./TypedConfirm";
import { splitAlbum, joinAlbum, cleanPart, albumLink, albumParam, albumNameIdeas, folderNameIdeas, ALBUM_ICON, FOLDER_ICON } from "../lib/albums";

// Tap a name idea to fill the box (the box can still be edited).
function NameIdeas({ ideas, onPick, disabled }) {
  if (!ideas.length) return null;
  return (
    <div className="gph-ideas" aria-label="Name ideas">
      {ideas.map((x) => (
        <button key={x} type="button" className="achip gph-idea" disabled={disabled} onClick={() => onPick(x)}>{x}</button>
      ))}
    </div>
  );
}

async function api(payload) {
  const res = await fetch("/api/admin/gallery", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

const TOP = ""; // no day — shows at the top of the gallery, no heading
// "2026-12-03" → "Wed, Dec 3"
const fmtDay = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const keyOf = (day, folder) => joinAlbum(day, folder) || TOP;

export default function GalleryPhotos({ gallery, onChanged, onAddTo, onEmail }) {
  const [items, setItems] = useState(null);
  const [dayCovers, setDayCovers] = useState({}); // { "Day name": filename } picked covers
  const [picked, setPicked] = useState(() => new Set());
  const [renaming, setRenaming] = useState(null); // { kind: "day"|"folder"|"top", day, folder }
  const [renameTo, setRenameTo] = useState("");
  // "Where do they go?" (2026-11-24, Brandon: "so simple a caveman could do it"):
  // big buttons, no dropdowns. Tap an album → tap a folder (or "Straight in").
  const [whereDay, setWhereDay] = useState(null); // album picked in step 1, or null
  const [naming, setNaming] = useState(""); // "" | "album" | "folder": the name box is open
  const [newName, setNewName] = useState("");
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [broken, setBroken] = useState(() => new Set());
  const [quick, setQuick] = useState(null); // filename awaiting its one-tap Delete / Keep answer
  // Which album/folder has its extra tools open ("⋯": link, rename, move up/down).
  // Only Select and + Add photos show by default (2026-11-24, simpler page).
  const [tools, setTools] = useState("");
  // Empty folders made with "+ New folder" (saved in galleries.design.folders).
  const [savedFolders, setSavedFolders] = useState({});
  const [addingFolder, setAddingFolder] = useState(null); // album name whose "+ New folder" box is open
  const [folderName, setFolderName] = useState("");
  // "+ Create a new album" box at the very top (2026-12-03).
  const [creating, setCreating] = useState(false);
  // Each album's shoot date; albums run newest first (lib/album-order.js).
  const [albumDates, setAlbumDates] = useState({});
  const [dating, setDating] = useState(null); // album whose date box is open
  const [newAlbum, setNewAlbum] = useState("");
  const [names, setNames] = useState({}); // { filename: "Name people see" }
  // The viewer (2026-12-18, Brandon: "a lot of my vids look the same", so
  // naming them needs the film itself, right here). Opens on a tile's ▶/⤢ or
  // its name; plays the film or shows the big photo with the name box under
  // it, and ← / → walk the album so a whole batch gets named in one go.
  const [viewer, setViewer] = useState(null); // { list: [filename…], i, coverDay? } or null
  const [galleryCover, setGalleryCover] = useState(null); // the gallery's main cover (Look → Cover)
  const [vName, setVName] = useState("");
  const [vSaving, setVSaving] = useState(false);
  const toolsBtn = (k, what) => (
    <button type="button" className={"achip gph-more" + (tools === k ? " is-on" : "")} aria-expanded={tools === k} aria-label={`More for ${what}`} title="More: move up or down, or delete when empty" onClick={() => setTools((t) => (t === k ? "" : k))}>
      {tools === k ? "Done" : "⋯"}
    </button>
  );

  // "Copy link": the share link that opens straight on this day or folder.
  const [copied, setCopied] = useState(""); // which album's link was just copied
  const linkFor = (day, folder) => albumLink(gallery.share_token, day, folder);
  async function copyLink(key, day, folder) {
    const url = linkFor(day, folder);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(key);
      setMsg(`Link copied. Paste it in a text or email: ${url}`);
      setTimeout(() => setCopied((c) => (c === key ? "" : c)), 2500);
    } catch {
      setMsg(`Copy this link: ${url}`);
    }
  }

  async function load() {
    try {
      const j = await api({ action: "list-media", galleryId: gallery.id });
      setItems(j.items || []);
      setDayCovers(j.dayCovers || {});
      setGalleryCover(j.cover || null);
      setSavedFolders(j.folders || {});
      setNames(j.names || {});
      setAlbumDates(j.albumDates || {});
    } catch (e) {
      setMsg(e.message);
      setItems([]);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gallery.id]);

  async function run(payload, done) {
    setBusy(true);
    setMsg("");
    try {
      const j = await api({ ...payload, galleryId: gallery.id });
      await load();
      setMsg(done(j));
      onChanged?.();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const shown = (f) => names[f] || String(f).replace(/\.[^.]+$/, "");
  // coverDay: opened from an album's "★ Cover" button, to pick its cover.
  function openViewer(files, i, coverDay = null) {
    const list = files.map((x) => x.filename);
    setViewer({ list, i: Math.max(0, i), coverDay });
    setVName(names[list[i]] || "");
    setQuick(null);
    setMsg("");
  }
  function goViewer(i, nameMap = names) {
    if (!viewer || i < 0 || i >= viewer.list.length) return;
    setViewer({ ...viewer, i });
    setVName(nameMap[viewer.list[i]] || "");
  }
  // Save the name in the box (only when it changed), then step: +1 next, 0 stay, null close.
  async function saveViewer(step) {
    if (!viewer) return;
    const f = viewer.list[viewer.i];
    const to = vName.trim();
    let nameMap = names;
    if (to !== (names[f] || "")) {
      setVSaving(true);
      try {
        const j = await api({ action: "media-name", galleryId: gallery.id, filename: f, name: to });
        nameMap = { ...names };
        if (j.name) nameMap[f] = j.name;
        else delete nameMap[f];
        setNames(nameMap);
        setMsg(j.name ? `Named “${j.name}” ✓` : "Name taken off ✓");
        onChanged?.();
      } catch (e) {
        setMsg(e.message);
        setVSaving(false);
        return; // keep the box open so nothing typed is lost
      }
      setVSaving(false);
    }
    if (step === null) setViewer(null);
    else if (step) goViewer(viewer.i + step, nameMap);
    else setVName(nameMap[f] || "");
  }

  if (items === null) return <p className="cover-picker-hint">Loading photos…</p>;

  // Days in the order the client sees them (first appearance), each with its folders.
  const days = [];
  for (const it of items) {
    const { day, folder } = splitAlbum(it.album);
    const d = day || TOP;
    let D = days.find((x) => x.day === d);
    if (!D) days.push((D = { day: d, folders: [], count: 0 }));
    const f = folder || TOP;
    let F = D.folders.find((x) => x.folder === f);
    if (!F) D.folders.push((F = { folder: f, files: [] }));
    F.files.push(it);
    D.count += 1;
  }
  // Folders made with "+ New folder" that have no photos yet: shown (empty)
  // after the album's other folders, so they can be filled.
  for (const D of days) {
    if (D.day === TOP) continue;
    for (const f of savedFolders[D.day] || []) {
      if (!D.folders.some((F) => F.folder === f)) D.folders.push({ folder: f, files: [], empty: true });
    }
  }
  // Albums made with "+ Create a new album" that have no photos yet: shown
  // first, newest on top, so the one just made is right under the button.
  const emptyAlbums = Object.keys(savedFolders)
    .filter((day) => day && !days.some((D) => D.day === day))
    .reverse()
    .sort((a, b) => (albumDates[b] || "").localeCompare(albumDates[a] || ""))
    .map((day) => ({ day, count: 0, empty: true, folders: (savedFolders[day] || []).map((f) => ({ folder: f, files: [], empty: true })) }));
  days.unshift(...emptyAlbums);
  const namedDays = days.filter((d) => d.day !== TOP);
  const folderCount = namedDays.reduce((n, d) => n + d.folders.filter((f) => f.folder !== TOP).length, 0);
  const n = picked.size;
  const pickedFiles = items.filter((it) => picked.has(it.filename));
  const from = new Set(pickedFiles.map((it) => it.album || TOP));
  const onlyIn = from.size === 1 ? [...from][0] : null;
  // Each day's cover: the pick if it's still there, else the first photo (lib/albums.js dayCoverItem).
  const coverOf = (D) => {
    const files = D.folders.flatMap((f) => f.files);
    return (dayCovers[D.day] && files.find((f) => f.filename === dayCovers[D.day])) || files.find((f) => f.kind !== "video") || files[0] || null;
  };
  const coverSet = new Set(namedDays.map((D) => coverOf(D)?.filename).filter(Boolean));
  const one = n === 1 ? pickedFiles[0] : null;
  const oneDay = one ? splitAlbum(one.album).day : null;
  const oneIsCover = Boolean(one && coverSet.has(one.filename));
  const onePicked = Boolean(one && oneDay && dayCovers[oneDay] === one.filename);
  async function setCover(day, filename) {
    setBusy(true); setMsg("");
    try {
      const j = await api({ action: "set-day-cover", galleryId: gallery.id, day, filename });
      setDayCovers(j.dayCovers || {});
      setPicked(new Set());
      setMsg(filename ? `★ That's now the cover of “${day}”. Clients see it on the album's tile.` : `“${day}” uses its first photo as the cover again.`);
      onChanged?.();
      return true;
    } catch (e) { setMsg(e.message); return false; } finally { setBusy(false); }
  }
  // The gallery's main cover (the same one Look → Cover sets).
  async function setMainCover(coverName) {
    setBusy(true); setMsg("");
    try {
      const j = await api({ action: "set-cover", galleryId: gallery.id, coverFilename: coverName });
      setGalleryCover(j.cover || null);
      setMsg("★ That's now the gallery's main cover.");
      onChanged?.();
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  // "★ Cover" on an album: opens the viewer on that album's files, starting
  // at today's cover, so the new one is a swipe and a tap away (2026-12-18).
  function pickCover(D) {
    const files = D.folders.flatMap((F) => F.files);
    const cur = coverOf(D);
    openViewer(files, cur ? files.findIndex((f) => f.filename === cur.filename) : 0, D.day);
  }

  // ── selection ──
  function toggle(filename) {
    setPicked((p) => {
      const next = new Set(p);
      if (next.has(filename)) next.delete(filename);
      else next.add(filename);
      return next;
    });
    setRemoving(false);
    setMsg("");
  }
  function clear() {
    setPicked(new Set());
    setWhereDay(null);
    setNaming("");
    setNewName("");
    setRemoving(false);
  }

  // ── order: days first to last, folders inside each ──
  function flatOrder(list) {
    return list.flatMap((D) => D.folders.map((F) => keyOf(D.day, F.folder)));
  }
  // Albums sort themselves newest first; changing the date moves the album.
  function saveDate(day, date) {
    setDating(null);
    if (!date || date === albumDates[day]) return;
    run({ action: "album-date", day, date }, () => `“${day}” is dated ${fmtDay(date)} ✓ Albums run newest first.`);
  }
  function moveFolder(di, fi, dir) {
    const fj = fi + dir;
    const D = days[di];
    if (fj < 0 || fj >= D.folders.length) return;
    const folders = [...D.folders];
    [folders[fi], folders[fj]] = [folders[fj], folders[fi]];
    const list = days.map((x, k) => (k === di ? { ...x, folders } : x));
    run({ action: "album-order", order: flatOrder(list) }, () => "Folders reordered ✓");
  }

  // ── rename ──
  function startRename(r, current) {
    setRenaming(r);
    setRenameTo(current);
  }
  function saveRename() {
    const to = cleanPart(renameTo);
    const r = renaming;
    if (!to || !r) return;
    setRenaming(null);
    if (r.kind === "top") {
      run({ action: "album-rename", from: TOP, to }, (j) => `${plural(j.renamed, "photo")} now in the album “${to}” ✓`);
    } else if (r.kind === "day") {
      run({ action: "day-rename", from: r.day, to }, () => `Album renamed to “${to}” ✓`);
    } else if (r.folder === TOP) {
      run({ action: "album-rename", from: r.day, to: joinAlbum(r.day, to) }, (j) => `${plural(j.renamed, "photo")} now in “${to}” ✓`);
    } else {
      const saved = (savedFolders[r.day] || []).includes(r.folder);
      const hasFiles = items.some((it) => it.album === keyOf(r.day, r.folder));
      if (saved) api({ action: "folder-rename-saved", galleryId: gallery.id, day: r.day, folder: r.folder, to }).then((j) => setSavedFolders(j.folders || {})).catch((e) => setMsg(e.message));
      if (hasFiles) run({ action: "album-rename", from: keyOf(r.day, r.folder), to: joinAlbum(r.day, to) }, () => `Folder renamed to “${to}” ✓`);
      else setMsg(`Folder renamed to “${to}” ✓`);
    }
  }
  const isRenaming = (r) =>
    renaming && renaming.kind === r.kind && renaming.day === r.day && renaming.folder === r.folder;

  // ── move: tap where they go ──
  const whereFolders = whereDay ? days.find((d) => d.day === whereDay)?.folders.filter((f) => f.folder !== TOP) || [] : [];
  function moveTo(day, folder) {
    const d = cleanPart(day);
    const f = cleanPart(folder);
    const target = d ? keyOf(d, f) : TOP;
    if (n === 0 || busy) return;
    if (target === onlyIn) { setMsg("They're already there."); return; }
    const label = d ? (f ? `${d} › ${f}` : d) : "";
    const files = [...picked];
    clear();
    run({ action: "album-assign", filenames: files, album: target || null }, (j) => (label ? `${plural(j.moved, "photo")} put in “${label}” ✓` : `${plural(j.moved, "photo")} taken out of the album ✓`));
  }
  async function makeAlbum() {
    const name = cleanPart(newAlbum);
    if (!name || busy) return;
    if (namedDays.some((D) => D.day.toLowerCase() === name.toLowerCase())) { setMsg(`There's already an album called “${name}”.`); return; }
    setBusy(true); setMsg("");
    try {
      const j = await api({ action: "album-add", galleryId: gallery.id, day: name });
      setSavedFolders(j.folders || {});
      if (j.albumDates) setAlbumDates((d) => ({ ...d, ...j.albumDates }));
      setCreating(false);
      setNewAlbum("");
      setMsg(`${ALBUM_ICON} “${name}” is made. Now tap + New folder on it to make folders inside, or + Add photos.`);
      setTimeout(() => document.getElementById(`gph-album-${gallery.id}-${name}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function dropAlbum(day) {
    setBusy(true); setMsg("");
    try {
      const j = await api({ action: "album-remove", galleryId: gallery.id, day });
      setSavedFolders(j.folders || {});
      setTools("");
      setMsg(`Empty album “${day}” deleted.`);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function makeFolder(day) {
    const name = cleanPart(folderName);
    if (!name || busy) return;
    setBusy(true); setMsg("");
    try {
      const j = await api({ action: "folder-add", galleryId: gallery.id, day, folder: name });
      setSavedFolders(j.folders || {});
      setAddingFolder(null);
      setFolderName("");
      setMsg(`Folder “${name}” is ready. Tap + Add photos on it, or tap photos and tap 🗂 ${name}.`);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  async function dropFolder(day, folder) {
    setBusy(true); setMsg("");
    try {
      const j = await api({ action: "folder-remove", galleryId: gallery.id, day, folder });
      setSavedFolders(j.folders || {});
      setTools("");
      setMsg(`Empty folder “${folder}” deleted.`);
    } catch (e) { setMsg(e.message); } finally { setBusy(false); }
  }
  function saveName() {
    const name = cleanPart(newName);
    if (!name) return;
    if (naming === "album") moveTo(name, TOP);
    else moveTo(whereDay, name);
  }

  // Removes the given files (a tile's 🗑), or the selected ones (the bar's typed confirm).
  async function remove(list) {
    const files = Array.isArray(list) ? list : [...picked];
    if (files.length === 0) return;
    setBusy(true);
    setMsg("");
    try {
      const j = await api({ action: "remove-media", galleryId: gallery.id, filenames: files, confirm: "remove" });
      if (Array.isArray(list)) {
        setPicked((p) => {
          const next = new Set(p);
          for (const f of files) next.delete(f);
          return next;
        });
      } else {
        clear();
      }
      setQuick(null);
      await load();
      setMsg(
        `Removed ${plural(j.removed, "photo")} ✓ — ${j.remaining} left in the gallery.` +
          (j.zipCleared
            ? " The “download everything” zip still had them in it, so it was removed too; rebuild it with: node scripts/backfill-zips.mjs --gallery " + gallery.id
            : "")
      );
      onChanged?.();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBusy(false);
    }
  }

  const renameForm = (placeholder) => (
    <form className="galb-rename" onSubmit={(e) => { e.preventDefault(); saveRename(); }}>
      <input
        autoFocus
        value={renameTo}
        onFocus={(e) => e.target.select()}
        maxLength={60}
        placeholder={placeholder}
        enterKeyHint="done"
        autoCapitalize="words"
        onChange={(e) => setRenameTo(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Escape") setRenaming(null); }}
      />
      <button type="submit" className="achip" disabled={busy || !cleanPart(renameTo)}>Save</button>
      <button type="button" className="achip" onClick={() => setRenaming(null)}>Cancel</button>
    </form>
  );

  const grid = (files) => (
    <ul className="gfiles-grid gph-grid">
      {files.map((it, idx) => {
        const on = picked.has(it.filename);
        const showImg = it.thumbUrl && !broken.has(it.filename);
        return (
          <li key={it.filename}>
            <div className="gfiles-tilewrap">
            <button
              type="button"
              className={"gfiles-tile" + (on ? " is-on" : "")}
              aria-pressed={on}
              disabled={busy}
              onClick={() => toggle(it.filename)}
              title={shown(it.filename)}
            >
              <span className="gfiles-thumb">
                {showImg ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={it.thumbUrl} alt="" loading="lazy" onError={() => setBroken((b) => new Set(b).add(it.filename))} />
                ) : (
                  <span className="gfiles-blank" aria-hidden="true">{it.kind === "video" ? "▶" : "—"}</span>
                )}
                {on && <span className="gfiles-tick" aria-hidden="true">✓</span>}
                {coverSet.has(it.filename) && <span className="gfiles-cover">★ Cover</span>}
              </span>
            </button>
            <button
              type="button"
              className={"gfiles-view" + (it.kind === "video" ? " is-film" : "")}
              aria-label={`${it.kind === "video" ? "Play" : "View"} ${shown(it.filename)}`}
              title={it.kind === "video" ? "Play this film here" : "See this photo big"}
              onClick={() => openViewer(files, idx)}
            >
              {it.kind === "video" ? "▶ Play" : "⤢"}
            </button>
            </div>
            <button
              type="button"
              className={"gfiles-name" + (names[it.filename] ? " is-named" : "")}
              disabled={busy}
              onClick={() => openViewer(files, idx)}
              title={names[it.filename] ? `Rename (file: ${it.filename})` : `Give it a name clients will see (file: ${it.filename})`}
            >
              {/* 2026-12-03: an unnamed file says "Add a name", never its
                  camera/export file name (DJI_0412…); clients see a name
                  only when Brandon gave it one. */}
              <span aria-hidden="true">✎</span> {names[it.filename] || "Add a name"}
            </button>
            {quick === it.filename ? (
              <span className="gfiles-quick" role="group" aria-label={`Delete ${it.filename}?`}>
                <button type="button" className="achip achip-danger" disabled={busy} onClick={() => remove([it.filename])}>
                  {busy ? "…" : "Delete"}
                </button>
                <button type="button" className="achip" disabled={busy} onClick={() => setQuick(null)}>
                  Keep
                </button>
              </span>
            ) : (
              <button
                type="button"
                className="gfiles-trash"
                aria-label={`Delete ${it.filename}`}
                title="Delete this photo"
                disabled={busy}
                onClick={() => {
                  setQuick(it.filename);
                  setMsg("");
                }}
              >
                🗑
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );


  return (
    <div className="gph">
      <div className="gph-create">
        {creating ? (
          <form className="gph-newfolder gph-create-form" onSubmit={(e) => { e.preventDefault(); makeAlbum(); }}>
            <p className="gph-q">Name the new {ALBUM_ICON} album</p>
            <input
              autoFocus
              value={newAlbum}
              maxLength={60}
              placeholder="e.g. Shoot day · Dec 3"
              onChange={(e) => setNewAlbum(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Escape") { setCreating(false); setNewAlbum(""); } }}
              aria-label="New album name"
              disabled={busy}
            />
            <NameIdeas ideas={albumNameIdeas(new Date().toLocaleDateString("en-CA"), namedDays.map((D) => D.day))} onPick={setNewAlbum} disabled={busy} />
            <button type="submit" className="achip gph-choice is-go" disabled={busy || !cleanPart(newAlbum)}>Make album</button>
            <button type="button" className="achip" onClick={() => { setCreating(false); setNewAlbum(""); }}>Cancel</button>
          </form>
        ) : (
          <>
            <button type="button" className="gph-create-btn" disabled={busy} onClick={() => { setCreating(true); setNewAlbum(""); setMsg(""); }}>
              + Create a new album
            </button>
          </>
        )}
      </div>


      {items.length === 0 && days.length === 0 && (
        <p className="cover-picker-hint">No photos in this gallery yet.</p>
      )}

      <div className="gph-scroll">
        {days.map((D, di) => {
          const isTop = D.day === TOP;
          const dayR = isTop ? { kind: "top", day: TOP, folder: TOP } : { kind: "day", day: D.day, folder: TOP };
          return (
            <section key={D.day || "·"} id={isTop ? undefined : `gph-album-${gallery.id}-${D.day}`} className={"gph-album gph-day" + (isTop ? " is-top" : "") + (D.empty ? " is-empty" : "")}>
              <header className="gph-head gph-dayhead">
                {isRenaming(dayR) ? (
                  renameForm(isTop ? "Album name, e.g. Ribbon Cutting" : "New album name")
                ) : (
                  <>
                    <h4 className="gph-title">
                      {!isTop && <span className="gph-kind gph-kind-icon" role="img" aria-label="Album">{ALBUM_ICON}</span>}
                      <button type="button" className="gph-title-btn" title={isTop ? "Put these in an album" : "Click to rename this album"} disabled={busy} onClick={() => startRename(dayR, isTop ? "" : D.day)}>
                        {isTop ? "Not in an album" : D.day}
                        <span className="gph-pen" aria-hidden="true">✎</span>
                      </button>{" "}
                      <em>{D.empty ? "empty" : plural(D.count, "file")}</em>
                      {!isTop && (dating === D.day ? (
                        <input
                          type="date"
                          autoFocus
                          className="gph-date-input"
                          defaultValue={albumDates[D.day] || ""}
                          aria-label={`Shoot date of ${D.day}`}
                          disabled={busy}
                          onChange={(e) => saveDate(D.day, e.target.value)}
                          onBlur={() => setDating(null)}
                          onKeyDown={(e) => { if (e.key === "Escape") setDating(null); }}
                        />
                      ) : (
                        <button type="button" className="gph-date" disabled={busy} title="The shoot date. Albums run newest first. Tap to change." onClick={() => setDating(D.day)}>
                          📅 {albumDates[D.day] ? fmtDay(albumDates[D.day]) : "Add date"}
                        </button>
                      ))}
                      {/* 2026-12-04: the album's link sits right by its name. */}
                      {!isTop && !D.empty && gallery.share_token && (
                        <button type="button" className={"gph-link" + (copied === `d:${D.day}` ? " is-on" : "")} onClick={() => copyLink(`d:${D.day}`, D.day, null)} title="Copies a link that opens right on this album">
                          {copied === `d:${D.day}` ? "Copied ✓" : "🔗 Copy link"}
                        </button>
                      )}
                      {/* 2026-12-09: email this album, right beside its link. */}
                      {!isTop && !D.empty && onEmail && (
                        <button type="button" className="gph-link" onClick={() => onEmail({ day: D.day, folder: null })} title="Opens the Send page, set to email a button that opens right on this album">
                          ✉ Email it
                        </button>
                      )}
                      {isTop && <small>clients see these as “More”</small>}
                    </h4>
                    <span className="gph-actions">
                      {/* 2026-12-04: open this album the way the client sees it (new tab). */}
                      {!isTop && !D.empty && (
                        <a className="achip gph-see" href={`/portal/gallery/${gallery.id}?album=${albumParam(D.day)}`} target="_blank" rel="noopener" title="Opens this album the way your client sees it, in a new tab">
                          👁 See it
                        </a>
                      )}
                      {/* 2026-12-18: the album's cover, one tap to change it. */}
                      {!isTop && !D.empty && (() => {
                        const c = coverOf(D);
                        return (
                          <button type="button" className="achip gph-coverchip" disabled={busy} onClick={() => pickCover(D)} title="Pick the photo or film clients see on this album's tile">
                            {c?.thumbUrl && !broken.has(c.filename) ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={c.thumbUrl} alt="" />
                            ) : (
                              <span aria-hidden="true">★</span>
                            )}
                            Cover
                          </button>
                        );
                      })()}
                      {n > 0 && D.empty && D.folders.length === 0 && (
                        <button type="button" className="achip gph-here" disabled={busy} onClick={() => moveTo(D.day, TOP)}>
                          Move {n} here
                        </button>
                      )}
                      {(isTop || !D.folders.some((F) => F.folder !== TOP)) && (
                        <button type="button" className="achip gph-add" disabled={busy} onClick={() => onAddTo?.(isTop ? TOP : D.day)}>
                          + Add photos
                        </button>
                      )}
                      {!isTop && (
                        <button type="button" className={"achip gph-add" + (addingFolder === D.day ? " is-on" : "")} disabled={busy} onClick={() => { setAddingFolder((a) => (a === D.day ? null : D.day)); setFolderName(""); }}>
                          + New folder
                        </button>
                      )}
                      {/* Rename = tap the name; ⋯ only holds Delete on an empty album (2026-12-04). */}
                      {D.empty && tools === `d:${D.day}` && (<>
                        <button type="button" className="achip achip-danger" disabled={busy} onClick={() => dropAlbum(D.day)}>Delete empty album</button>

                      </>)}
                      {D.empty && toolsBtn(`d:${D.day}`, D.day)}
                    </span>
                  </>
                )}
              </header>

              {addingFolder === D.day && (
                <form className="gph-newfolder" onSubmit={(e) => { e.preventDefault(); makeFolder(D.day); }}>
                  <input
                    autoFocus
                    value={folderName}
                    maxLength={60}
                    placeholder="Folder name, e.g. Reels"
                    onChange={(e) => setFolderName(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Escape") setAddingFolder(null); }}
                    aria-label={`New folder in ${D.day}`}
                    disabled={busy}
                  />
                  <NameIdeas ideas={folderNameIdeas(D.folders.map((F) => F.folder).filter(Boolean))} onPick={setFolderName} disabled={busy} />
                  <button type="submit" className="achip gph-choice is-go" disabled={busy || !cleanPart(folderName)}>Make folder</button>
                  <button type="button" className="achip" onClick={() => setAddingFolder(null)}>Cancel</button>
                </form>
              )}

              {D.empty && D.folders.length === 0 && addingFolder !== D.day && (
                <p className="cover-picker-hint gph-emptyhint">
                  Empty album. Tap <strong>+ New folder</strong> to make folders inside it (Reels, Photos…), or <strong>+ Add photos</strong> to drop files straight in.
                </p>
              )}
              {D.folders.map((F, fi) => {
                const loose = F.folder === TOP;
                const showHead = !isTop && (!loose || D.folders.length > 1);
                const fR = { kind: "folder", day: D.day, folder: F.folder };
                return (
                  <div key={F.folder || "·"} className={"gph-folder" + (loose ? " is-loose" : "")}>
                    {showHead && (
                      <header className="gph-fhead">
                        {isRenaming(fR) ? (
                          renameForm(loose ? "Folder name for these" : "New folder name")
                        ) : (
                          <>
                            <h5 className="gph-ftitle">
                              <button type="button" className="gph-title-btn" disabled={busy} title={loose ? "Put these in a folder" : "Click to rename this folder"} onClick={() => startRename(fR, loose ? "" : F.folder)}>
                                {loose ? "Not in a folder" : `${FOLDER_ICON} ${F.folder}`}
                                <span className="gph-pen" aria-hidden="true">✎</span>
                              </button>{" "}
                              <em>{plural(F.files.length, "file")}</em>
                              {/* The folder's link sits right by its name (2026-12-04). */}
                              {!loose && !isTop && F.files.length > 0 && gallery.share_token && (
                                <button type="button" className={"gph-link" + (copied === `f:${D.day}›${F.folder}` ? " is-on" : "")} onClick={() => copyLink(`f:${D.day}›${F.folder}`, D.day, F.folder)} title="Copies a link that opens right on this folder">
                                  {copied === `f:${D.day}›${F.folder}` ? "Copied ✓" : "🔗 Copy link"}
                                </button>
                              )}
                              {!loose && !isTop && F.files.length > 0 && onEmail && (
                                <button type="button" className="gph-link" onClick={() => onEmail({ day: D.day, folder: F.folder })} title="Opens the Send page, set to email a button that opens right on this folder">
                                  ✉ Email it
                                </button>
                              )}
                            </h5>
                            <span className="gph-actions gph-factions">
                              {n > 0 && !loose && !pickedFiles.every((f) => f.album === keyOf(D.day, F.folder)) && (
                                <button type="button" className="achip gph-here" disabled={busy} onClick={() => moveTo(D.day, F.folder)}>
                                  Move {n} here
                                </button>
                              )}
                              {!loose && (
                                <button type="button" className="achip gph-add" disabled={busy} onClick={() => onAddTo?.(keyOf(D.day, F.folder))}>
                                  + Add photos
                                </button>
                              )}
                              {tools === `f:${D.day}›${F.folder}` && (<>
                              {F.empty && (
                                <button type="button" className="achip achip-danger" disabled={busy} onClick={() => dropFolder(D.day, F.folder)}>Delete empty folder</button>
                              )}
                              {D.folders.length > 1 && !F.empty && (
                                <>
                                  <button type="button" className="achip" disabled={busy || fi === 0} onClick={() => moveFolder(di, fi, -1)} aria-label="Move folder up">↑</button>
                                  <button type="button" className="achip" disabled={busy || fi === D.folders.length - 1} onClick={() => moveFolder(di, fi, 1)} aria-label="Move folder down">↓</button>
                                </>
                              )}
                              </>)}
                              {/* ⋯ only when there's something in it: move up/down, or delete an empty folder. */}
                              {(F.empty || D.folders.length > 1) && toolsBtn(`f:${D.day}›${F.folder}`, loose ? "photos not in a folder" : F.folder)}
                            </span>
                          </>
                        )}
                      </header>
                    )}
                    {F.files.length > 0 ? grid(F.files) : (
                      <p className="cover-picker-hint gph-emptyhint">
                        Empty. Tap <strong>+ Add photos</strong> to upload into it, or tap photos above and tap <strong>🗂 {F.folder}</strong>.
                      </p>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}

        {/* The bar only shows once something is picked (2026-11-24, simpler page). */}
        {n > 0 && <div className="gph-bar is-on" role="region" aria-label="Selected photos">
          {removing ? (
            <TypedConfirm
              phrase="remove"
              prompt={`Type “remove” to delete ${plural(n, "file")} from “${gallery.title}” for good — clients lose them too.`}
              cta={`Remove ${plural(n, "file")}`}
              busy={busy}
              onConfirm={remove}
              onCancel={() => setRemoving(false)}
            />
          ) : (
            <>
              <strong className="gph-count">{plural(n, "file")} selected</strong>
              {one && oneDay && one.kind !== "video" && (
                oneIsCover && !onePicked ? (
                  <span className="cover-picker-hint">This is already the cover of “{oneDay}” (its first photo).</span>
                ) : onePicked ? (
                  <button type="button" className="achip" disabled={busy} onClick={() => setCover(oneDay, null)}>Use the first photo as the cover again</button>
                ) : (
                  <button type="button" className="abtn gph-coverbtn" disabled={busy} onClick={() => setCover(oneDay, one.filename)}>★ Make it the cover of “{oneDay}”</button>
                )
              )}
              <div className="gph-where">
                {naming ? (
                  <form className="gph-name" onSubmit={(e) => { e.preventDefault(); saveName(); }}>
                    <p className="gph-q">{naming === "album" ? `Name the new ${ALBUM_ICON} album` : `Name the new ${FOLDER_ICON} folder in “${whereDay}”`}</p>
                    <input
                      autoFocus
                      value={newName}
                      maxLength={60}
                      placeholder={naming === "album" ? "e.g. Ribbon Cutting" : "e.g. Reels"}
                      onChange={(e) => setNewName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Escape") { setNaming(""); setNewName(""); } }}
                      aria-label={naming === "album" ? "New album name" : "New folder name"}
                      disabled={busy}
                    />
                    <NameIdeas
                      ideas={naming === "album"
                        ? albumNameIdeas(gallery.event_date, namedDays.map((D) => D.day))
                        : folderNameIdeas(whereFolders.map((F) => F.folder))}
                      onPick={setNewName}
                      disabled={busy}
                    />
                    <button type="submit" className="achip gph-choice is-go" disabled={busy || !cleanPart(newName)}>Put them in</button>
                    <button type="button" className="achip" onClick={() => { setNaming(""); setNewName(""); }}>Back</button>
                  </form>
                ) : whereDay ? (
                  <>
                    <p className="gph-q">Which folder in “{whereDay}”?</p>
                    <div className="gph-choices">
                      <button type="button" className="achip gph-choice is-go" disabled={busy} onClick={() => moveTo(whereDay, TOP)}>Straight into “{whereDay}”</button>
                      {whereFolders.map((F) => (
                        <button key={F.folder} type="button" className="achip gph-choice" disabled={busy} onClick={() => moveTo(whereDay, F.folder)}>🗂 {F.folder}</button>
                      ))}
                      <button type="button" className="achip gph-choice is-new" disabled={busy} onClick={() => { setNaming("folder"); setNewName(""); }}>+ New folder</button>
                      <button type="button" className="achip" onClick={() => setWhereDay(null)}>← Back</button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="gph-q">Where do they go?</p>
                    <div className="gph-choices">
                      {namedDays.map((D) => (
                        <button key={D.day} type="button" className="achip gph-choice" disabled={busy} onClick={() => setWhereDay(D.day)}>📁 {D.day}</button>
                      ))}
                      <button type="button" className="achip gph-choice is-new" disabled={busy} onClick={() => { setNaming("album"); setNewName(""); }}>+ New album</button>
                      {onlyIn !== TOP && (
                        <button type="button" className="achip" disabled={busy} onClick={() => moveTo(TOP, TOP)}>Take out of the album</button>
                      )}
                    </div>
                  </>
                )}
              </div>
              <span className="gph-else">
                <button type="button" className="achip achip-danger" disabled={busy} onClick={() => setRemoving(true)}>
                  Remove…
                </button>
                <button type="button" className="achip" disabled={busy} onClick={clear}>
                  Clear
                </button>
              </span>
            </>
          )}
        </div>}
      </div>
      {msg && <p className="cover-picker-hint gfiles-msg" role="status">{msg}</p>}
      {viewer && (() => {
        const f = viewer.list[viewer.i];
        const it = items.find((x) => x.filename === f);
        if (!it) return null;
        const day = splitAlbum(it.album).day || "";
        const D = day ? namedDays.find((x) => x.day === day) : null;
        const isCover = Boolean(D && coverOf(D)?.filename === f);
        return (
          <MediaViewer
            coverDay={viewer.coverDay}
            day={day}
            isCover={isCover}
            isPicked={Boolean(day && dayCovers[day] === f)}
            isMainCover={Boolean(it.coverName && galleryCover === it.coverName)}
            busy={busy}
            onCover={async () => { if ((await setCover(day, f)) && viewer.coverDay) setViewer(null); }}
            onUncover={() => setCover(day, null)}
            onMainCover={it.kind !== "video" && it.coverName ? () => setMainCover(it.coverName) : null}
            item={it}
            index={viewer.i}
            total={viewer.list.length}
            name={vName}
            savedName={names[f] || ""}
            saving={vSaving}
            onName={setVName}
            onPrev={() => saveViewer(-1)}
            onNext={() => saveViewer(1)}
            onSave={() => saveViewer(0)}
            onDone={() => saveViewer(null)}
            onClose={() => setViewer(null)}
          />
        );
      })()}
    </div>
  );
}

// Full-screen look at one photo or film, with its name box right under it.
// Enter = save and go to the next one; Esc = close (nothing unsaved is kept).
//
// Phones (2026-12-18, Brandon: "janky when trying to rename things" on the
// phone): the name box doesn't grab focus (so the keyboard doesn't jump up
// over the film), the viewer sizes itself to what's left above the keyboard
// once it's up, a swipe left/right goes to the next/previous one, and a stray
// tap outside never throws away a name that's been typed.
function MediaViewer({ item, index, total, name, savedName, saving, onName, onPrev, onNext, onSave, onDone, onClose, coverDay, day, isCover, isPicked, isMainCover, busy, onCover, onUncover, onMainCover }) {
  const film = item.kind === "video";
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(film);
  const [slow, setSlow] = useState(false); // big originals can take a while to start
  const [touch] = useState(() => typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)").matches));
  const [typing, setTyping] = useState(false);
  const [vv, setVv] = useState(null); // the visible part of the screen (shrinks when the keyboard is up)
  const swipe = useRef(null);
  useEffect(() => {
    setFailed(false);
    setLoading(film);
    setSlow(false);
    if (!film) return;
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [item.filename, film]);
  useEffect(() => {
    const v = window.visualViewport;
    if (!v) return;
    const fit = () => setVv({ top: Math.round(v.offsetTop), h: Math.round(v.height) });
    fit();
    v.addEventListener("resize", fit);
    v.addEventListener("scroll", fit);
    return () => {
      v.removeEventListener("resize", fit);
      v.removeEventListener("scroll", fit);
    };
  }, []);
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
      const typingNow = e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
      if (typingNow) return;
      if (e.key === "ArrowLeft" && index > 0) onPrev();
      if (e.key === "ArrowRight" && index < total - 1) onNext();
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [index, total, onClose, onPrev, onNext]);
  const changed = name.trim() !== savedName;
  const last = index >= total - 1;
  // Swipe on the picture: left = next, right = previous. Not on a film's
  // controls strip at the bottom, so scrubbing still works.
  function touchStart(e) {
    const t = e.touches[0];
    const box = e.currentTarget.getBoundingClientRect();
    swipe.current = film && t.clientY > box.bottom - 64 ? null : { x: t.clientX, y: t.clientY };
  }
  function touchEnd(e) {
    const s = swipe.current;
    swipe.current = null;
    if (!s || saving) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (dx < 0 && !last) onNext();
    if (dx > 0 && index > 0) onPrev();
  }
  // Tapping Save / Next / an arrow while typing keeps the keyboard up, so
  // nothing jumps under the finger and the next name can be typed straight away.
  const keepKeyboard = (e) => { if (typing) e.preventDefault(); };
  const style = vv ? { top: vv.top, bottom: "auto", height: vv.h, "--vvh": `${vv.h}px` } : undefined;
  return (
    <div
      className={"gview" + (touch ? " is-touch" : "") + (typing ? " is-typing" : "")}
      style={style}
      role="dialog"
      aria-modal="true"
      aria-label={film ? "Play and name this film" : "See and name this photo"}
      onClick={(e) => { if (e.target === e.currentTarget && !changed && !touch) onClose(); }}
    >
      <div className="gview-box">
        <div className="gview-top">
          <span className="gview-count">{index + 1} of {total}{coverDay ? ` · ${coverDay}` : ""}</span>
          <button type="button" className="gview-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="gview-media" onTouchStart={touchStart} onTouchEnd={touchEnd}>
          {index > 0 && <button type="button" className="gview-arrow is-prev" onPointerDown={keepKeyboard} aria-label="Previous" disabled={saving} onClick={onPrev}>‹</button>}
          {!item.viewUrl || failed ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            item.thumbUrl ? <img src={item.thumbUrl} alt="" /> : <span className="gview-none">Can’t show this one here</span>
          ) : film ? (
            <video
              key={item.filename}
              src={item.viewUrl}
              poster={item.thumbUrl || undefined}
              controls
              autoPlay={!coverDay}
              muted={Boolean(coverDay)}
              playsInline
              preload="auto"
              onCanPlay={() => setLoading(false)}
              onPlaying={() => setLoading(false)}
              onError={() => setFailed(true)}
            />
          ) : (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img key={item.filename} src={item.viewUrl} alt="" onError={() => setFailed(true)} />
          )}
          {!last && <button type="button" className="gview-arrow is-next" onPointerDown={keepKeyboard} aria-label="Next" disabled={saving} onClick={onNext}>›</button>}
          {isCover && <span className="gview-badge">★ Cover</span>}
        </div>
        {film && !failed && loading && !coverDay && (
          <p className="gview-note">{slow ? "Still loading. Big original files can take a bit to start." : "Loading the film…"}</p>
        )}
        {film && (failed || slow) && (
          <p className="gview-note">
            {failed ? "This film won’t play here. The picture above is its first frame. " : ""}
            {(item.rawUrl || item.viewUrl) && <a href={item.rawUrl || item.viewUrl} target="_blank" rel="noreferrer">Open the film in a new tab ↗</a>}
          </p>
        )}
        {!coverDay && (
          <form className="gview-name" onSubmit={(e) => { e.preventDefault(); last ? onDone() : onNext(); }}>
            <input
              value={name}
              onChange={(e) => onName(e.target.value)}
              onFocus={() => setTyping(true)}
              onBlur={() => setTyping(false)}
              placeholder={film ? "Name this film" : "Name this photo"}
              aria-label={`Name for ${item.filename}`}
              maxLength={80}
              autoFocus={!touch}
              enterKeyHint={last ? "done" : "next"}
              autoCapitalize="sentences"
            />
            <span className="gview-btns">
              {last ? (
                <button type="submit" className="achip is-go" disabled={saving} onPointerDown={keepKeyboard}>{saving ? "Saving…" : changed ? "Save" : "Done"}</button>
              ) : (
                <button type="submit" className="achip is-go" disabled={saving} onPointerDown={keepKeyboard}>{saving ? "Saving…" : changed ? "Save & next →" : "Next →"}</button>
              )}
              {!last && changed && <button type="button" className="achip" disabled={saving} onPointerDown={keepKeyboard} onClick={onSave}>Save</button>}
            </span>
          </form>
        )}
        {/* Album cover, right here (2026-12-18, "make a cover easier"). */}
        {day && (
          <div className={"gview-cover" + (coverDay ? " is-picking" : "")}>
            {coverDay && !isCover && <p className="gview-hint">{touch ? "Swipe" : "Use the arrows"} to the one you want, then tap the star.</p>}
            {isCover ? (
              <span className="gview-covered">★ This is the cover of “{day}”{isPicked ? "" : " (its first photo)"}</span>
            ) : (
              <button type="button" className="achip gview-coverbtn" disabled={busy || saving} onClick={onCover}>★ Make it the cover of “{day}”</button>
            )}
            {isCover && isPicked && (
              <button type="button" className="achip" disabled={busy || saving} onClick={onUncover}>Use the first photo again</button>
            )}
            {onMainCover && !coverDay && (
              isMainCover ? (
                <span className="gview-covered is-soft">Gallery’s main cover ✓</span>
              ) : (
                <button type="button" className="achip gview-maincover" disabled={busy || saving} onClick={onMainCover}>Make it the gallery’s main cover</button>
              )
            )}
          </div>
        )}
        <p className="gview-file">File: {item.filename}</p>
      </div>
    </div>
  );
}
