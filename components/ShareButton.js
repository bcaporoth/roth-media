"use client";

// One "Share" button for a gallery link (an album, a folder or a single photo).
// Phones open their own share sheet (Messages, Instagram, Copy…); a computer
// copies the link and says so. Links come from lib/albums.js.

import { useState } from "react";

export default function ShareButton({ url, title = "", className = "", label = "Share", children = "🔗 Share" }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const phone = typeof navigator.share === "function" && window.matchMedia("(hover: none) and (pointer: coarse)").matches;
    if (phone) {
      try {
        await navigator.share({ url, ...(title ? { title } : {}) });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return; // they closed the sheet
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      window.prompt("Copy this link:", url);
    }
  }
  return (
    <button type="button" className={className + (copied ? " is-copied" : "")} onClick={share} aria-label={copied ? "Link copied" : label} title={label}>
      {copied ? "Copied ✓" : children}
    </button>
  );
}
