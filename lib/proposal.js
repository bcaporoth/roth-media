// The proposal-to-paid flow at /q/<token> (2026-12-22, Brandon: "it literally
// is like step 1/4, step 2/4, so on and so forth, and is very easily
// understandable"). One link, four steps, the same names everywhere:
//   1 Read the proposal · 2 Sign · 3 Pay · 4 You're booked
// The signed agreement and the bill are two separate records. The agreement
// is signed once and never changes; the bill is the money.
// Shared by the browser and the server: no database code in here.

export const STEPS = ["Read the proposal", "Sign the agreement", "Pay", "You're booked"];
export const stepText = (n) => `Step ${n} of ${STEPS.length}`;

// Where a stored quote is. (Step 2 only exists on the client's screen: nothing
// is saved between reading and signing.)
export const stepOf = (q) => (q?.status === "paid" ? 4 : q?.status === "signed" ? 3 : 1);

// The bill for a signed quote. Quotes signed before 2026-12-22 have one row
// that is both the agreement and the bill.
export const billIdOf = (q) => q?.billId || q?.agreementId || "";

// ── The proposal's words ──────────────────────────────────────────────
// Stored as plain text with light marks: "# " / "## " / "### " headings,
// "- " bullets, "1. " numbers, "| a | b |" table rows, **bold**.
export const PROPOSAL_MAX = 40000;

// Split into blocks the page can draw. Never produces HTML.
export function proposalBlocks(text) {
  const out = [];
  const last = () => out[out.length - 1];
  for (const raw of String(text || "").replace(/\r/g, "").split("\n")) {
    const ln = raw.trim();
    if (!ln) { out.push({ type: "gap" }); continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(ln);
    if (h) { out.push({ type: "h", level: h[1].length, text: h[2].replace(/\*\*/g, "") }); continue; }
    const li = /^[-•*]\s+(.*)$/.exec(ln);
    if (li) { if (last()?.type === "ul") last().items.push(li[1]); else out.push({ type: "ul", items: [li[1]] }); continue; }
    if (/^\|.*\|$/.test(ln)) {
      const cells = ln.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
      if (cells.every((c) => /^:?-+:?$/.test(c) || !c)) continue; // the line under a header, or an empty row
      if (last()?.type === "table") last().rows.push(cells); else out.push({ type: "table", rows: [cells] });
      continue;
    }
    out.push({ type: "p", text: ln });
  }
  return out.filter((b) => b.type !== "gap");
}

// The price always comes last, from what he taps (Brandon, 2026-12-21:
// "always place the price after the proposal"). A pasted doc's own Pricing
// part is lifted out so the page never shows two sets of prices.
// Returns { text, pricing } with pricing "" when there wasn't one.
export function liftPricing(text) {
  const lines = String(text || "").split("\n");
  const start = lines.findIndex((l) => /^#{1,3}\s+(the\s+)?(pricing|prices?|investment|cost)\b/i.test(l.trim()));
  if (start < 0) return { text: String(text || ""), pricing: "" };
  const level = /^#+/.exec(lines[start].trim())[0].length;
  let end = lines.findIndex((l, i) => i > start && /^#{1,3}\s/.test(l.trim()) && /^#+/.exec(l.trim())[0].length <= level);
  if (end < 0) end = lines.length;
  return {
    text: [...lines.slice(0, start), ...lines.slice(end)].join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    pricing: lines.slice(start, end).join("\n").trim(),
  };
}

// Copied from Google Docs (or Word) → the marks above. Browser only.
export function htmlToProposal(html) {
  const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
  const clean = (s) => s.replace(/\u00a0/g, " ").replace(/\s+/g, " ");
  const isBold = (el) => {
    const w = el.style?.fontWeight || "";
    if (w) return w === "bold" || Number(w) >= 600; // Docs wraps everything in <b style="font-weight:normal">
    return /^(B|STRONG)$/.test(el.tagName);
  };
  const inline = (node, bold = false, plain = false) => {
    let s = "";
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { const t = clean(n.textContent); s += bold && !plain && t.trim() ? t.replace(/^(\s*)(.*?)(\s*)$/, "$1**$2**$3") : t; }
      else if (n.nodeType === 1) {
        if (n.tagName === "BR") s += " ";
        else if (!/^(STYLE|SCRIPT|IMG|META)$/.test(n.tagName)) s += inline(n, n.style?.fontWeight || /^(B|STRONG)$/.test(n.tagName) ? isBold(n) : bold, plain);
      }
    }
    return s.replace(/\*\*(\s*)\*\*/g, "$1");
  };
  const out = [];
  const walk = (node) => {
    for (const n of node.childNodes) {
      if (n.nodeType === 3) { const t = clean(n.textContent).trim(); if (t) out.push(t, ""); continue; }
      if (n.nodeType !== 1 || /^(STYLE|SCRIPT|META|IMG|BR|HR)$/.test(n.tagName)) continue;
      const h = /^H([1-6])$/.exec(n.tagName);
      if (h) { const t = inline(n, false, true).trim(); if (t) out.push("", `${"#".repeat(Math.min(3, Number(h[1])))} ${t}`, ""); continue; }
      if (n.tagName === "UL" || n.tagName === "OL") {
        [...n.querySelectorAll("li")].forEach((li, i) => { const t = inline(li).trim(); if (t) out.push(n.tagName === "OL" ? `${i + 1}. ${t}` : `- ${t}`, ...(n.tagName === "OL" ? [""] : [])); });
        out.push(""); continue;
      }
      if (n.tagName === "TABLE") {
        out.push("");
        [...n.rows].forEach((r) => out.push(`| ${[...r.cells].map((c) => inline(c, false, true).trim().replace(/\|/g, "\\|")).join(" | ")} |`));
        out.push(""); continue;
      }
      if (n.querySelector("p,h1,h2,h3,h4,ul,ol,table,div")) { walk(n); continue; }
      const t = inline(n).trim();
      if (t) out.push(t, "");
    }
  };
  walk(doc.body);
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
