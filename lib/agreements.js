// Agreements Brandon sends one client at a time — Studio → Payments → "Send
// an agreement" makes a private /sign/<token> link; the client reads, types
// their name, and pays by Stripe on the same page. The exact text is stored
// on the row when they sign, so editing these later never changes what
// anyone already agreed to. TEMPLATES, not legal advice: have a NY/PA
// attorney read them once, then bump TEXT_VERSION.

export const TEXT_VERSION = "2026-12-24";

import { PLANS, planById } from "./plans";

// Proposals (Content Day + website upkeep) are good for 30 days from when the
// link is made. Unsigned after that, the price and date come off the table:
// the sign page says so, the API refuses, Studio shows "Expired". Signed,
// paid, voided, and plain invoices (already-agreed work) never expire.
export const OFFER_DAYS = 30; // Brandon, 2026-12-23; was 10
export function offerExpiry(row) {
  if (!row || row.kind === "invoice" || row.kind === "general" || row.status !== "sent" || !row.created_at) return null;
  return new Date(new Date(row.created_at).getTime() + OFFER_DAYS * 86400000);
}
export const offerExpired = (row, now = Date.now()) => { const d = offerExpiry(row); return !!d && d.getTime() < now; };
export const offerDaysLeft = (row, now = Date.now()) => { const d = offerExpiry(row); return d ? Math.max(0, Math.ceil((d.getTime() - now) / 86400000)) : null; };
export const offerDate = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "America/New_York" });
// Every website build carries its upkeep (2026-12-24, Brandon: "the website
// comes with the 50.00 recurring attached to it already"). Paid by card, it
// starts by itself this many days later, same card (lib/booking.js).
export const UPKEEP = 50; // dollars a month
export const UPKEEP_AFTER = 30; // days
export const CANCEL_FEE = 100; // dollars kept when a client cancels a proposal job early
export const COMPANY = "Roth Ventures NY LLC";
export const BRAND = "Roth Media";

export const AGREEMENT_KINDS = {
  // The one every client signs once (2026-12-11, Brandon: "What is the direct
  // path to make sure that all my clients sign something with me?"). No
  // amount, no payment: read, type your name, done. It never expires. Every
  // clause is lifted from the Content Day agreement below, minus the price
  // and the date, so it says nothing the others don't.
  general: {
    label: "Working agreement",
    title: "Working Agreement",
    short: "The one every client signs once. No price on it and nothing to pay: how we work, who owns what, how they can use it, and the release.",
    button: "Sign",
  },
  // Monthly social media management (lib/plans.js, 2026-11-23): signed once,
  // then Stripe charges their card every month by itself (api/sign opens a
  // subscription checkout). They update the card or stop at /billing.
  plan: {
    label: "Monthly plan",
    title: "Monthly Social Media Agreement",
    short: "Tier 1, 2 or 3. They sign once and pay the first month; after that Stripe charges their card automatically every month. Month to month.",
    button: "Sign and start",
  },
  upkeep: {
    label: "Website upkeep",
    title: "Website Upkeep Agreement",
    short: "One round of updates a month, clear requests in writing, custom monthly amount. New landing pages are quoted separately.",
    button: "Sign and pay",
  },
  shoot: {
    label: "Content Day",
    title: "Content Day Agreement",
    short: "One shoot at their place — what they get, when it's due, how they can use it (licensed), and the release. Sign and pay the package on one page.",
    button: "Sign and pay",
  },
  // What a client signs inside a proposal (/q/<token>, 2026-12-22). There is no
  // money on this row: the bill is its own row (kind "invoice"), so a check
  // can be marked paid without touching what they signed.
  job: {
    label: "Project agreement",
    title: "Project Agreement",
    short: "Signed inside a proposal. The bill is separate.",
    button: "Sign",
  },
  invoice: {
    label: "Custom invoice",
    title: "Invoice",
    short: "A one-off amount for work you already agreed on — no new terms, just pay.",
    button: "Pay",
  },
};

// The upkeep a website build started (lib/booking.js) is a monthly plan with
// its own name.
export const UPKEEP_NOTE = "Website upkeep";
export const isUpkeepPlan = (row) => row?.kind === "plan" && String(row.note || "").startsWith(UPKEEP_NOTE);
export const paperTitle = (row) => (isUpkeepPlan(row) ? UPKEEP_NOTE : AGREEMENT_KINDS[row?.kind]?.title || "Agreement");

// Kinds that are only a signature: nothing is ever owed on them.
// Not sent any more (2026-12-22, Brandon: three agreements, "whittle down").
// One-time work is signed inside a proposal (the "job" text). These two stay
// here so links already out and signed copies keep opening.
export const RETIRED_KINDS = ["general", "shoot"];

export const SIGN_ONLY = ["general", "job"];
export const signOnly = (kind) => SIGN_ONLY.includes(kind);

