// "So far": the dated list from lib/paper-history.js, on the client's page and in Studio.
import "../app/theme/invoice.css";

const when = (t) => new Date(t).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" });

export default function PaperSteps({ steps, title = "So far" }) {
  if (!steps.length) return null;
  return (
    <section className="psteps" aria-label={title}>
      <p className="psteps-t">{title}</p>
      <ol>{steps.map((s, i) => <li key={i}><span>{s.text}</span><time dateTime={s.at}>{when(s.at)}</time></li>)}</ol>
    </section>
  );
}
