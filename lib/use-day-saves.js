"use client";
// Saves from a shoot day that must survive bad signal: ticks, "filmed" and the
// shot order (2026-12-30). Each shows at once, waits its turn, and is tried
// again until it lands. What hasn't landed is kept on the phone, so closing
// the page doesn't lose it. Only the newest version of each thing is sent.
import { useCallback, useEffect, useRef, useState } from "react";
import { cleanBody } from "./scripts";
import { applyTick, tickText } from "./shots";

const DAY = 24 * 3600 * 1000;

export function useDaySaves({ dayId, api, scripts, setScripts, setDay, onSaved, onError, reload }) {
  const queue = useRef(new Map());
  const busy = useRef(false);
  const seq = useRef(0); // goes up with every change and every save
  const [unsaved, setUnsaved] = useState(0);
  const cb = useRef({}); cb.current = { onSaved, onError, reload };
  const store = "rm_day_unsaved_" + dayId;
  const keep = useCallback(() => {
    try { if (queue.current.size) localStorage.setItem(store, JSON.stringify({ at: Date.now(), list: [...queue.current] })); else localStorage.removeItem(store); } catch { /* private tab */ }
  }, [store]);

  // Put what is still waiting on top of whatever the server sent.
  const withWaiting = useCallback((list) => {
    let out = list;
    for (const e of queue.current.values()) {
      if (e.action === "script-tick") out = out.map((s) => (s.id === e.scriptId ? { ...s, body: applyTick(s.body, e.at, e.done) } : s));
      if (e.action === "script-status") out = out.map((s) => (s.id === e.scriptId ? { ...s, status: e.status } : s));
    }
    return out;
  }, []);
  const dayWithWaiting = useCallback((day) => { const o = queue.current.get("order"); return o ? { ...day, brief: { ...day.brief, shots: o.shots } } : day; }, []);

  const flush = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    let refused = false;
    while (queue.current.size) {
      const [key, e] = queue.current.entries().next().value;
      const { at, text, ...rest } = e; // eslint-disable-line no-unused-vars
      try {
        const r = await api({ ...rest, ...at, dayId });
        seq.current++;
        if (queue.current.get(key) === e) queue.current.delete(key); // unless it changed again meanwhile
        keep();
        if (r.script) {
          const script = { ...r.script, body: cleanBody(r.script.body) };
          setScripts((all) => withWaiting(all.map((s) => (s.id === script.id ? script : s))));
          cb.current.onSaved?.(script);
        }
      } catch (err) {
        // The server said no: trying again won't help. Anything else (no
        // signal, server down, signed out) waits here for the next try.
        const no = err.status >= 400 && err.status < 500 && ![401, 408, 429].includes(err.status);
        if (!no) { setUnsaved(queue.current.size); busy.current = false; return; }
        if (queue.current.get(key) === e) queue.current.delete(key);
        keep(); refused = true; cb.current.onError?.(err);
      }
    }
    setUnsaved(0);
    busy.current = false;
    if (refused) cb.current.reload?.();
  }, [api, dayId, keep, setScripts, withWaiting]);

  const push = useCallback((key, entry) => {
    seq.current++;
    queue.current.set(key, entry);
    keep();
    if (entry.action === "shot-order") setDay((d) => dayWithWaiting(d)); else setScripts((all) => withWaiting(all));
    flush();
  }, [dayWithWaiting, flush, keep, setDay, setScripts, withWaiting]);

  // Back on the page: pick up what never landed, if the line is still the same.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(store) || "null");
      if (saved && Date.now() - saved.at < DAY) for (const [key, e] of saved.list) {
        const s = scripts.find((x) => x.id === e.scriptId);
        if (e.action === "shot-order" || (e.action === "script-status" && s) || (s && tickText(s.body, e.at) === e.text)) queue.current.set(key, e);
      }
    } catch { /* nothing usable */ }
    if (queue.current.size) { setScripts((all) => withWaiting(all)); setDay((d) => dayWithWaiting(d)); flush(); } else keep();
    const again = () => { if (queue.current.size) flush(); };
    const seen = () => { if (document.visibilityState === "visible") again(); };
    window.addEventListener("online", again);
    document.addEventListener("visibilitychange", seen);
    const t = setInterval(again, 10000);
    return () => { window.removeEventListener("online", again); document.removeEventListener("visibilitychange", seen); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  return {
    unsaved,
    waiting: () => queue.current.size > 0,
    mark: () => seq.current,
    tick: (scriptId, body, at, done) => push(`tick:${scriptId}:${JSON.stringify(at)}`, { action: "script-tick", scriptId, at, done, text: tickText(body, at) }),
    status: (scriptId, status) => push("status:" + scriptId, { action: "script-status", scriptId, status }),
    order: (shots) => push("order", { action: "shot-order", shots }),
  };
}