export const money = (cents) => `$${(Number(cents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: Number(cents) % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

// Plain text with "## " headings and "- " bullets; AgreementText renders it.
export function agreementText(kind, v = {}) {
  const client = v.business ? `${v.business}${v.client_name ? ` (${v.client_name})` : ""}` : v.client_name || "the client named on this page";
  const site = v.site_url ? ` at ${v.site_url}` : "";
  const amt = money(v.amount_cents);
  const period = v.period ? ` for ${v.period}` : "";
  if (kind === "plan") return planText(v, client);
  // A proposal for a website and nothing else has no shoot in it (lib/quotes.js siteKind).
  if (kind === "shoot" && v.site === "only") return websiteText(v, client);
  if (kind === "general") {
    return `## Who this is between
This agreement is between ${COMPANY}, doing business as ${BRAND} ("Roth Media", "I", "me"), and ${client} ("you"). It covers the photo, video, website and ads work I do for you, and starts the day you sign it. There is no price on this page and nothing to pay here. Plain English on purpose. If anything is unclear, just ask.

## How this fits with quotes and bills
- Each job has its own quote or bill. That is where the price, the date and the list of what you get live.
- This agreement is the ground rules under all of them. If a quote or a job's own agreement says something different, that one wins for that job.

## What we expect from each other
- From you: everything I need to do the work, before the shoot day. That means the details I ask for, like who will be on camera, how I get into the space, your logo, and anything else you want used.
- From me: your finished content within two (2) weeks of the shoot. It is often back sooner.
- Need it faster? You can add rush delivery for an extra fee. Ask before the shoot.

## What you get
- What you get on each job is listed on that job's quote or bill.
- Everything is sized for Instagram, Facebook, TikTok and your website, delivered to your own client account at rothmediaco.com.
- One (1) round of revisions is included; after that, extra rounds are quoted.
- Raw, unedited footage and photos are not included unless you added them to your package.

## Shoot days
- Before the day, we'll agree on what to push (products, offers, events), who's on camera, and a rough shot list. Have the people and the space ready at the start time and the day runs smooth.
- If weather or an emergency on either side forces a move, we reschedule to the next open date at no charge.

## Paying
- You pay online by card, Apple Pay or Google Pay through Stripe, from the quote or bill for that job; you get a receipt by email.
- Payment is due before the shoot unless the quote says otherwise, and a date isn't locked until it's paid.
- Balances unpaid after 14 days carry a 1% per month late fee, per the standard terms at rothmediaco.com/terms.

