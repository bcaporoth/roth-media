// The client's scripts on paper: the same words as their page (ClientDay.js),
// one script after another. Brandon's own sheet, with the
// camera notes and minutes, is DayPrintSheet.js.
import ScriptWords from "./ScriptWords";
import { cleanBody, fmt12 } from "../lib/scripts";
import { clientLines, goalOf } from "../lib/client-script";
import { TALENT_TIPS } from "../lib/talent-tips";

export default function ClientPrintSheet({ day }) {
  const when = day.date ? new Date(day.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "Date to be set";
  const business = !day.shoot_kind || day.shoot_kind === "business";
  return (
    <article className="sprint dprint cday-print">
      <header className="sprint-head"><div>
        <span className="sprint-kick">Roth Media · Your shoot day</span>
        <h1>{day.title}</h1>
        <p className="sprint-when">{[when, fmt12(day.start_time) && `${fmt12(day.start_time)}${fmt12(day.end_time) ? ` to ${fmt12(day.end_time)}` : ""}`, day.location].filter(Boolean).join(" · ")}</p>
        <p className="sprint-when">Questions? Text Brandon at 845-549-4425 or email brandon@rothventures.co</p>
      </div></header>
      {(day.flow || []).length > 0 && <section className="sprint-notes"><h2 className="dprint-h2">How the day goes</h2><ol className="cday-flow">{day.flow.map((f, i) => <li key={i}><span>{f.time ? fmt12(f.time) : ""}</span><span>{f.text}</span></li>)}</ol></section>}
      {day.notes && <section className="sprint-notes"><h2 className="dprint-h2">About the day</h2><p>{day.notes}</p></section>}
      {(day.scripts || []).map((s, i) => {
        const b = cleanBody(s.body);
        return (
          <section key={s.id} className="dprint-script">
            <h2 className="dprint-title"><span className="dprint-num">{i + 1}</span>{s.title || "Untitled"}</h2>
            {goalOf(b).text && <p>{goalOf(b).text}</p>}
            {(b.on_camera || b.where) && <p>{[b.on_camera && `On camera: ${b.on_camera}`, b.where && `Where: ${b.where}`].filter(Boolean).join(" · ")}</p>}
            {b.needs.length > 0 && <><h3>Have ready</h3><ul>{b.needs.map((x, k) => <li key={k}>{x}</li>)}</ul></>}
            <ScriptWords lines={clientLines(s.kind, b)} photos={b.style === "photos" || s.kind === "photos"} />
          </section>
        );
      })}
      {business && (day.scripts || []).length > 0 && <section className="sprint-notes"><h2 className="dprint-h2">Tips for being on camera</h2><ul>{TALENT_TIPS.map((t) => <li key={t}>{t}</li>)}</ul></section>}
    </article>
  );
}
