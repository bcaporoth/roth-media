import PortalLogin from "../../components/PortalLogin";
import Link from "next/link";
import { redirect } from "next/navigation";
import PortalNav from "../../components/PortalNav";
import { PortalLobby, PortalNotice, PortalBusinessHome } from "../../components/PortalViews";
import { createSupabaseServer, portalConfigured } from "../../lib/supabase";
import { ADMIN_EMAIL } from "../../lib/supabase-admin";
import { r2Configured, signedUrl, photoKey } from "../../lib/r2";
import { adminConfigured, supabaseAdmin } from "../../lib/supabase-admin";
import { ESSENTIALS, completeness } from "../../lib/brand";
import { loadBrand, ensureBrand } from "../../lib/brand-server";
import { loadPublishedPlan } from "../../lib/content-plan-server";
import { listDays } from "../../lib/scripts-server";
import { clientAddresses } from "../../lib/client-addresses";
import { unreadFor } from "../../lib/notes-server";
import { publishedMonths } from "../../lib/months-server";
import { normHex } from "../../lib/brand-color";
import { latestBrief, welcomeOf, briefsByType, TYPE_LABEL } from "../../lib/intake";
import { loadWalkin, giftLink } from "../../lib/walkin";
import { loadPortalAgreements } from "../../lib/portal-agreements";
import { getQuoteSettings } from "../../lib/quotes-server";
import { referralCodeFor } from "../../lib/referrals";
import { referralLink, referralPitch } from "../../lib/referral-rules";
import { musicLinkFor } from "../../lib/music-server";
import { cleanWebsiteLink } from "../../lib/website-link";
import { cleanSafelist } from "../../lib/safelist";
import { loadPlans } from "../../lib/plan-status";
import "../theme/walkin.css";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Client Portal",
  description: "Your galleries, downloads, and account with Roth Media.",
  robots: { index: false },
};

const money = (cents) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

const dateFmt = (d) =>
  new Date(d).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });

async function getClientData(asId = "") {
  let supabase = await createSupabaseServer();
  let {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { user: null };

  // "See what she sees" (2026-12-04, Brandon: "allow me and only me to see
  // the client view with the touch of a button"). /portal?as=<client id>
  // shows that client's home. Only when the person really signed in is
  // Brandon; for anyone else the ?as= is ignored. Looking only: nothing is
  // saved or marked as read on the client's behalf.
  let preview = null;
  if (asId && adminConfigured && user.email?.toLowerCase() === ADMIN_EMAIL && /^[0-9a-f-]{36}$/i.test(asId)) {
    const db = supabaseAdmin();
    const { data: who } = await db.from("clients").select("id, name, email").eq("id", asId).maybeSingle();
    if (who?.email) {
      supabase = db;
      user = { ...user, email: who.email };
      preview = { id: who.id, name: who.name || "" };
    }
  }

  const { data: client } = await supabase
    .from("clients")
    .select("id, name, email")
    .eq("email", user.email)
    .maybeSingle();

  if (!client) return { user, client: null };

  // No phone on file → the home shows "+ Add your phone number" under their
  // name (2026-12-04, Brandon pointing at his own "+ Add their number":
  // "make sure on the client side this is there so they can also fill it out
  // if necessary"). The box itself is Settings → Your details.
  if (adminConfigured) {
    try {
      const { data: ph, error: phErr } = await supabaseAdmin().from("clients").select("phone").eq("id", client.id).maybeSingle();
      if (!phErr) client.needPhone = !String(ph?.phone || "").trim();
    } catch {}
    // Their website, when Brandon has put one on their page: the home shows
    // a "View your website" button (lib/website-link.js).
    try {
      const { data: ws, error: wsErr } = await supabaseAdmin().from("clients").select("website:inspo->>website").eq("id", client.id).maybeSingle();
      if (!wsErr) client.website = cleanWebsiteLink(ws?.website);
    } catch {}
    // Their pages on Brandon's Epidemic safe list: the "Where do you post?"
    // card, where they add their own (lib/safelist.js, components/ProfilesAsk.js).
    try {
      const { data: sl, error: slErr } = await supabaseAdmin().from("clients").select("safelist:inspo->safelist").eq("id", client.id).maybeSingle();
      if (!slErr) client.profiles = cleanSafelist(sl?.safelist).map(({ url, platform, on_at, by }) => ({ url, platform, on: Boolean(on_at), mine: by === "client" }));
    } catch {}
    // Their Epidemic Sound invite link, when Brandon has put one on their
    // page: the home shows a "Clear my video" button (lib/music-link.js).
    client.musicLink = await musicLinkFor(supabaseAdmin(), client.id, new Date(), { shared: false }); // their own link; the shared one joins below, only when they have a film
  }

  // A brand palette makes them a business client: they get the business
  // home. Quietly absent until supabase/brand.sql has run.
  const isAdmin = user.email?.toLowerCase() === ADMIN_EMAIL;
  // A business sign-up (welcome form) gets their brand page on first visit,
  // even if they signed up before that was automatic (2026-11-08).
  const brandLoad =
    adminConfigured && !isAdmin
      ? (async () => {
          const db = supabaseAdmin();
          let b = await loadBrand(db, client.id).catch(() => null);
          if (b?.ready && !b.palette && !preview) {
            const { data: w } = await db.from("submissions").select("utm").eq("kind", "welcome").eq("email", user.email.toLowerCase()).limit(1).maybeSingle();
            if ((w?.utm?.services || []).includes("business")) {
              await ensureBrand(db, { id: client.id, name: client.name || "", email: user.email }).catch(() => {});
              b = await loadBrand(db, client.id).catch(() => b);
            }
          }
          return b;
        })()
      : Promise.resolve(null);

  const [{ data: galleries }, { data: payments }, { data: hosted }] =
    await Promise.all([
      supabase
        .from("gallery_links")
        .select("id, title, url, note")
        .eq("client_id", client.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("payments")
        .select("id, amount_cents, paid_on, note")
        .eq("client_id", client.id)
        .order("paid_on", { ascending: false }),
      r2Configured
        ? supabase
            .from("galleries")
            .select("id, title, event_date, cover_filename, media_count, created_at")
            .eq("client_id", client.id)
            .order("created_at", { ascending: false })
        : Promise.resolve({ data: [] }),
    ]);

  // Albums shared with this client by someone else (spouse's wedding, etc).
  let shared = [];
  if (r2Configured) {
    try {
      const { data: m } = await supabase.from("gallery_members").select("gallery_id").eq("client_id", client.id);
      const ids = (m || []).map((x) => x.gallery_id).filter((id) => !(hosted || []).some((g) => g.id === id));
      if (ids.length) {
        const { data: extra } = await supabase
          .from("galleries")
          .select("id, title, event_date, cover_filename, media_count, created_at")
          .in("id", ids)
          .order("created_at", { ascending: false });
        shared = (extra || []).map((g) => ({ ...g, shared: true }));
      }
    } catch {}
  }

  const b = await brandLoad;
  const palette = b?.ready && b.palette ? { ...b.palette, assets: b.assets || [] } : null;

  // The first album is shown as a large poster, so it also gets the
  // web-size cover (layered over the thumb, which stays the fallback).
  // Business clients see everything strictly newest first, shared albums
  // included; wedding clients keep their own albums ahead of shared ones.
  const all = [...(hosted || []), ...shared];
  if (palette) all.sort((x, y) => String(y.created_at || "").localeCompare(String(x.created_at || "")));
  const hostedGalleries = await Promise.all(
    all.map(async (g, i) => ({
      ...g,
      coverUrl: g.cover_filename
        ? await signedUrl(photoKey(g.id, "thumb", g.cover_filename)).catch(
            () => null
          )
        : null,
      posterUrl:
        i === 0 && g.cover_filename
          ? await signedUrl(photoKey(g.id, "web", g.cover_filename)).catch(
              () => null
            )
          : null,
    }))
  );

  // A film in any of their galleries: the "Clear the music" card shows on
  // their home even before Brandon has put an invite link on their page.
  if (adminConfigured && all.length) {
    try {
      const { count } = await supabaseAdmin().from("media").select("id", { count: "exact", head: true }).eq("kind", "video").in("gallery_id", all.map((g) => g.id));
      client.hasFilm = (count || 0) > 0;
      if (client.hasFilm && !client.musicLink) client.musicLink = await musicLinkFor(supabaseAdmin(), null);
    } catch {}
  }

  return {
    user,
    client,
    galleries: galleries || [],
    payments: payments || [],
    hostedGalleries,
    palette,
    preview,
  };
}

// What the business home's brand card shows: Essentials progress, the next
// one to fill in, and their confirmed logo / colors / vibe words (never the
// colors Brandon only suggested).
function brandSummary(palette) {
  const data = palette.data || {};
  const c = completeness(data, palette.assets);
  const logo = palette.assets.find((a) => a.kind === "logo" && /^image\//.test(a.mime || "") && a.url);
  return {
    done: c.essentials.done,
    of: c.essentials.of || ESSENTIALS.length,
    next: c.essentials.missing.slice(0, 1).map((m) => m.label),
    colors: (Array.isArray(data.visual?.colors) ? data.visual.colors : []).filter((x) => normHex(x?.hex)).slice(0, 6),
    logo: logo ? logo.url : null,
    words: Array.isArray(data.vibe?.words) ? data.vibe.words.slice(0, 5) : [],
  };
}

// Only portal paths may be a destination (the "it's ready" email and the
// gallery page's sign-in bounce use this).
const safeNext = (v) => (/^\/portal(\/[\w-]+)*\/?$/.test(String(v || "")) ? String(v) : "");

export default async function PortalPage({ searchParams }) {
  const sp = await searchParams;
  const next = safeNext(sp?.next);
  // Brandon's portal is the Studio: signing in lands there, not on the
  // client gallery home. ?galleries=1 still opens this page by link (the
  // top bar's Galleries word that pointed here came off 2026-12-04).
  const wantGalleries = sp?.galleries === "1";
  if (!portalConfigured) {
    return (
      <PortalLobby
        title="Almost ready."
        lede={
          <>
            The client portal is being set up. In the meantime, call or text me
            at <a href="tel:+18455494425">845-549-4425</a> for anything you
            need.
          </>
        }
      />
    );
  }

  const { user, client, galleries, payments, hostedGalleries, palette, preview } =
    await getClientData(typeof sp?.as === "string" ? sp.as : "");
  // While Brandon looks at a client's home, links that stay on it keep the ?as=.
  const asId = preview ? preview.id : "";
  const keepAs = (items) => { if (asId) items.forEach((t) => { if (t.href?.startsWith("/portal?")) t.href = t.href.replace("/portal?", `/portal?as=${asId}&`); }); return items; };

  if (user && next) redirect(next);
  if (user && !wantGalleries && adminConfigured && user.email?.toLowerCase() === ADMIN_EMAIL) redirect("/portal/admin");
  // Staff (not a client, not Brandon) → their projects.
  if (user && !client && adminConfigured) {
    const { data: staff } = await supabaseAdmin().from("staff").select("id").eq("email", user.email.toLowerCase()).eq("active", true).maybeSingle().then((r) => r, () => ({ data: null }));
    if (staff) redirect("/portal/crew");
  }

  if (!user) {
    return (
      <PortalLobby
        title="Welcome back."
        lede="Sign in with your email and password to see your galleries, downloads, and account. First time? One quick email sets you up."
      >
        <PortalLogin />
      </PortalLobby>
    );
  }

  if (!client) {
    return (
      <PortalNotice
        nav={
          <PortalNav
            email={user.email}
            isAdmin={user.email?.toLowerCase() === ADMIN_EMAIL}
            active="galleries"
          />
        }
        title={<>Hi — I don&apos;t have your account set up yet.</>}
      >
        You&apos;re signed in as {user.email}, but I haven&apos;t linked that
        email to a client account. Text me at{" "}
        <a href="tel:+18455494425">845-549-4425</a> and I&apos;ll fix it in two
        minutes.
      </PortalNotice>
    );
  }

  const total = payments.reduce((sum, p) => sum + p.amount_cents, 0);
  // Projects (a documentary, say) this client is on → one nav link each.
  const { data: myProjects } = adminConfigured ? await supabaseAdmin().from("projects").select("id, title").eq("client_id", client.id).then((r) => r, () => ({ data: [] })) : { data: [] };
  const projectLinks = (myProjects || []).length ? (myProjects || []).map((pr) => <li key={pr.id} className="pnav-tab"><Link className="pnav-link" href={`/portal/projects/${pr.id}`} title="Where the film is and what we need from you">Your project</Link></li>) : null;

  const isAdmin = user.email?.toLowerCase() === ADMIN_EMAIL;

  // Their brief (latest intake row) — shown as a card so they can keep it current.
  let brief = null;
  let welcome = null; // step 1 of the brief (the welcome form), or null
  let missing = []; // services they picked that still have no details
  let known = false; // Brandon did the intake with them in person (discovery row)
  let place = ""; // their newest address (brief answers) → new shoot days start there
  if (adminConfigured && !isAdmin) {
    try {
      const { data } = await supabaseAdmin().from("submissions").select("id, created_at, updated_at, kind, fields, utm").in("kind", ["intake", "welcome", "addresses", "discovery"]).eq("email", user.email.toLowerCase()).order("created_at", { ascending: false }).limit(20);
      const b = latestBrief(data || []);
      brief = b ? { id: b.id, when: new Date(b.updated_at).toLocaleDateString("en-US", { month: "long", day: "numeric" }) } : false;
      welcome = welcomeOf(data || []);
      // Brandon filled in "Get to know them" with them in person → don't ask again.
      known = (data || []).some((r) => r.kind === "discovery");
      const have = briefsByType(data || []);
      missing = (welcome?.services || []).filter((t) => !have[t] && !(t === "business" && palette));
      place = clientAddresses({ subs: data || [] })[0]?.address || "";
    } catch { brief = null; }
  }

  // What's next — the strip at the top of either home.
  const todo = [];
  let formTodo = null;
  if (adminConfigured && !isAdmin) {
    const unread = await unreadFor(supabaseAdmin(), client.id, "client").catch(() => 0);
    if (unread) todo.push({ who: "brandon", text: `${unread} new message${unread === 1 ? "" : "s"} from Brandon`, href: "/portal/chat" });
    if (!welcome && brief === false && !known) formTodo = { who: "you", text: "Start here: tell me about you and what you're after (about 3 minutes)", href: "/portal/brief" };
    else if (missing.length) formTodo = { who: "you", text: `Fill in your ${TYPE_LABEL[missing[0]].toLowerCase()} details${missing.length > 1 ? ` (${missing.length} left)` : ""}`, href: `/portal/brief?type=${missing[0]}` };
    // A business client finds this in their Forms tab (with a number on the
    // tab) so the top of their home stays for paying and their galleries.
  }

  // Business client (Brandon has opened a brand palette for them): their
  // content and their brand on one page.
  if (palette) {
    const plan = adminConfigured ? await loadPublishedPlan(supabaseAdmin(), client.id) : null;
    const days = adminConfigured ? await listDays(supabaseAdmin(), client.id, { forClient: true }).catch(() => null) : null;
    const months = adminConfigured ? await publishedMonths(supabaseAdmin(), client.id).catch(() => []) : [];
    // The menu tab: Brandon's hourly rate and price list, the same ones the quote builder uses.
    const menu = adminConfigured ? await getQuoteSettings(supabaseAdmin()).then((q) => ({ rate: q.rate, blocks: q.blocks }), () => null) : null;
    const unpaid = months.find((m) => !m.paid_at && m.pay_url && m.price_cents > 0);
    if (unpaid) todo.push({ who: "you", text: `${unpaid.label} content — pay link ready`, href: "/portal?tab=gallery#months" });
    // Walk-ins (lib/walkin.js): their gift card and the one to pass on.
    let gifts = null;
    if (adminConfigured && !isAdmin) {
      const w = await loadWalkin(supabaseAdmin(), user.email);
      if (w?.utm?.gift?.amount > 0) {
        const code = await referralCodeFor(supabaseAdmin(), user.email);
        const pitch = referralPitch("business");
        gifts = {
          amount: Number(w.utm.gift.amount),
          used: w.utm.gift.usedAt ? new Date(w.utm.gift.usedAt).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : "",
          from: w.utm.gift.from ? [w.utm.gift.fromName, w.utm.gift.fromBusiness].filter(Boolean).join(" at ") : "",
          // Same words as the referral program; the link lands on "You've been gifted".
          friend: code ? { code, link: giftLink(code), kick: pitch.kick, title: pitch.title, body: pitch.body, button: pitch.button, sms: pitch.text(code).replace(referralLink(code, "business"), giftLink(code)) } : null,
        };
      }
    }
    if (gifts && !gifts.used) todo.unshift({ who: "you", text: `You have a $${gifts.amount} gift card, and one to give a friend`, href: "/portal?tab=gifts#gifts" });
    // Agreements tab: what they need to sign, and what they already signed.
    const agreements = adminConfigured && !isAdmin ? await loadPortalAgreements(supabaseAdmin(), user.email).catch(() => []) : [];
    // Their monthly plan, live from Stripe: the "Your plan" card (lib/plan-status.js).
    const plans = adminConfigured && !isAdmin ? await loadPlans(supabaseAdmin(), user.email).catch(() => []) : [];
    // Anything waiting to be signed or paid is a Pay card at the top of the
    // home now (PortalViews PayCards), not a line in this strip.
    // The brand page is in the menu; the home no longer nags about it (2026-11-24).
    const todayStr = new Date().toISOString().slice(0, 10);
    const upcoming = (days || []).filter((d) => d.date && d.date >= todayStr).sort((a, c) => a.date.localeCompare(c.date))[0];
    // Plan Your Shoot (lib/scripts.js SHOOT_PLAN): the first thing on a new
    // business project. Sits right under anything waiting to be signed or paid.
    const toPlan = (days || []).filter((d) => d.needs_plan && (!d.date || d.date >= todayStr)).sort((a, c) => (a.date || "9999").localeCompare(c.date || "9999"))[0];
    if (toPlan) todo.splice(0, 0, { who: "you", text: `Plan your shoot: a few questions about ${toPlan.title}`, href: `/portal/days/${toPlan.id}#plan` });
    if (upcoming) todo.push({ who: "soon", text: `${upcoming.title} — ${new Date(upcoming.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}${upcoming.scripts ? ` · ${upcoming.scripts} script${upcoming.scripts === 1 ? "" : "s"} to read` : ""}`, href: `/portal/days/${upcoming.id}` });
    return (
      <PortalBusinessHome
        nav={<PortalNav email={user.email} active={["menu", "plans"].includes(sp?.tab) ? "shop" : sp?.tab === "shoots" ? "days" : "galleries"} brand extra={projectLinks} asId={asId} />}
        preview={preview}
        needPhone={Boolean(client.needPhone)}
        musicLink={client.musicLink || ""}
        website={client.website || ""}
        profiles={client.profiles || null}
        hasFilm={Boolean(client.hasFilm)}
        plans={plans}
        name={palette.data?.business?.name || client.name}
        hostedGalleries={hostedGalleries || []}
        galleries={galleries}
        payments={payments}
        total={total}
        money={money}
        dateFmt={dateFmt}
        brand={brandSummary(palette)}
        brief={brief || false}
        plan={plan}
        days={days || []}
        months={months}
        gifts={gifts}
        agreements={agreements}
        menu={menu}
        formTodo={formTodo}
        tab={typeof sp?.tab === "string" ? sp.tab : "gallery"}
        next={keepAs(todo)}
        clientName={client.name || ""}
        clientId={client.id}
        place={place}
      />
    );
  }

  // Everyone else (weddings, portraits, a brand-new sign-up) gets the same
  // home: Pay cards, then the buttons across the top (2026-12-04, Brandon:
  // "update the other clients so that everyone is very similar").
  const agreements = adminConfigured && !isAdmin ? await loadPortalAgreements(supabaseAdmin(), user.email).catch(() => []) : [];
    // Their monthly plan, live from Stripe: the "Your plan" card (lib/plan-status.js).
    const plans = adminConfigured && !isAdmin ? await loadPlans(supabaseAdmin(), user.email).catch(() => []) : [];

  // Their shoot days (the scripts): the Projects button shows once there is one.
  const personalDays = adminConfigured && !isAdmin ? await listDays(supabaseAdmin(), client.id, { forClient: true }).catch(() => null) : null;

  // No name yet (a brand-new sign-up) → "Hi, there." — never "Hi, There."
  const first = (client.name || "").trim().split(/\s+/)[0];
  const firstName = first ? first.charAt(0).toUpperCase() + first.slice(1) : "there";

  return (
    <PortalBusinessHome
      nav={<PortalNav email={user.email} isAdmin={isAdmin && !asId} active="galleries" extra={projectLinks} asId={asId} />}
      preview={preview}
      needPhone={Boolean(client.needPhone)}
      musicLink={client.musicLink || ""}
        website={client.website || ""}
        profiles={client.profiles || null}
        hasFilm={Boolean(client.hasFilm)}
        plans={plans}
      kick="Client Portal"
      name={`Hi, ${firstName}.`}
      hostedGalleries={hostedGalleries || []}
      galleries={galleries}
      payments={payments}
      total={total}
      money={money}
      dateFmt={dateFmt}
      brief={brief || false}
      days={personalDays || []}
      agreements={agreements}
      formTodo={formTodo}
      tab={typeof sp?.tab === "string" ? sp.tab : "gallery"}
      next={keepAs(todo)}
      clientName={client.name || ""}
      clientId={client.id}
      place={place}
    />
  );
}
