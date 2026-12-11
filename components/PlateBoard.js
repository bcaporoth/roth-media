"use client";

// Studio → Shoots → My plate. His week on top (free hours only), every open
// project underneath. Rules live in lib/plate.js.
//   Move  — pick another work day for a project (or put it back on automatic)
//   Done  — a shoot is stamped delivered (same stamp as the Shoots page); a
//           typed-in project is ticked off. Undo stays until the page reloads.
//   Take off — a shoot leaves the plate, not delivered, still in Shoots; a typed-in job is deleted
//   + Add a project — name, client, due date. For jobs that are not a shoot.
// Nothing here is sent to a client. No money on this page.

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { dayWords, hoursWords, weekday } from "../lib/plate";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function addDays(key, n) {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
}
const shortDay = (key) => new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

async function post(url, body) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `That did not save (${res.status})`);
  return json;
}

const EMPTY = { title: "", client: "", shoot: "", due: "" };

export default function PlateBoard({ plate }) {
  const router = useRouter();
  const { today, items, free } = plate;
  const [week, setWeek] = useState(0);
  const [done, setDone] = useState({}); // key → true, ticked on this visit
  const [off, setOff] = useState({}); // key → true, taken off on this visit
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [moving, setMoving] = useState("");
  const [editing, setEditing] = useState(""); // task key, or "new"
  const [form, setForm] = useState(EMPTY);

  const run = async (key, fn) => {
    if (busy) return;
    setBusy(key); setMsg("");
    try { await fn(); } catch (e) { setMsg(e.message); } finally { setBusy(""); }
  };
  const markDone = (i, undo = false) => run(i.key, async () => {
    if (i.type === "shoot") await post("/api/admin/shoots", { action: "deliver", id: i.key, which: "final", undo });
    else await post("/api/admin/plate", { action: "done", id: i.key, undo });
    setDone((d) => { const n = { ...d }; if (undo) delete n[i.key]; else n[i.key] = true; return n; });
  });
  // Take a shoot off the plate without marking it delivered. A typed-in job is removed for good.
  const takeOff = (i, undo = false) => run(i.key, async () => {
    if (i.type === "shoot") await post("/api/admin/plate", { action: "hide", key: i.key, undo });
    else await post("/api/admin/plate", { action: "remove", id: i.key });
    if (i.type !== "shoot") { router.refresh(); return; }
    setOff((d) => { const n = { ...d }; if (undo) delete n[i.key]; else n[i.key] = true; return n; });
  });
  const move = (i, day) => run(i.key, async () => {
    await post("/api/admin/plate", { action: "move", key: i.key, day });
    setMoving(""); router.refresh();
  });
  const saveForm = () => run("form", async () => {
    await post("/api/admin/plate", editing === "new" ? { action: "add", ...form } : { action: "edit", id: editing, ...form });
    setEditing(""); setForm(EMPTY); router.refresh();
  });
  const remove = (i) => run(i.key, async () => {
    await post("/api/admin/plate", { action: "remove", id: i.key });
    setEditing(""); router.refresh();
  });
  const openEdit = (i) => { setMsg(""); setMoving(""); setEditing(i.key); setForm({ title: i.title, client: i.client, shoot: i.shootKey || "", due: i.dueKey || "" }); };
  const openNew = () => { setMsg(""); setMoving(""); setEditing(editing === "new" ? "" : "new"); setForm(EMPTY); };

  // The week on screen: Monday to Friday, plus Saturday / Sunday only when a shoot sits on one.
  const monday = addDays(today, -((weekday(today) + 6) % 7) + week * 7);
  const live = items.filter((i) => !done[i.key] && !off[i.key]);
  // What sits on a day: the shoot, the work (edit), and the delivery (the due date).
  const onDay = (key) => [
    ...live.filter((i) => (i.stage === "shoot" ? i.dateKey === key : i.shootKey === key)).map((i) => ({ i, kind: "shoot" })),
    ...live.filter((i) => i.stage !== "shoot" && i.workKey === key).map((i) => ({ i, kind: "work" })),
    ...live.filter((i) => i.dueKey === key).map((i) => ({ i, kind: "deliver" })),
  ];
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n)).filter((key, n) => n < 5 || onDay(key).length > 0);
  const label = (i) => (i.client ? `${i.client}, ${i.title}` : i.title);

  const formBox = (i) => (
    <form className="plate-form" onSubmit={(e) => { e.preventDefault(); saveForm(); }}>
      <label>Project name<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Website for the tattoo shop" autoFocus /></label>
      <label>Client<input value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })} placeholder="Kaci Sikora" /></label>
      <label>Shoot day, if there is one<input type="date" value={form.shoot} onChange={(e) => setForm({ ...form, shoot: e.target.value })} /></label>
      <label>Due date<input type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></label>
      <span className="plate-form-btns">
        <button type="submit" className="towed-btn towed-go" disabled={busy === "form"}>{busy === "form" ? "Saving…" : i ? "Save" : "Add it"}</button>
        <button type="button" className="towed-btn" onClick={() => setEditing("")}>Cancel</button>
        {i && <button type="button" className="towed-btn plate-remove" onClick={() => remove(i)} disabled={busy === i.key}>Remove</button>}
      </span>
    </form>
  );

  return (
    <div className="plate">
      <p className="plate-now">
        {live.length === 0 ? "Nothing on your plate." : <>{live.length} open {live.length === 1 ? "project" : "projects"}{plate.late ? <>, <strong>{plate.late} late</strong></> : null}.</>}
      </p>
      {msg && <p className="cform-error" role="alert">{msg}</p>}

      <section className="tcard">
        <header className="tcard-head">
          <span className="kick-sm">{week === 0 ? "This week" : week === 1 ? "Next week" : `Week of ${shortDay(monday)}`}</span>
          <span className="plate-weeknav">
            <button type="button" className="towed-btn" onClick={() => setWeek(week - 1)} disabled={week <= 0} aria-label="The week before">←</button>
            <span>{shortDay(monday)} to {shortDay(addDays(monday, 4))}</span>
            <button type="button" className="towed-btn" onClick={() => setWeek(week + 1)} aria-label="The week after">→</button>
          </span>
        </header>
        <div className="plate-week" style={{ "--cols": days.length }}>
          {days.map((key) => (
            <div key={key} className={"plate-day" + (key === today ? " is-today" : "") + (key < today ? " is-past" : "")}>
              <p className="plate-day-name">{DAY_NAMES[weekday(key)]} <span>{shortDay(key)}</span></p>
              <p className="plate-day-hours">{hoursWords(key) || "No work hours"}</p>
              {onDay(key).map(({ i, kind }) => (
                <span key={i.key + kind} className={"plate-chip" + (kind === "shoot" ? " is-shoot" : kind === "deliver" ? " is-deliver" : i.late ? " is-late" : "")}>
                  {kind === "shoot" ? "Shoot: " : kind === "deliver" ? "Deliver: " : i.stage === "edit" ? "Edit: " : "Work: "}{label(i)}
                </span>
              ))}
            </div>
          ))}
        </div>
        <p className="plate-key"><span className="plate-chip is-late">Late</span><span className="plate-chip is-shoot">A shoot</span><span className="plate-chip">Edit or work</span><span className="plate-chip is-deliver">Deliver</span></p>
      </section>

      <section className="tcard">
        <header className="tcard-head">
          <span className="kick-sm">All open projects{live.length ? ` · ${live.length}` : ""}</span>
          <button type="button" className="towed-btn towed-go" onClick={openNew} aria-expanded={editing === "new"}>+ Add a project</button>
        </header>
        {editing === "new" && formBox(null)}
        {items.length === 0 ? <p className="today-empty">Nothing open. Add a project, or plan a shoot in Shoots.</p> : (
          <ul className="tlist">
            {items.map((i) => {
              const isWork = i.stage === "edit" || i.stage === "todo";
              const what = i.stage === "shoot" ? `To shoot · ${dayWords(i.dateKey)}` : i.stage === "plan" ? "Needs a shoot date" : `${i.stage === "edit" ? "To edit" : i.shootKey && i.shootKey >= today ? `Shoot ${dayWords(i.shootKey)}` : "To do"}${i.workKey ? ` · work day ${i.workKey === today ? "today" : dayWords(i.workKey)}, ${hoursWords(i.workKey)}` : ""}`;
              const main = (
                <>
                  <span className="trow-top"><strong>{label(i)}</strong></span>
                  <span className="trow-sub">{done[i.key] ? "Done. Off your plate." : off[i.key] ? "Taken off your plate. The shoot is still in Shoots." : what}</span>
                  {!done[i.key] && !off[i.key] && (i.dueKey || i.afterDue) && (
                    <span className="dchips">
                      {i.dueKey && <span className={"dchip" + (i.late ? " is-over" : "")}>{i.late ? `Late, was due ${shortDay(i.dueKey)}` : `Due ${shortDay(i.dueKey)}`}</span>}
                      {i.afterDue && <span className="dchip">Work day is after the due date</span>}
                    </span>
                  )}
                </>
              );
              return (
                <li key={i.key} className={"towed plate-row" + (done[i.key] || off[i.key] ? " is-done" : "")}>
                  {i.type === "shoot"
                    ? <Link className="trow" href={`/portal/admin/shoots?open=${i.key}`}>{main}</Link>
                    : <button type="button" className="trow plate-rowbtn" onClick={() => openEdit(i)}>{main}</button>}
                  <span className="plate-btns">
                    {done[i.key] || off[i.key] ? (
                      <button type="button" className="towed-btn" onClick={() => (off[i.key] ? takeOff(i, true) : markDone(i, true))} disabled={busy === i.key}>{busy === i.key ? "Undoing…" : "Undo"}</button>
                    ) : (
                      <>
                        {isWork && <button type="button" className="towed-btn" onClick={() => { setEditing(""); setMoving(moving === i.key ? "" : i.key); }} aria-expanded={moving === i.key}>Move</button>}
                        <button type="button" className="towed-btn" onClick={() => takeOff(i)} disabled={busy === i.key}>{i.type === "shoot" ? "Take off" : "Delete"}</button>
                        {isWork
                          ? <button type="button" className="towed-btn towed-go" onClick={() => markDone(i)} disabled={busy === i.key}>{busy === i.key ? "Saving…" : "Done"}</button>
                          : <Link className="towed-btn plate-open" href={`/portal/admin/shoots?open=${i.key}`}>Open</Link>}
                      </>
                    )}
                  </span>
                  {moving === i.key && (
                    <div className="plate-move">
                      <span className="plate-move-kick">Work on it on</span>
                      {free.map((key) => (
                        <button key={key} type="button" className={"towed-btn" + (i.workKey === key ? " towed-go" : "")} onClick={() => move(i, key)} disabled={busy === i.key}>{key === today ? "Today" : dayWords(key)}</button>
                      ))}
                      {i.moved && <button type="button" className="towed-btn" onClick={() => move(i, "")} disabled={busy === i.key}>Pick for me</button>}
                    </div>
                  )}
                  {editing === i.key && formBox(i)}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="today-hint">Your work hours: Mon 10 to 3, Tue 9 to 3, Wed 11 to 3, Thu 10 to 3, Fri 10 to 3. Each project gets the next free day, the most urgent first, and never a day with a shoot. Tap Move to pick the day yourself.</p>
    </div>
  );
}
