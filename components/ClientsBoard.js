"use client";

// Studio → Clients: the roster, each client's galleries and login status,
// one-tap actions (share link, gallery-ready email, set their password), and a
// broadcast composer for everyone or a checked few.

import { useEffect, useMemo, useState } from "react";
import { isNoEmail } from "../lib/no-email";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { STAGE_LABEL, TYPE_LABEL } from "../lib/intake";
import { confirmTap } from "../lib/confirm-tap";

async function api(payload) {
  const res = await fetch("/api/admin/clients", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}
const fmt = (d) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");

export default function ClientsBoard({ initial, emailReady }) {
  const router = useRouter();
  const [clients, setClients] = useState(initial);
  const [query, setQuery] = useState("");
  const [checked, setChecked] = useState({});
  const [open, setOpen] = useState(null); // client id expanded
  const [flash, setFlash] = useState("");
  const [error, setError] = useState("");
  const [composer, setComposer] = useState(false);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", email: "", phone: "" });
  // Two filters and two orders, nothing else (2026-11-30, Brandon: "make this
  // purely just everyone, and then new, and then alphabetical order, or by
  // email"). The stage and type chips are gone; search still finds them.
  const [stage, setStage] = useState("");   // "" = everyone, "new" = new only
  const [order, setOrder] = useState("name"); // name | email

  const refresh = async () => {
    const res = await fetch("/api/admin/clients");
    const json = await res.json();
    if (res.ok) setClients(json.clients);
  };
  const say = (m) => { setFlash(m); setTimeout(() => setFlash(""), 3000); };
  const fail = (e) => { setError(e.message || String(e)); setTimeout(() => setError(""), 6000); };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter((c) => {
      if (stage && c.stage !== stage) return false;
      if (!q) return true;
      return [c.name, c.email, c.phone, STAGE_LABEL[c.stage], TYPE_LABEL[c.type], c.walkin ? "walk-in walkin" : "", c.gifted ? "gifted gift" : "", ...(c.galleries || []).map((g) => g.title)].join(" ").toLowerCase().includes(q);
    }).sort((a, b) => {
      // By email: people with no email yet go last. By name: a missing name falls back to the email.
      const mail = (c) => (isNoEmail(c.email) ? "\uffff" : String(c.email || "").toLowerCase());
      const name = (c) => String(c.name || "").trim().toLowerCase() || mail(c);
      return order === "email" ? mail(a).localeCompare(mail(b)) || name(a).localeCompare(name(b)) : name(a).localeCompare(name(b)) || mail(a).localeCompare(mail(b));
    });
  }, [clients, query, stage, order]);
  const stageCounts = useMemo(() => { const n = {}; for (const c of clients) n[c.stage] = (n[c.stage] || 0) + 1; return n; }, [clients]);
  const checkedIds = Object.keys(checked).filter((k) => checked[k]);
  // Who a broadcast really reaches — the same rules the server applies: people
  // on the roster (not inquiry-only rows), one email each, minus the unsubscribed.
  const audience = useMemo(() => {
    const roster = clients.filter((c) => c.id && !c.lead);
    const picked = checkedIds.length ? roster.filter((c) => checked[c.id]) : roster;
    const seen = new Set();
    let unsubscribed = 0;
    for (const c of picked) {
      const email = String(c.email || "").trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || seen.has(email)) continue;
      if (c.email_opt_out) { unsubscribed += 1; continue; }
      seen.add(email);
    }
    return { send: seen.size, unsubscribed, picked: picked.length };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clients, checked]);

  async function copy(text, label) {
    try { await navigator.clipboard.writeText(text); say(`${label} copied`); } catch { window.prompt("Copy:", text); }
  }
  // Someone who only inquired: put them on the roster, then open their profile.
  async function openLead(c) {
    try { const r = await api({ action: "ensure", email: c.email, name: c.name, phone: c.phone }); router.push(`/portal/admin/clients/${r.id}`); } catch (err) { fail(err); }
  }
  async function add(e) {
    e.preventDefault();
    try { await api({ action: "add", ...draft }); setDraft({ name: "", email: "", phone: "" }); setAdding(false); await refresh(); say("Added"); } catch (err) { fail(err); }
  }
  async function save(c, patch) {
    try { await api({ action: "update", id: c.id, ...patch }); await refresh(); say("Saved"); } catch (err) { fail(err); }
  }
  // The Save button: everything in the form that differs from what is on file, in one call.
  function saveForm(c, e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget).entries());
    const patch = {};
    if (d.name !== undefined && d.name !== c.name) patch.name = d.name;
    if (d.email !== undefined && d.email.trim() && d.email.trim().toLowerCase() !== c.email) patch.email = d.email.trim();
    if (d.phone !== undefined && d.phone !== c.phone) patch.phone = d.phone;
    if (d.notes !== undefined && d.notes !== c.notes) patch.notes = d.notes;
    if (!Object.keys(patch).length) { say("Nothing to save"); return; }
    save(c, patch);
  }
  async function remove(c) {
    if (!confirmTap(`Remove ${c.name || c.email} from the roster?`)) return;
    try { const r = await api({ action: "remove", id: c.id }); await refresh(); say(r.loginRemoved ? "Removed — login deleted too" : "Removed"); } catch (err) { fail(err); }
  }
  async function resubscribe(c) {
    if (!confirmTap(`${c.name || c.email} unsubscribed. Only switch them back on if they asked you to. Continue?`)) return;
    try { await api({ action: "resubscribe", id: c.id }); await refresh(); say("Back on the list"); } catch (err) { fail(err); }
  }
  async function broadcast(e) {
    e.preventDefault();
    const n = audience.send;
    if (!n) { fail(new Error(audience.unsubscribed ? "Nobody to send to — everyone picked has unsubscribed." : "Nobody to send to.")); return; }
    const skip = audience.unsubscribed ? `\n\n${audience.unsubscribed} unsubscribed ${audience.unsubscribed === 1 ? "person is" : "people are"} left out.` : "";
    if (!confirmTap(`Send "${subject}" to ${n} ${n === 1 ? "person" : "people"}?${skip}`)) return;
    setSending(true);
    try {
      const r = await api({ action: "broadcast", subject, message, ids: checkedIds });
      say(`Sent to ${r.sent}${r.skipped ? ` · ${r.skipped} unsubscribed, skipped` : ""}${r.failed?.length ? ` · ${r.failed.length} failed` : ""}`);
      if (r.failed?.length) setError(r.failed.join("\n"));
      setComposer(false); setSubject(""); setMessage(""); setChecked({});
    } catch (err) { fail(err); } finally { setSending(false); }
  }

  return (
    <div className="clients">
      <div className="atoolbar">
        <input type="search" placeholder="Search name, email, gallery…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search clients" />
        <button type="button" className="abtn abtn-ghost" onClick={() => setAdding(!adding)}>{adding ? "Close" : "+ Add client"}</button>
        <button type="button" className="abtn" onClick={() => setComposer(!composer)} disabled={!emailReady} title={emailReady ? "" : "Add RESEND_API_KEY in Vercel to send email"}>
          ✉ Email {checkedIds.length ? `${checkedIds.length} checked` : "everyone"} ({audience.send})
        </button>
      </div>
      <div className="inbox-filters" aria-label="Who to show, and in what order">
        <button type="button" aria-pressed={!stage} className={"ifilter" + (!stage ? " is-on" : "")} onClick={() => setStage("")}>Everyone <span className="ifilter-n">{clients.length}</span></button>
        <button type="button" aria-pressed={stage === "new"} className={"ifilter" + (stage === "new" ? " is-on" : "")} onClick={() => setStage(stage === "new" ? "" : "new")}>New <span className="ifilter-n">{stageCounts.new || 0}</span></button>
        <span className="ifilter-sep" aria-hidden="true" />
        <button type="button" aria-pressed={order === "name"} className={"ifilter" + (order === "name" ? " is-on" : "")} onClick={() => setOrder("name")}>A to Z</button>
        <button type="button" aria-pressed={order === "email"} className={"ifilter" + (order === "email" ? " is-on" : "")} onClick={() => setOrder("email")}>By email</button>
      </div>
      {!emailReady && <p className="inbox-hint">Email sending isn&apos;t switched on yet — add <code>RESEND_API_KEY</code> in Vercel → Settings → Environment Variables, redeploy, and the email buttons light up. Everything else here works now.</p>}
      {flash && <p className="clients-flash">{flash}</p>}
      {error && <p className="cform-error" style={{ whiteSpace: "pre-wrap" }}>{error}</p>}

      {adding && (
        <form className="clients-add" onSubmit={add}>
          <input placeholder="Name" required={!draft.email} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <input placeholder="Email (optional)" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
          <input placeholder="Phone (optional)" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} />
          <button type="submit" className="abtn">Add</button>
        </form>
      )}

      {composer && (
        <form className="clients-compose" onSubmit={broadcast}>
          <div className="kick-sm">To: {checkedIds.length ? `${checkedIds.length} checked` : "everyone on the roster"} — {audience.send} {audience.send === 1 ? "person" : "people"} will get it{audience.unsubscribed ? ` (${audience.unsubscribed} unsubscribed, left out)` : ""} · write {"{name}"} for their first name</div>
          <input placeholder="Subject" required value={subject} onChange={(e) => setSubject(e.target.value)} />
          <textarea rows={8} required placeholder={"Hi {name},\n\n…"} value={message} onChange={(e) => setMessage(e.target.value)} />
          <div className="gcard-actions">
            <button type="submit" className="abtn" disabled={sending}>{sending ? "Sending…" : "Send"}</button>
            <button type="button" className="abtn abtn-ghost" onClick={() => setComposer(false)}>Cancel</button>
          </div>
        </form>
      )}

      {shown.length === 0 && <p className="portal-empty">{clients.length ? "Nothing matches that filter." : "No clients yet — they're added automatically when you create a gallery, or add one above."}</p>}

      <ul className="clients-list">
        {shown.map((c) => {
          const key = c.id || `lead-${c.email}`;
          const body = (
            <>
            <strong>{c.name || (isNoEmail(c.email) ? "Unnamed" : c.email)} <span className={`itag stage-${c.stage}`}>{STAGE_LABEL[c.stage]}</span>{c.type && <span className="itag">{TYPE_LABEL[c.type]}</span>}{c.walkin && <span className="itag">Walk-in</span>}{c.gifted && <span className="itag">Gifted</span>}</strong>
            <span className="gcard-meta">{isNoEmail(c.email) ? "no email yet" : c.email}{c.phone ? ` · ${c.phone}` : ""}</span>
            <span className="gcard-meta">
              {c.lead ? `Inquired ${fmt(c.created_at)} · not on the roster yet` : null}
              {!c.lead && <>{c.galleries.length} {c.galleries.length === 1 ? "gallery" : "galleries"}</>}
              {!c.lead && " · "}{!c.lead && (c.account ? (c.account.lastSignIn ? `logs in · last ${fmt(c.account.lastSignIn)}` : "has a login · never signed in") : "no login yet — share link only")}
              {c.email_opt_out && <> · <em>unsubscribed</em></>}
            </span>
            </>
          );
          return (
            <li key={key} className={"client" + (c.lead ? " is-lead" : "")}>
              <div className="client-row">
                {c.lead ? <span className="client-leaddot" title="Inquired — not on the roster yet" /> : <input type="checkbox" checked={!!checked[c.id]} onChange={(e) => setChecked({ ...checked, [c.id]: e.target.checked })} aria-label={`Select ${isNoEmail(c.email) ? c.name || "client" : c.email}`} />}
                {/* The whole row goes to the profile (2026-11-30, Brandon: "I just want to be
                    able to click the button and have me get sent to that client's profile").
                    No quick Email / Text / Profile buttons, and nothing unfolds here. */}
                {c.lead
                  ? <button type="button" className="client-main" onClick={() => openLead(c)}>
                    {body}
                  </button>
                  : <Link className="client-main" href={`/portal/admin/clients/${c.id}`}>
                    {body}
                  </Link>}
                {c.email_opt_out && !c.lead && <button type="button" className="achip" onClick={() => resubscribe(c)}>Re-subscribe</button>}
              </div>

            </li>
          );
        })}
      </ul>
    </div>
  );
}
