// Emphasis marks in a script's spoken words (2026-11-30, Brandon: "I'm going
// to be adding in things like the '...', the commas, underlines, and bolds.
// These tell the person reading if they should accentuate certain words,
// weight, give power to more words, emphasize more words").
//
// The words are stored as plain text with two light marks, so no database
// change was needed and nothing else that reads a script breaks:
//
//   **bold**        say it with weight
//   __underline__   lean on it
//
// They can sit inside each other (**__both__**). Dots and commas are just
// typed; they are the pauses.
//
// emphParts() turns the text into runs for drawing, stripEmph() gives the
// plain words (for anywhere that should not show the marks), and
// partsToMarks() writes runs back into text (the editor uses it).

const RE = /\*\*([\s\S]+?)\*\*|__([\s\S]+?)__/g;

function walk(text, b, u, out) {
  const re = new RegExp(RE.source, "g");
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ t: text.slice(last, m.index), b, u });
    if (m[1] !== undefined) walk(m[1], true, u, out);
    else walk(m[2], b, true, out);
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ t: text.slice(last), b, u });
}

// "a **b** c" → [{ t: "a ", b: false, u: false }, { t: "b", b: true, u: false }, { t: " c", … }]
export function emphParts(text) {
  const out = [];
  walk(String(text || ""), false, false, out);
  return out;
}

// The words alone, marks taken off.
export const stripEmph = (text) => emphParts(text).map((p) => p.t).join("");

// Runs back to marked text. Neighbours with the same marks are joined first,
// so two bold runs side by side never write "**a****b**".
export function partsToMarks(parts) {
  const joined = [];
  for (const p of parts) {
    if (!p.t) continue;
    const prev = joined[joined.length - 1];
    if (prev && prev.b === Boolean(p.b) && prev.u === Boolean(p.u)) prev.t += p.t;
    else joined.push({ t: p.t, b: Boolean(p.b), u: Boolean(p.u) });
  }
  return joined.map((p) => {
    let s = p.t;
    if (p.u) s = `__${s}__`;
    if (p.b) s = `**${s}**`;
    return s;
  }).join("");
}
