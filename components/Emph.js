import { emphParts } from "../lib/emphasis";

// Draws a script's spoken words with their emphasis: **bold** and
// __underline__ (lib/emphasis.js). No hooks, so it works on the server and
// in the browser: the teleprompter, the client's card, Film mode, the print sheet.
export default function Emph({ text }) {
  return emphParts(text).map((p, i) => {
    let el = p.t;
    if (p.u) el = <u>{el}</u>;
    if (p.b) el = <strong>{el}</strong>;
    return <span key={i}>{el}</span>;
  });
}
