// A script's words for the client: emphasis drawn, and every [blank] they
// fill in themselves shown in gold. No hooks, so the print sheet uses it too.
import Emph from "./Emph";
import { clientBlocks } from "../lib/client-script";

export function Words({ text }) {
  return String(text || "").split(/(\[[^[\]]+\])/).map((p, i) => (/^\[.+\]$/.test(p)
    ? <span key={i} className="cday-blank">{p.slice(1, -1)}</span>
    : p ? <Emph key={i} text={p} /> : null));
}

const LABEL = { say: "Say", own: "In your own words", ask: "Brandon asks, you answer", film: "Brandon films", text: "Words on the screen" };

export default function ScriptWords({ lines, photos = false }) {
  return (
    <ol className="cday-lines">
      {clientBlocks(lines).map((b, i) => (
        <li key={i} className={"cday-line is-" + b.type}>
          <span className="cday-lab">{photos && b.type === "film" ? "Photos we'll take" : LABEL[b.type]}</span>
          {b.type === "say" || b.type === "own"
            ? <><p><Words text={b.items[0].text} /></p>{b.items[0].see && <small>On screen: {b.items[0].see}</small>}</>
            : <ul>{b.items.map((l, k) => <li key={k}><Words text={l.text} /></li>)}</ul>}
        </li>
      ))}
    </ol>
  );
}
