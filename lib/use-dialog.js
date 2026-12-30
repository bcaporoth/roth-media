"use client";

import { useEffect, useRef } from "react";

const STOPS = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])';

// Full-screen viewers (a photo, film mode): focus goes in when it opens, Tab
// stays inside, and closing puts focus back where the person was.
//   const box = useDialog(isOpen);   <div ref={box} role="dialog" aria-modal="true" …>
export function useDialog(open = true) {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!open || !box) return;
    const from = document.activeElement;
    box.setAttribute("tabindex", "-1");
    box.style.outline = "none";
    box.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key !== "Tab") return;
      const inner = document.activeElement?.closest?.('[role="dialog"]');
      if (inner && inner !== box && box.contains(inner)) return; // a viewer opened on top of this one
      const all = [...box.querySelectorAll(STOPS)].filter((x) => x.getClientRects().length);
      if (!all.length) { e.preventDefault(); return; }
      const first = all[0], last = all[all.length - 1], at = document.activeElement;
      if (!box.contains(at)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && (at === first || at === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (from?.isConnected) from.focus({ preventScroll: true });
    };
  }, [open]);
  return ref;
}
