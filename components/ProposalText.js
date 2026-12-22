// Draws a proposal's words (lib/proposal.js marks). Text only, never HTML, so
// nothing pasted in can run. Tables turn into stacked cards on a phone.
import { proposalBlocks } from "../lib/proposal";

const bold = (s) => String(s).split(/(\*\*[^*]+\*\*)/).map((p, i) => (/^\*\*[^*]+\*\*$/.test(p) ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
const bare = (s) => String(s).replace(/\*\*/g, "");

export default function ProposalText({ text }) {
  return (
    <div className="pf-words">
      {proposalBlocks(text).map((b, i) => {
        if (b.type === "h") { const H = b.level === 3 ? "h4" : "h3"; return <H key={i}>{b.text}</H>; }
        if (b.type === "ul") return <ul key={i}>{b.items.map((x, k) => <li key={k}>{bold(x)}</li>)}</ul>;
        if (b.type === "table") {
          const [head, ...rows] = b.rows;
          return (
            <table key={i}>
              <thead><tr>{head.map((c, k) => <th key={k} scope="col">{bare(c)}</th>)}</tr></thead>
              <tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} data-label={bare(head[j] || "")}>{bold(c)}</td>)}</tr>)}</tbody>
            </table>
          );
        }
        return <p key={i}>{bold(b.text)}</p>;
      })}
    </div>
  );
}
