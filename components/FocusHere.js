"use client";

import { useEffect, useRef } from "react";

// Drop inside a block that replaces what someone was using (a sent form's
// thank-you, the next step). It moves focus to that block, so a screen reader
// reads it out and the Tab key carries on from there.
export default function FocusHere() {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current?.parentElement;
    if (!box) return;
    box.setAttribute("tabindex", "-1");
    box.setAttribute("data-focus-here", "");
    box.focus({ preventScroll: true });
  }, []);
  return <span ref={ref} hidden />;
}
