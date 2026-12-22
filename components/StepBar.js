// "Step 2 of 4 · Sign the agreement" and the four marks under it. The same
// bar sits at the top of every step of /q/<token>.
import { STEPS, stepText } from "../lib/proposal";

export default function StepBar({ now, done = false }) {
  return (
    <div className="pf-steps">
      <p className="pf-now"><b>{stepText(now)}</b> <span>{STEPS[now - 1]}</span></p>
      <ol aria-label="The four steps">
        {STEPS.map((s, i) => {
          const n = i + 1, past = n < now || (done && n === now);
          return <li key={s} className={past ? "is-done" : n === now ? "is-now" : ""} aria-current={n === now ? "step" : undefined}><i aria-hidden="true">{past ? "✓" : n}</i><span>{s}</span></li>;
        })}
      </ol>
    </div>
  );
}
