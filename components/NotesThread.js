"use client";

// Notes with Brandon — the one running thread between a client and Brandon.
// Same component on the client's portal home (role="client") and on their
// Studio profile (role="brandon"). Not a chat: a log you both see, with an
// email carrying each note to the other side. Opening it marks the other
// side's notes as seen.

import { useEffect, useRef, useState } from "react";

async function api(payload) {
  const res = await fetch("/api/notes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
const when = (iso) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const timeOf = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const dayKey = (iso) => new Date(iso).toDateString();
function dayLabel(iso) {
  const d = new Date(iso), now = new Date();
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}
// Ways to start, from the page's own old intro line ("Ask a question, send a
// date or an idea, or ask to change something"). A tap puts the first words
// in the box; the client finishes the sentence.
const STARTERS = [["Ask a question", "I have a question: "], ["Send a date", "Here's a date: "], ["Share an idea", "I have an idea: "], ["Change something", "I'd like to change: "]];

// startText: the first words already in the box (the portal's Monthly plans
// "Ask about Tier 2" button); the client finishes it and taps send.
// chat: the client's chat page look (2026-11-30, Brandon: "right now it just
// looks like I'm just sending a message into the ether"): a chat window with
// Brandon's face on top, speech bubbles, day dividers, and a line under your
// last message saying it was delivered (and seen, once he opens it).
// initialNotes: a ready-made thread instead of loading one (previews only).
export default function NotesThread({ role, clientId = null, clientName = "", compact = false, startText = "", chat = false, initialNotes = null }) {
  const [notes, setNotes] = useState(initialNotes);
  const [ready, setReady] = useState(true);
  const [text, setText] = useState(startText);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const endRef = useRef(null);
  const boxRef = useRef(null);
  const [emailedId, setEmailedId] = useState(null); // the note just sent that also went out by email
  const me = role === "brandon" ? "brandon" : "client";
  const who = (w) => (w === "brandon" ? "Brandon" : clientName.split(" ")[0] || "You");

  async function load() {
    try { const r = await api({ action: "list", clientId }); setNotes(r.notes); setReady(r.ready); } catch (e) { setMsg(e.message); setNotes([]); }
  }
  useEffect(() => { if (initialNotes) return undefined; load(); const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 45000); return () => clearInterval(t); }, [clientId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: "nearest" }); }, [notes?.length]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setMsg("");
    try {
      const r = await api({ action: "post", clientId, text });
      setNotes((n) => [...(n || []), r.note]);
      setText("");
      if (r.emailed && r.note?.id) setEmailedId(r.note.id);
      setMsg(r.emailed ? (me === "brandon" ? `Sent — they got an email with it.` : "Sent — Brandon got an email with it.") : "Saved.");
      setTimeout(() => setMsg(""), 4000);
    } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  }

  if (notes === null) return <p className="nt-hint">Loading…</p>;
  if (!ready) return <p className="nt-hint">{me === "brandon" ? "Run supabase/client-notes.sql once in the Supabase SQL editor to turn notes on." : "Chat isn't switched on yet. Text Brandon at 845-549-4425 in the meantime."}</p>;

  if (chat) {
    const first = clientName.split(" ")[0] || "";
    const lastMine = [...notes].reverse().find((n) => n.who === me);
    const start = (words) => { setText(words); boxRef.current?.focus(); };
    return (
      <div className="ntc">
        <header className="ntc-head">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="ntc-face" src="/about-brandon.png" alt="" width="44" height="44" />
          <div className="ntc-who">
            <strong>Brandon Roth</strong>
            <span>Roth Media · he gets an email the moment you send</span>
          </div>
        </header>
        <ul className="ntc-list" aria-label="Your messages with Brandon">
          {notes.length === 0 && (
            <li className="ntc-empty">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="ntc-face ntc-face--big" src="/about-brandon.png" alt="" width="72" height="72" />
              <strong>{first ? `${first}, this is your direct line to Brandon.` : "This is your direct line to Brandon."}</strong>
              <span>Ask a question, send a date or an idea, or ask to change something. His answer shows up right here.</span>
              <span className="ntc-starts">
                {STARTERS.map(([label, words]) => <button key={label} type="button" onClick={() => start(words)}>{label}</button>)}
              </span>
            </li>
          )}
          {notes.map((n, i) => {
            const mine = n.who === me;
            const newDay = i === 0 || dayKey(notes[i - 1].created_at) !== dayKey(n.created_at);
            const isLastMine = mine && lastMine && lastMine.id === n.id;
            return (
              <li key={n.id} className="ntc-row">
                {newDay && <span className="ntc-day"><span>{dayLabel(n.created_at)}</span></span>}
                <div className={"ntc-msg" + (mine ? " is-me" : " is-them")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {!mine && <img className="ntc-face ntc-face--sm" src="/about-brandon.png" alt="" width="30" height="30" />}
                  <div className="ntc-bubble">
                    <p>{n.text}</p>
                    <time dateTime={n.created_at}>{mine ? "" : "Brandon · "}{timeOf(n.created_at)}</time>
                  </div>
                </div>
                {isLastMine && (
                  <span className="ntc-receipt">
                    {n.seen_at ? "✓✓ Seen by Brandon" : emailedId === n.id ? "✓ Delivered · emailed to Brandon" : "✓ Delivered"}
                  </span>
                )}
              </li>
            );
          })}
          <li ref={endRef} aria-hidden="true" />
        </ul>
        <form className="ntc-form" onSubmit={send}>
          <textarea
            ref={boxRef} rows={1} value={text} maxLength={4000} placeholder="Write a message to Brandon…" aria-label="Write a message to Brandon"
            onChange={(e) => { setText(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 160) + "px"; }}
            onKeyDown={(e) => {
              // Enter sends on a computer; on a phone Enter makes a new line and the button sends.
              const phone = typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
              if (e.key === "Enter" && !e.shiftKey && !phone) send(e);
            }}
          />
          <button type="submit" className="ntc-send" disabled={busy || !text.trim()} aria-label="Send">
            {busy ? "…" : <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>}
          </button>
        </form>
        {msg && !/^Sent|^Saved/.test(msg) && <p className="ntc-err" role="alert">{msg}</p>}
      </div>
    );
  }

  return (
    <div className={"nt" + (compact ? " is-compact" : "")}>
      {notes.length === 0 && (
        <p className="nt-hint">
          {me === "brandon"
            ? `Nothing yet. Anything you write here lands in ${clientName.split(" ")[0] || "their"} portal and their inbox, in your words.`
            : "No messages yet. Write your first one below. Brandon gets an email the moment you send it and answers here."}
        </p>
      )}
      <ul className="nt-list">
        {notes.map((n) => (
          <li key={n.id} className={"nt-msg is-" + n.who + (n.who === me ? " is-me" : "")}>
            <span className="nt-who">{n.who === me ? "You" : who(n.who)} <em>{when(n.created_at)}</em></span>
            <p>{n.text}</p>
          </li>
        ))}
        <li ref={endRef} aria-hidden="true" />
      </ul>
      <form className="nt-form" onSubmit={send}>
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={4000} placeholder={me === "brandon" ? `A note for ${clientName.split(" ")[0] || "them"}…` : "Write a message to Brandon…"} onKeyDown={(e) => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter") send(e); }} />
        <div className="nt-actions">
          <button type="submit" className="abtn" disabled={busy || !text.trim()}>{busy ? "Sending…" : "Send"}</button>
          {msg && <span className="nt-status" role="status">{msg}</span>}
        </div>
      </form>
    </div>
  );
}