## Who owns what, and how you can use it
- I own the copyright in everything I shoot and edit. That's standard for photographers and videographers, and it's what lets me keep the work in my portfolio.
- Once a job is paid in full, I grant you a perpetual, worldwide, non-exclusive, royalty-free license to use the delivered photos and videos to promote your business: your social media, website, paid ads, email, print, signage, menus, listings, and the like. No expiration, no per-use fees.
- The license covers your business and the people who run it (including an agency or employee posting on your behalf). It doesn't cover selling the files, licensing them to someone else, entering them in contests as your own work, or using them for a business other than the one named here. Ask first and the answer is usually yes.
- You can crop, trim and add captions or your logo. Please don't re-edit the work in a way that misrepresents what happened, and don't strip my credit from a file's metadata. A tag or credit when you post is appreciated but not required.
- Anything you give me to use (your logo, menus, music you've licensed, product shots) stays yours; you confirm you have the right to use it.

## Appearances and release
- You give me permission to film and photograph your business (the name, the storefront, the inside, the products and the work) and to use what I make in my own portfolio, website, social media and advertising. If you'd rather I didn't show a particular piece, tell me in writing and I'll pull it.
- You're responsible for making sure anyone you put on camera (you, staff, friends, customers) is okay being filmed and used this way. I'll bring a one-line release for anyone who wants to sign it; for anyone under 18, a parent or guardian signs.
- Music in your reels is licensed for social-platform use through the platforms themselves. If you want a reel for broadcast or paid placement outside those platforms, I'll swap in a track licensed for that, usually for a small fee.

## The fine print
- Your gallery stays online for twelve (12) months after delivery. Download everything in that window. Your copy is the copy.
- Cameras, cards and drives can fail. If something is lost before delivery through no fault of yours, I'll reshoot at no charge or refund the affected part; that's the limit of what I can owe, and my total liability under this agreement is capped at the amount you paid for that job.
- Either of us can end this agreement in writing (a text counts). Work already paid for is still delivered, and your license to use delivered work doesn't end.
- New York law applies, and in the unlikely event something can't be worked out between us, it goes to the courts of Tioga County, New York. The standard terms at rothmediaco.com/terms apply where this agreement is silent.
- Typing your name below and checking the box counts as your signature, just like ink. Thank you for trusting me with your business.`;
  }
  if (kind === "shoot") {
    const when = v.period ? v.period : "a date we set together";
    const where = v.business ? `at ${v.business}` : "at your place of business";
    const pkg = v.note ? v.note : "the package you picked on the call — the reels and photos listed in your quote";
    // A quote (lib/quotes.js): exactly the lines of the option they picked.
    const got = Array.isArray(v.lines) && v.lines.length
      ? v.lines.map((l) => `- ${l}`).join("\n")
      : `- ${pkg}\n- The Pinned Three, always: the first three posts on your Instagram, made to stay pinned at the top — (1) who you are, what you do, where you are and why; (2) why people trust you; (3) how someone takes the next step — book, order, call or walk in. Every business I shoot gets these; they're the front door to everything else you post.`;
    // Ads (Brandon, 2026-11-23): the client pays Facebook for the ad budget directly.
    const adsLine = Array.isArray(v.lines) && v.lines.some((l) => /\bads\b/i.test(l))
      ? "- The ad budget itself is paid by you, straight to Facebook (Meta), on your own card. It is separate from this price; my fee covers making and running the ads.\n"
      : "";
    // 2026-12-04, Brandon: "Whenever I send this stuff, it'll always send my
    // expectations for my client. They'll always supply me with all of the
    // necessary information that I need... there's always a 2-week
    // expectation time... they can expect their work sooner than that. They
    // can pay for expedited delivery if they would like."
    const rush = Array.isArray(v.lines) && v.lines.some((l) => /\brush\b/i.test(l));
    const expect = `## What we expect from each other
- From you: everything I need to do the work, before the shoot day. That means the details I ask for, like who will be on camera, how I get into the space, your logo, and anything else you want used.
- From me: ${rush ? "you added rush delivery, so your finished content is back within one (1) week of the shoot." : "your finished content within two (2) weeks of the shoot. It is often back sooner."}${rush ? "" : "\n- Need it faster? You can add rush delivery for an extra fee. Ask before the shoot."}`;
    return `## Who this is between
This agreement is between ${COMPANY}, doing business as ${BRAND} ("Roth Media", "I", "me"), and ${client} ("you"). ${v.proposal ? `It covers the work listed under "What you get"${v.period ? `, on ${when}` : ", on a date we set together"},` : `It covers one Content Day shoot ${where} on ${when},`} and starts the day you sign it. This proposal — the price and the date — is good for ${OFFER_DAYS} days from when I sent it; unsigned after that, it's off the table and we start fresh. Plain English on purpose — if anything is unclear, just ask.

${expect}

## What you get
${got}
- Everything is sized for Instagram, Facebook, TikTok and your website, delivered to your own client account at rothmediaco.com — a year of access, unlimited downloads.
- One (1) round of revisions is included; after that, extra rounds are quoted.
- Raw, unedited footage and photos are not included unless you added them to your package.
${v.site === "with" ? `
## Your website
${SITE_TERMS}
- The website has its own timing, separate from the shoot. We agree on it together.
` : ""}
## The shoot day
- Before the day, we'll agree on what to push (products, offers, events), who's on camera, and a rough shot list. Have the people and the space ready at the start time and the day runs smooth.
- If it's an event, send me the full schedule at least 48 hours before: setup times, the moments I can't miss (speeches, awards, reveals), anyone who needs extra coverage, and any areas where cameras aren't allowed.
- If weather or an emergency on either side forces a move, we reschedule to the next open date at no charge. You can reschedule once for any reason with at least seven (7) days' notice; inside seven days, or a second move, is a $150 rebooking fee.
${v.proposal ? `- An event can't always move. If I can't be there, I'll send another photographer or videographer of similar quality, or refund everything you paid for that event.
- If you cancel with at least seven (7) days' notice, I refund what you paid, minus $${CANCEL_FEE} for the held date. With fewer than seven days' notice, half the package amount is owed for the held date, and I refund anything you paid beyond that.` : "- If you cancel outright with fewer than seven (7) days' notice, half the package amount is owed for the held date."}

## Paying
- The package amount is ${amt}. ${v.proposal ? `Once you sign, your bill comes up right away. Pay it online by card, Apple Pay or Google Pay through Stripe, or by check made out to ${COMPANY}.` : "Pay online by card, Apple Pay or Google Pay through Stripe on this page; you get a receipt by email."} ${v.proposal ? "Payment is due when you sign, and the date isn't locked until it's paid. If you pay by check, the date locks when the check arrives." : "Payment is due before the shoot, and the date isn't locked until it's paid."}
- Add-ons we agree on after this (more reels, more photos, headshots, an extra hour) are invoiced separately before delivery.
${adsLine}
## Who owns what, and how you can use it
- I own the copyright in everything I shoot and edit — that's standard for photographers and videographers, and it's what lets me keep the work in my portfolio.
- Once paid in full, I grant you a perpetual, worldwide, non-exclusive, royalty-free license to use the delivered photos and videos to promote your business: your social media, website, paid ads, email, print, signage, menus, listings, and the like. No expiration, no per-use fees.
- The license covers your business and the people who run it (including an agency or employee posting on your behalf). It doesn't cover selling the files, licensing them to someone else, entering them in contests as your own work, or using them for a business other than the one named here — ask first and the answer is usually yes.
- You can crop, trim and add captions or your logo. Please don't re-edit the work in a way that misrepresents what happened, and don't strip my credit from a file's metadata. A tag or credit when you post is appreciated but not required.
- Anything you give me to use (your logo, menus, music you've licensed, product shots) stays yours; you confirm you have the right to use it.

## Appearances and release
- You give me permission to film and photograph your business — the name, the storefront, the inside, the products and the work — and to use what I make in my own portfolio, website, social media and advertising. If you'd rather I didn't show a particular piece, tell me in writing and I'll pull it.
- You're responsible for making sure anyone you put on camera (you, staff, friends, customers) is okay being filmed and used this way. I'll bring a one-line release for anyone who wants to sign it; for anyone under 18, a parent or guardian signs.
- Music in your reels is licensed for social-platform use through the platforms themselves. If you want a reel for broadcast or paid placement outside those platforms, I'll swap in a track licensed for that — usually a small fee.

## The fine print
- Your gallery stays online for twelve (12) months after delivery. Download everything in that window — your copy is the copy.
- After the twelve months, the gallery closes. Want it longer? $35 keeps it online for another year — ask any time, before or after it closes. If it has already closed and I still have a backup, bringing it back is $75. Backups aren't guaranteed after the twelve months. Your license to use the work doesn't end when the gallery does.
- Cameras, cards and drives can fail. If something is lost before delivery through no fault of yours, I'll reshoot at no charge or refund the affected part; that's the limit of what I can owe, and my total liability under this agreement is capped at the amount you paid.
- New York law applies, and in the unlikely event something can't be worked out between us, it goes to the courts of Tioga County, New York. The standard terms at rothmediaco.com/terms apply where this agreement is silent.
- Typing your name below and checking the box counts as your signature, just like ink. Thank you for trusting me with your business.`;
  }
  if (kind === "invoice") {
    return `## What this is
This is an invoice from ${COMPANY}, doing business as ${BRAND}, to ${client}${period}: ${amt}.
${v.note ? `\n## For\n${v.note}\n` : ""}
## Paying
- Pay online by card, Apple Pay or Google Pay through Stripe. You get a receipt by email.
- Payment is due on receipt. Balances unpaid after 14 days carry a 1% per month late fee, per the standard terms at rothmediaco.com/terms.
- Questions about the amount? Text Brandon before paying and it gets sorted.`;
  }
  return `## Who this is between
This agreement is between ${COMPANY}, doing business as ${BRAND} ("Roth Media", "I", "me"), and ${client} ("you"). It covers your website${site} and starts the day you sign it. This proposal is good for ${OFFER_DAYS} days from when I sent it; unsigned after that, it's off the table and we start fresh. It's written in plain English on purpose — if anything is unclear, just ask.

## What I do each month
- One (1) update session per calendar month. A session is one batch of changes you send me, done together.
- In a session I will: change text, hours, prices, menus and other information on existing pages; add photos or videos you send me or that I shot for you; change an existing landing page; and fix anything that isn't working.
- Also included, no session needed: keeping the site's platform, plugins and forms up to date, checking that pages load and links work, and checking with you before renewing or purchasing anything on your behalf.
- Turnaround is five (5) business days from the moment I have everything I need for a request. If something is time-sensitive, just say so and I'll let you know right away whether I can move faster.

## How to send me changes
- The easiest way is one message (text or email) per batch with what to change, which page it's on, and the final words, photos or videos to use. The more complete it is, the faster and more exactly I can match what you have in mind.
- Specific requests get the best results — "swap the hero photo for the attached one and change Friday hours to 9–3" gives me everything I need. If something's unclear, I'll check with you, and the five-day clock starts once I have what I need.
- Since I can only build what's been described, anything not mentioned in a request won't be part of that session — just send it along with the next batch and it'll get done.
- Gathering your changes into one list before sending helps make the most of your session each month. An unused session doesn't carry over, so it's worth using.
- If I spot something small that needs fixing while I'm in there, I'll handle it and let you know.

## What's not included
- A redesign or rebuild of the site, new sections that change the site's structure, or new pages. A new landing page (for a promotion, event, service or campaign) is quoted on its own.
- New features and systems: online stores, booking or membership systems, customer logins, integrations with other software, custom code.
- Writing new copy from scratch, logo or brand design, SEO or ad campaigns, running your social media, filming or photography.
- Hosting, domain, email, plugin, font, stock or other third-party fees — those stay in your name and on your card.
- Emergency, same-day or after-hours work.
I'm happy to do any of these — I'll just quote them separately in writing before any work starts, so there are never surprises.

## Paying
- This month's amount is ${amt}${period}. Each month I send a link with that month's amount; you pay online by card, Apple Pay or Google Pay through Stripe and get a receipt by email.
- Payment is due on receipt. If a month is still unpaid after 7 days, I'll pause work until it's settled; balances unpaid after 14 days carry a 1% per month late fee. If something comes up, just reach out — we'll work it out.
- I'll tell you in writing at least 30 days before the monthly amount changes.

## How long, and how to stop
- Month to month, no long-term commitment. Either of us can end it with 14 days' written notice (a text counts). The current month is still owed, and a month already started isn't refunded.
- If and when it ends, your site, domain, content and logins are yours — I'll hand back anything I hold and remove my access, no hard feelings.

## Access, ownership and credit
- You'll share the logins I need (site builder, hosting, domain, any connected accounts) and let me know if they change. I keep them private, use them only for your site, and never share them.
- You own your website, your content and your domain. Photos and videos I shot for you are licensed to you for your business as our shoot agreement says. I may show the work in my own portfolio and marketing unless you tell me in writing not to.
- Please only send me material you have the right to use (text, photos, logos, music, other people's likenesses) — what the site says is yours to stand behind, and I'll flag anything that looks like it could be a problem.

## The fine print
- Some things are outside my control — outages, data loss or changes caused by your hosting company, site builder, domain registrar, plugins, or anyone else with access to the site. I can't be responsible for those, but I'll always help get things back on track; depending on the size of the fix, that may use a session or be quoted separately.
- To keep this fair for both of us, my total liability under this agreement is capped at the amount you paid me in the month the problem came up.
- New York law applies, and in the unlikely event something can't be worked out between us, it goes to the courts of Tioga County, New York. The standard terms at rothmediaco.com/terms apply where this agreement is silent.
- Typing your name below and checking the box counts as your signature, just like ink. Thank you for trusting me with your site.`;
}

// Building a website (2026-12-24, Brandon: "a loose general agreement on the
// website: that they at least just get the build for now, and that there's
// usually a $50 upkeep for it"). How they get it or edit it is left out on
// purpose. The upkeep charges their card by itself, so when it starts, how much
// and how to stop it must stay in here. Used alone, or as a part of the Project Agreement.
const SITE_TERMS = `- You get the finished build: your website, designed and put together for you.
- Making changes to it yourself isn't part of this. If you want something changed, send it to me.
- Upkeep is $${UPKEEP} a month, on top of the build price. It keeps the site running and covers one (1) round of changes a month.
- If you pay for this by card, upkeep starts by itself: $${UPKEEP} is charged to the same card ${UPKEEP_AFTER} days after you pay, then every month until you stop it. If you pay by check, I send you a link for upkeep each month instead.
- Upkeep is month to month. Stop any time at rothmediaco.com/billing, or tell me in writing (a text counts). A month already paid for isn't refunded.
- If you stop upkeep, your site stays online for 30 days after your last paid month, then comes down. The build is still yours, and I'll send you the files if you ask. Moving it somewhere else for you is quoted separately.`;

function websiteText(v, client) {
  const lines = (v.lines || []).map((l) => `- ${l}`).join("\n");
  return `## Who this is between
This agreement is between ${COMPANY}, doing business as ${BRAND} ("Roth Media", "I", "me"), and ${client} ("you"). It covers building your website, and starts the day you sign it. This proposal is good for ${OFFER_DAYS} days from when I sent it. Plain English on purpose. If anything is unclear, just ask.

## What you get
${lines}

## Your website
${SITE_TERMS}

## What I need from you
- Your logo, your photos, and the facts about your business, like your hours, services and prices.
- Only send me things you have the right to use.

## Paying
- The price for the build is ${money(v.amount_cents)}. Once you sign, your bill comes up right away. Pay it online by card, Apple Pay or Google Pay through Stripe, or by check made out to ${COMPANY}.
- Payment is due when you sign, and I start once it's paid.
- Once it's paid in full, the build is yours to use for your business.

## The fine print
- My total liability under this agreement is capped at the amount you paid.
- I may show the website in my own portfolio and marketing unless you tell me in writing not to.
- New York law applies, and in the unlikely event something can't be worked out between us, it goes to the courts of Tioga County, New York. The standard terms at rothmediaco.com/terms apply where this agreement is silent.
- Typing your name below and checking the box counts as your signature, just like ink. Thank you for trusting me with your business.`;
}

// The Monthly Social Media Agreement. `v.plan` is the tier id, `v.price` the
// plan fee and `v.ads` the ads fee, both dollars a month (Brandon types them
// in Command Center; the server freezes this text on the row when the link
// is made). Without them it falls back to the row: tier from the note, the
// whole amount as the plan fee.
export function planParts(v = {}) {
  const tier = planById(v.plan) || PLANS.find((p) => String(v.note || "").startsWith(p.name + " ")) || null;
  const ads = Math.max(0, Math.round(Number(v.ads) || 0));
  const total = Math.round(Number(v.amount_cents) || 0) / 100;
  const price = Number(v.price) > 0 ? Math.round(Number(v.price)) : Math.max(0, total - ads);
  return { tier, price, ads, total: price + ads };
}

function planText(v, client) {
  const { tier, price, ads, total } = planParts(v);
  const usd = (d) => money(d * 100);
  const name = tier ? tier.name : "your plan";
  const got = (tier ? tier.all : ["The shoots, reels, photos and posts we agreed on"]).map((l) => `- ${l}`).join("\n");
  const adsGot = ads ? "\n- Your Facebook and Instagram ads, made and run for you (the ads add-on)" : "";
  const adsPart = ads ? `
## Ads
- My fee for making and running your ads is ${usd(ads)} a month. It's part of the monthly amount below.
- The ad budget itself is paid by you, straight to Facebook (Meta), on your own card. It is separate from this price; my fee covers making and running the ads.
` : "";
  const first = v.period ? `\n- Your first shoot: ${v.period}.` : "";
  return `## Who this is between
This agreement is between ${COMPANY}, doing business as ${BRAND} ("Roth Media", "I", "me"), and ${client} ("you"). It covers monthly social media management on ${name}, and starts the day you sign it. This proposal, the plan and the price, is good for ${OFFER_DAYS} days from when I sent it; unsigned after that, it's off the table and we start fresh. Plain English on purpose. If anything is unclear, just ask.

## What you get each month
${got}${adsGot}
- Everything is sized for Instagram, Facebook, TikTok and your website, and delivered to your own client account at rothmediaco.com, where you can download it any time.

## How a month works
- Each month we agree on what to push (products, offers, events, hiring) and set the shoot date together. Have the people and the space ready at the start time and the day runs smooth.${first}
- I edit, write the captions and post on the schedule above. You see each reel before it goes up, and one (1) round of changes on each reel is included.
- Each month's reels and posts are for that month. Unused reels don't carry over to the next month.
- If weather or an emergency on either side forces a shoot to move, we reschedule at no charge.
- You give me access to post on your Instagram and Facebook (through Meta Business Suite), and let me know if that access changes. I use it only for your plan.
- Replying to comments and messages isn't included. That stays with you.
${adsPart}
## Paying
- Your plan is ${usd(total)} a month${ads ? ` (${name} ${usd(price)}, plus ads ${usd(ads)})` : ""}.
- You pay the first month today on this page, by card, Apple Pay or Google Pay through Stripe. After that, the same card is charged automatically each month on the same date. You get a receipt by email every time.
- You can update your card any time at rothmediaco.com/billing.
- If a payment doesn't go through, I'll let you know so you can fix the card. If a month is still unpaid after 7 days, I pause work until it's settled.
- I'll tell you in writing at least 30 days before the monthly amount changes.

## How long, and how to stop
- Month to month, no minimum. Stop any time at rothmediaco.com/billing, or tell me in writing (a text counts). Your plan runs to the end of the month you've already paid for; a month already started isn't refunded.
- I can end the plan with 14 days' written notice. If I do, nothing more is charged after that.

## Who owns what, and how you can use it
- I own the copyright in everything I shoot and edit. That's standard for photographers and videographers, and it's what lets me keep the work in my portfolio.
- For each month you've paid, I grant you a perpetual, worldwide, non-exclusive, royalty-free license to use that month's photos and videos to promote your business: your social media, website, paid ads, email, print, signage, menus, listings, and the like. No expiration, no per-use fees, and it doesn't end when the plan does.
- The license covers your business and the people who run it (including an agency or employee posting on your behalf). It doesn't cover selling the files, licensing them to someone else, entering them in contests as your own work, or using them for a business other than the one named here. Ask first and the answer is usually yes.
- You can crop, trim and add captions or your logo. Please don't re-edit the work in a way that misrepresents what happened, and don't strip my credit from a file's metadata.
- Anything you give me to use (your logo, menus, music you've licensed, product shots) stays yours; you confirm you have the right to use it.

## Appearances and release
- You give me permission to film and photograph your business (the name, the storefront, the inside, the products and the work) and to use what I make in my own portfolio, website, social media and advertising. If you'd rather I didn't show a particular piece, tell me in writing and I'll pull it.
- You're responsible for making sure anyone you put on camera (you, staff, friends, customers) is okay being filmed and used this way. I'll bring a one-line release for anyone who wants to sign it; for anyone under 18, a parent or guardian signs.
- Music in your reels is licensed for social-platform use through the platforms themselves. If you want a reel for broadcast or paid placement outside those platforms, I'll swap in a track licensed for that, usually for a small fee.

## The fine print
- Each month's photos and videos stay in your gallery for twelve (12) months after delivery. Download what you want to keep in that window.
- Cameras, cards and drives can fail. If something is lost before delivery through no fault of yours, I'll reshoot at no charge or refund the affected part; that's the limit of what I can owe, and my total liability under this agreement is capped at what you paid for the month the problem came up.
- New York law applies, and in the unlikely event something can't be worked out between us, it goes to the courts of Tioga County, New York. The standard terms at rothmediaco.com/terms apply where this agreement is silent.
- Typing your name below and checking the box counts as your signature, just like ink.`;
}

// Fill-in-the-blanks for the email / text Brandon sends with the link.
export function sendCopy(row, url) {
  const first = String(row.client_name || "").split(/\s+/)[0] || "there";
  const k = AGREEMENT_KINDS[row.kind] || AGREEMENT_KINDS.upkeep;
  const amt = money(row.amount_cents);
  const period = row.period ? ` for ${row.period}` : "";
  const exp = offerExpiry(row);
  const good = exp ? `\n\nOne more thing: this price and your date have your name on them for ${OFFER_DAYS} days, through ${offerDate(exp)}. After that I let the spot go, and we start fresh whenever you're ready.` : "";
  const goodSms = exp ? ` Good through ${offerDate(exp).replace(/^\w+, /, "")}.` : "";
  if (row.kind === "general") {
    return {
      title: k.title,
      subject: `Our working agreement — ${row.business || row.client_name}`,
      body: `Hi ${first} — here's our working agreement. It's the ground rules for the work I do for you: how we work, who owns what, and how you can use everything (you're licensed to use it for your business, forever). There's no price on it and nothing to pay. Whenever you're ready, look it over and sign by typing your name. It takes about three minutes: ${url}\n\nThanks!\nBrandon`,
      sms: `Hey ${first}! Here's our working agreement. Nothing to pay on it. Look it over and sign by typing your name whenever you're ready: ${url}`,
    };
  }
  if (row.kind === "plan") {
    const { tier } = planParts(row);
    const what = `${tier ? `${tier.name}, ` : ""}${amt} a month`;
    return {
      title: k.title,
      subject: `Your monthly plan agreement — ${row.business || row.client_name}`,
      body: `Hi ${first} — here's the agreement for your monthly plan (${what}). It spells out what you get each month, how paying works, and how to stop. Whenever you're ready, you can look it over, sign by typing your name, and pay the first month on the same page. After that, your card is charged automatically each month: ${url}${good.replace("and your date have", "and your plan have")}\n\nThanks!\nBrandon`,
      sms: `Hey ${first}! Here's your monthly plan agreement (${what}). Whenever you're ready, look it over, sign and pay the first month on one page. After that it's charged automatically each month: ${url}${goodSms}`,
    };
  }
  const body = row.kind === "shoot"
    ? `Hi ${first} — here's the Content Day agreement for ${row.business || "your shoot"}${period ? ` (${row.period})` : ""}. It spells out what you get, how you can use it (you're licensed to use everything for your business, forever), and the shoot-day basics. Whenever you're ready, you can look it over, sign by typing your name, and pay the ${amt} on the same page. That locks in your date: ${url}${good}\n\nThanks!\nBrandon`
    : row.kind === "invoice"
    ? `Hi ${first} — here's the invoice${period}: ${amt}${row.note ? ` (${row.note})` : ""}. You can pay right here: ${url}\n\nThanks!\nBrandon`
    : `Hi ${first} — here's the website upkeep agreement we talked about. It covers what I do each month (one round of updates), how to send me changes, and this month's amount (${amt}${period}). Whenever you're ready, you can look it over, sign by typing your name, and pay on the same page. It takes about three minutes: ${url}${good}\n\nThanks!\nBrandon`;
  const subject = row.kind === "shoot" ? `Content Day agreement — ${row.business || row.client_name}` : row.kind === "invoice" ? `Invoice${period} — ${amt}` : `Website upkeep agreement — ${row.business || row.client_name}`;
  const sms = row.kind === "shoot"
    ? `Hey ${first}! Here's the Content Day agreement. Whenever you're ready, you can look it over, sign and pay the ${amt} on one page, and your date is locked in: ${url}${goodSms}`
    : row.kind === "invoice"
    ? `Hey ${first}! Invoice${period} (${amt}) — pay here: ${url}`
    : `Hey ${first}! Here's the website upkeep agreement. Whenever you're ready, you can look it over, sign and pay this month's ${amt} on one page: ${url}${goodSms}`;
  return { subject, body, sms, title: k.title };
}

// What a bill says, kept as text in its note, so it never changes once it is out:
//   Content day ($450): 6 to 8 reels | 20 to 25 edited photos · 20 extra photos (included) · Shoot date: … · Due January 8, 2027
// billNote writes it, billLines reads it.
// lines: [{ name, cents, details }] (no cents = included), notes: sentences, due: "2027-01-08"
export const BILL_NOTE_MAX = 4000;
export const BILL_DAYS = 14; // days a Quick bill has to be paid, unless Brandon picks another day
export const billDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
export const upkeepNote = `Website upkeep: $${UPKEEP} a month, starting ${UPKEEP_AFTER} days after you pay. Billed separately, not part of this total.`;
const flat = (t) => String(t || "").replace(/\s*[·|]\s*/g, ", ").replace(/\s+/g, " ").trim();
export const billNote = (lines, { notes = [], due = "" } = {}) => [
  ...lines.map((l) => (l.cents ? `${flat(l.name)} (${money(l.cents)})${l.details?.length ? `: ${l.details.map(flat).join(" | ")}` : ""}` : `${flat(l.name)} (included)`)),
  ...notes.filter(Boolean).map(flat),
  ...(due ? [`Due ${billDay(due)}`] : []),
].join(" · ");
// The shoot date on a bill (2026-12-25, Brandon: "if a user has an undisclosed
// time at the moment, what should it say"). He sets or changes it later in
// Studio → Billing → Invoices; the client sees the new day right away.
const SHOOT = "Shoot date: ";
export const SHOOT_TBD = `${SHOOT}to be scheduled. We'll pick a day together that works for you.`;
export const shootNote = (iso, time = "") => (iso ? `${SHOOT}${billDay(iso)}${flat(time) ? `, ${flat(time)}` : ""}` : SHOOT_TBD);
export const shootWords = (words) => `${SHOOT}${words}`; // a proposal's own date words
const billParts = (note) => String(note || "").split(" · ").map((s) => s.trim()).filter(Boolean);
// → { day, time, line } for the date boxes, or null when there is nowhere to
// put one: an older bill, or one with two dates (a content day and an event).
export function shootOf(row) {
  if (row.kind !== "invoice" || !billLines(row).rows.length) return null;
  const line = billParts(row.note).find((s) => s.startsWith(SHOOT)) || "";
  if (!line || line === SHOOT_TBD) return { day: "", time: "", line };
  const m = line.match(/^Shoot date: (?:[A-Z][a-z]+day, )?([A-Z][a-z]+ \d{1,2}, \d{4})(?:, (.+))?$/);
  return m ? { day: new Date(`${m[1]} 12:00 UTC`).toISOString().slice(0, 10), time: m[2] || "", line } : null;
}
export function withShoot(note, line) {
  const parts = billParts(note), at = parts.findIndex((s) => s.startsWith(SHOOT));
  if (at >= 0) parts[at] = line;
  else { const first = parts.findIndex((s) => !PRICED.test(s) && !s.endsWith(" (included)")); parts.splice(first < 0 ? parts.length : first, 0, line); }
  return parts.join(" · ");
}
const PRICED = /^(.+?) \(\$([\d,]+(?:\.\d{2})?)\)(?:: (.+))?$/;
const DUE = /^Due ([A-Z][a-z]+ \d{1,2}, \d{4})$/;

// What the bill is for.
//   title    one phrase for all of it
//   rows     every line with its price (2026-12-25, Brandon: "I want it to show
//            the itemizations"); empty when the prices aren't known or don't
//            add up to the total, and then `items` are the plain details
//   included extras at no charge · notes  good to know · due  the day, or ""
export function billLines(row) {
  const period = String(row.period || "").trim(), whole = String(row.note || "").trim();
  const all = whole.split(" · ").map((s) => s.trim()).filter(Boolean);
  const due = all.map((s) => s.match(DUE)?.[1]).find(Boolean) || "";
  const parts = all.filter((s) => !DUE.test(s));
  const rows = [], included = [], notes = [];
  for (const p of parts) {
    const m = p.match(PRICED);
    if (m) rows.push({ name: m[1], cents: Math.round(Number(m[2].replace(/,/g, "")) * 100), details: m[3] ? m[3].split(" | ") : [] });
    else if (p.endsWith(" (included)")) included.push(p.slice(0, -11));
    else notes.push(p);
  }
  const base = { items: [], rows: [], included: [], notes: [], due };
  if (rows.length && rows.reduce((a, r) => a + r.cents, 0) === row.amount_cents) {
    const names = rows.map((r) => r.name).join(", ");
    return { ...base, title: !period || names.startsWith(period) ? names : period, rows, included, notes };
  }
  const note = parts.join(" · ");
  if (!note) return { ...base, title: period || "Photo and video work" };
  // Quick bill cuts a long description to 60 characters for `period`; the note has it all.
  if (!period || note.startsWith(period)) return { ...base, title: note };
  return { ...base, title: period, items: parts.filter((s) => s !== period) };
}

// Editing a bill that is already out (2026-12-25, Studio → Billing → Invoices →
// Edit invoice). billEdit fills the form, billEdited turns the form back into
// the row's columns, or { error } in words Brandon can act on. The shoot date
// has its own boxes there, so its line is carried over as it is.
export function billEdit(row) {
  const L = billLines(row);
  return {
    lines: L.rows.length ? L.rows : [{ name: L.title, cents: row.amount_cents, details: L.items }],
    included: L.included,
    notes: L.notes.filter((s) => !s.startsWith(SHOOT)),
    due: L.due ? new Date(`${L.due} 12:00 UTC`).toISOString().slice(0, 10) : "",
    was: String(row.note || ""),
  };
}
export function billEdited(row, { lines = [], included = [], notes = [], due = "" }) {
  const list = (v) => (Array.isArray(v) ? v : []).map(flat).filter(Boolean);
  const rows = (Array.isArray(lines) ? lines : []).map((l) => ({ name: flat(l?.name), cents: Math.round(Number(l?.cents)), details: list(l?.details) }));
  if (!rows.length) return { error: "An invoice needs at least one item" };
  if (rows.some((l) => !l.name)) return { error: "Give every item a name" };
  if (rows.some((l) => !(l.cents > 0))) return { error: "Give every item a price. Put free extras under Also included." };
  const amount_cents = rows.reduce((a, l) => a + l.cents, 0);
  if (amount_cents < 100 || amount_cents > 2000000) return { error: "The total has to be between $1 and $20,000" };
  const shoot = billParts(row.note).find((s) => s.startsWith(SHOOT)) || "";
  const extras = list(included), said = list(notes);
  if (said.some((s) => s.startsWith(SHOOT))) return { error: "Take the shoot date out of Good to know. It has its own box on the invoice." };
  const note = billNote([...rows, ...extras.map((name) => ({ name }))], { notes: [shoot, ...said], due });
  if (note.length > BILL_NOTE_MAX) return { error: "That's too much text for one invoice. Shorten a few lines." };
  const next = { amount_cents, note, period: rows.map((l) => l.name).join(", ").slice(0, 60).trim() };
  // Read it back the way the client will. Words that look like a price or a due
  // date ("Drone ($50)") would land in the wrong spot, so say so instead.
  const L = billLines({ ...row, ...next });
  const same = JSON.stringify([L.rows, L.included, L.notes]) === JSON.stringify([rows, extras, [shoot, ...said].filter(Boolean)]);
  return same ? next : { error: 'A line has a price in brackets, like ($50), or is only a due date. Word that line another way.' };
}

// The same as one phrase, or "" when Brandon never said. Use it anywhere a
// bill is named, so a long description isn't cut off mid-word.
export const billFor = (row) => (row.kind !== "invoice" ? row.period || "" : String(row.period || row.note || "").trim() ? billLines(row).title : "");
