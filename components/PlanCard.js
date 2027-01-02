// "Your plan" on the client's portal home (lib/plan-status.js): what they are
// on, when it next charges, and two plain buttons. Both open Stripe's own
// secure page for their plan. preview: Brandon looking at their home, so the
// buttons are shown but do nothing.
import "../app/theme/portal.css";

const GO = {
  active: [["Change my card", false], ["Stop my plan", true]],
  stopping: [["Keep my plan or change my card", false]],
  failed: [["Update my card", false]],
};
const CLIENT_LINE = {
  stopping: (p) => `You stopped this plan. Your last day is ${p.end}. Nothing is charged after that.`,
  failed: () => "Your card did not go through. Update it to keep your plan going.",
};

export default function PlanCard({ plans, preview = false }) {
  const list = (plans || []).filter((p) => GO[p.state]);
  if (!list.length) return null;
  return (
    <section className="cx-wrap pt-pay pt-plan" aria-label="Your monthly plan">
      <ul className="pt-pay-list">
        {list.map((p) => (
          <li key={p.id} className={"pt-pay-card is-" + p.state}>
            <div className="pt-pay-main">
              <span className="pt-pay-kick">{p.state === "failed" ? "Your plan needs you" : p.state === "stopping" ? "Your plan is stopping" : "Your plan"}</span>
              <strong className="pt-pay-title">{p.title} · {p.amount} a month</strong>
              <span className="pt-pay-detail">{(CLIENT_LINE[p.state] || (() => p.line))(p)}</span>
              {p.state === "active" && <span className="pt-pay-detail">Month to month. Stop any time. Service runs through the end of the billing period you already paid for.</span>}
            </div>
            <div className="pt-plan-go">
              {GO[p.state].map(([label, quiet]) => preview
                ? <span key={label} className={quiet ? "pt-plan-quiet" : "pt-pay-go"} aria-disabled="true">{label}</span>
                : <a key={label} className={quiet ? "pt-plan-quiet" : "pt-pay-go"} href={`/portal/plan?id=${p.id}`}>{label}</a>)}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
