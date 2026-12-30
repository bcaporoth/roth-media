// A shoot day on paper, in filming order (2026-12-30): the running order, every
// script with its talking, then one shot list of everything else, top to bottom. Same sheet for Brandon (Studio) and the owner (portal).
// Pure markup; the print routes load the day and hand it over.

import { TALENT_TIPS } from "../lib/talent-tips";
import Emph from "./Emph";
import { bySpot, cardNotes, dayShots, filmOrder, lineTalks, screenWords } from "../lib/shots";
import { silent } from "../lib/client-script";
import { KIND_LABEL, STYLE_LABEL, STATUS_LABEL, NEEDS_LABEL, SEE_LABEL, cleanBody, totalMinutes, fmt12, fmtMins } from "../lib/scripts";

const dateLong = (d) => (d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) : "Date to be set");

export default function DayPrintSheet({ day, tips = false }) {
  const { order, talk } = filmOrder(day, day.scripts || []);
  const shots = dayShots(day.scripts || [], day.brief?.shots);
  const num = new Map(shots.map((x, i) => [x.key, i + 1]));
  const extra = cardNotes(order), words = screenWords(order);
  const total = totalMinutes(day.scripts || []);
  return (
    <article className="sprint dprint">
      <header className="sprint-head">
        <div>
          <span className="sprint-kick">Shoot day · {day.client?.name || ""}</span>
          <h1>{day.title}</h1>
          <p className="sprint-when">{dateLong(day.date)}{day.start_time ? ` · ${fmt12(day.start_time)}${day.end_time ? ` – ${fmt12(day.end_time)}` : ""}` : ""}{day.location ? ` · ${day.location}` : ""}</p>
        </div>
        <div className="sprint-owner">
          <span className="sprint-label">Filming</span><strong>{fmtMins(total)}</strong>
          <span className="sprint-label">Scripts</span><strong>{order.length}</strong>
        </div>
      </header>

      {day.notes && <section className="sprint-notes"><h2 className="dprint-h2">Day notes</h2><p>{day.notes}</p></section>}
      {(day.flow || []).length > 0 && (
        <section className="sprint-notes"><h2 className="dprint-h2">Flow of the day</h2>
          <ol className="dprint-order">{day.flow.map((f, i) => <li key={i}><span className="sprint-box" /><span className="dprint-at">{f.time ? fmt12(f.time) : ""}</span><strong>{f.text}</strong></li>)}</ol>
        </section>
      )}
      {tips && (order.length > 0 || !day.shoot_kind || day.shoot_kind === "business") && <section className="sprint-notes"><h2 className="dprint-h2">Quick tips for on camera</h2><ol className="sday-tips-list">{TALENT_TIPS.map((t, i) => <li key={i}>{t}</li>)}</ol></section>}

      <section>
        <h2 className="dprint-h2">Running order</h2>
        <ol className="dprint-order">
          {order.map((s, i) => (
            <li key={s.id}><span className="sprint-box" /><span className="dprint-at">{s.at ? fmt12(s.at) : `#${i + 1}`}</span><strong>{s.title || `Untitled ${KIND_LABEL[s.kind]}`}</strong><em>{KIND_LABEL[s.kind]} · {fmtMins(s.minutes || 0)} · {STATUS_LABEL[s.status]}</em></li>
          ))}
        </ol>
      </section>

      {order.slice(0, talk).map((s, i) => {
        const b = cleanBody(s.body);
        return (
          <section key={s.id} className="dprint-script">
            <h2 className="dprint-title"><span className="dprint-num">{i + 1}</span>{s.title || `Untitled ${KIND_LABEL[s.kind]}`}<em>{s.at ? fmt12(s.at) : ""} · {KIND_LABEL[s.kind]}{b.style ? ` · ${STYLE_LABEL[b.style]}` : ""}{b.length ? ` · ${b.length} finished` : ""}</em></h2>
            <div className="dprint-facts">
              {b.goal && <p><span>For</span>{b.goal}</p>}
              {b.hook && <p className="dprint-hook"><span>Hook</span>{b.hook}</p>}
              {b.on_camera && <p><span>On camera</span>{b.on_camera}</p>}
              {b.where && <p><span>Where</span>{b.where}</p>}
            </div>
            {b.needs.length > 0 && <div className="dprint-needs"><span className="sprint-label">{NEEDS_LABEL[b.style] || NEEDS_LABEL[s.kind] || "Have ready"}</span><ul>{b.needs.map((n, j) => <li key={j}><span className="sprint-box" />{n}</li>)}</ul></div>}
            {b.steps.some((st) => !silent(st.say)) && (
              <table className="dprint-steps">
                <thead><tr><th>Got</th><th>#</th><th>Say</th><th>Do</th><th>Camera shows</th><th>s</th></tr></thead>
                <tbody>{b.steps.map((st, j) => !silent(st.say) && <tr key={j} className={st.done ? "is-done" : ""}><td><span className="sprint-box" /></td><td>{j + 1}</td><td><Emph text={st.say} /></td><td>{st.do}</td><td>{st.shot}</td><td>{st.secs || ""}</td></tr>)}</tbody>
              </table>
            )}
            {b.scenes.map((sc, j) => sc.lines.some(lineTalks) && (
              <table key={j} className="dprint-steps dprint-tchart">
                <thead><tr><th colSpan={6} className="dprint-scene">{sc.label || `Scene ${j + 1}`}</th></tr><tr><th>Got</th><th>#</th><th>What&apos;s said</th><th>On camera</th><th>What&apos;s seen</th><th>s</th></tr></thead>
                <tbody>{sc.lines.map((l, k) => lineTalks(l) && <tr key={k} className={l.done ? "is-done" : ""}><td><span className="sprint-box" /></td><td>{k + 1}</td><td><Emph text={l.say} /></td><td>{SEE_LABEL[l.tag]}</td><td>{l.tag === "broll" ? "Shot later, see the shot list" : l.see}</td><td>{l.secs || ""}</td></tr>)}</tbody>
              </table>
            ))}
            {b.questions.length > 0 && (
              <table className="dprint-steps">
                <thead><tr><th>Got</th><th>#</th><th>Question</th><th>Answer / notes</th></tr></thead>
                <tbody>{b.questions.map((q, k) => <tr key={k} className={q.done ? "is-done" : ""}><td><span className="sprint-box" /></td><td>{k + 1}</td><td>{q.q}</td><td>{q.a}</td></tr>)}</tbody>
              </table>
            )}
            {b.cta && <p className="dprint-line"><span>Close with</span>{b.cta}</p>}
            {b.caption && <p className="dprint-line"><span>Caption</span>{b.caption}</p>}
            {b.notes && <p className="dprint-line"><span>Notes</span>{b.notes}</p>}
          </section>
        );
      })}

      {shots.length > 0 && (
        <section className="dprint-script dprint-shots">
          <h2 className="dprint-h2">Shot list{talk > 0 ? ", after all the talking" : ""}</h2>
          {bySpot(shots).map((g) => (
            <div key={g.items[0].key} className="dprint-needs">
              <span className="sprint-label">{g.spot || "Anywhere"}</span>
              <ul>{g.items.map((x) => <li key={x.key}><span className="sprint-box" /><span>{num.get(x.key)}. {x.see} <em>({x.photo ? "photo, " : ""}{x.card})</em></span></li>)}</ul>
            </div>
          ))}
        </section>
      )}
      {(extra.length > 0 || words.length > 0) && (
        <section className="dprint-script">
          {extra.length > 0 && <h2 className="dprint-h2">Notes for those shots</h2>}
          {extra.map((x) => <p key={x.id} className="dprint-line"><span>{x.title}</span>{x.bits.map(([label, text]) => `${label}: ${text}`).join("\n")}</p>)}
          {words.length > 0 && <><h2 className="dprint-h2">Words on screen, added when you edit</h2><ul>{words.map((w, i) => <li key={i}>{w.text} <em>({w.card})</em></li>)}</ul></>}
        </section>
      )}
    </article>
  );
}
