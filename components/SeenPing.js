"use client";

// Tells Studio the client opened their invoice or agreement. It runs in the
// browser so a link preview in Messages or Mail doesn't count as opening it.
// Brandon's own visits are left out (api/paper).
import { useEffect } from "react";

export default function SeenPing({ token }) {
  useEffect(() => {
    fetch("/api/paper", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, seen: true }), keepalive: true }).catch(() => {});
  }, [token]);
  return null;
}
