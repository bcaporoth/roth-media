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
//   ^^red^^         red words (added the same night: "allow me to also change color to red")
//
// They can sit inside each other (**^^__all three__^^**). Dots and commas are
// just typed; they are the pauses.
//
// emphParts() turns the text into runs for drawing, stripEmph() gives the
// plain words (for anywhere that should not show the marks), and
// partsToMarks() writes runs back into text (the editor uses it).

const RE = /\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|\^\^([\s\S]+?)\^\^/g;

// The red used for red words, everywhere they are drawn.
export const EMPH_RED = "#ff4d4d";

function walk(text, b, u, r, out) {
  const re = new RegExp(RE.source, "g");
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push({ t: text.slice(last, m.index), b, u, r });
    if (m[1] !== undefined) walk(m[1], true, u, r, out);
    else if (m[2] !== undefined) walk(m[2], b, true, r, out);
    else walk(m[3], b, u, true, out);
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ t: text.slice(last), b, u, r });
}

// "a **b** c" → [{ t: "a ", b: false, u: false }, { t: "b", b: true, u: false }, { t: " c", … }]
export function emphParts(text) {
  const out = [];
  walk(String(text || ""), false, false, false, out);
  return out;
}

// The words alone, marks taken off.
export const stripEmph = (text) => emphParts(text).map((p) => p.t).join("");

// Runs back to marked text. Marks are written from the outside in (bold, then
// red, then underline), each one wrapped once around every neighbour that
// shares it, so "bold, bold and red" comes out as **bold ^^and red^^** and two
// bold runs side by side never write "**a****b**".
const MARKS = [["b", "**"], ["r", "^^"], ["u", "__"]];
function emit(parts, level) {
  if (level >= MARKS.length) return parts.map((p) => p.t).join("");
  const [key, mark] = MARKS[level];
  let out = "";
  for (let i = 0; i < parts.length; ) {
    let j = i;
    while (j < parts.length && Boolean(parts[j][key]) === Boolean(parts[i][key])) j += 1;
    const inner = emit(parts.slice(i, j), level + 1);
    out += parts[i][key] ? mark + inner + mark : inner;
    i = j;
  }
  return out;
}
export function partsToMarks(parts) {
  return emit(parts.filter((p) => p.t), 0);
}
