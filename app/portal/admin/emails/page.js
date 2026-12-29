import PortalNav from "../../../../components/PortalNav";
import StudioShell from "../../../../components/StudioShell";
import StudioFooter from "../../../../components/StudioFooter";
import SentEmails from "../../../../components/SentEmails";
import { requireAdminPage } from "../../../../lib/admin-guard";
import { supabaseAdmin } from "../../../../lib/supabase-admin";
import { newLeadCount } from "../../../../lib/studio-data";
import { CLIENT_FROM, OWN_ADDRESSES, listSent, sentLogConfigured } from "../../../../lib/sent-emails";

export const dynamic = "force-dynamic";
export const metadata = { title: "Emails sent — Studio", robots: { index: false } };

// Studio → Clients → Emails sent (2026-12-13, Brandon: "a spot inside of my
// studio where I can see all of the emails that have been sent out to
// clients"). Reads Resend's log; see lib/sent-emails.js.
export default async function EmailsSentPage() {
  const user = await requireAdminPage();
  const db = supabaseAdmin();
  const [newCount, clients, first] = await Promise.all([
    newLeadCount(),
    db.from("clients").select("id, name, email").then((r) => r.data || []).catch(() => []),
    sentLogConfigured
      ? listSent().catch((err) => ({ emails: [], hasMore: false, error: err.message }))
      : Promise.resolve({ emails: [], hasMore: false, error: "Email isn't set up (RESEND_API_KEY)." }),
  ]);
  const people = {};
  for (const c of clients) if (c.email) people[c.email.toLowerCase()] = { id: c.id, name: c.name || "" };
  return (
    <>
      <PortalNav email={user.email} isAdmin active="admin" />
      <StudioShell active="emails" newCount={newCount} kick="Studio · Clients" title="Emails sent">
        <SentEmails
          initial={first.emails}
          initialHasMore={first.hasMore}
          initialNext={first.next}
          initialError={first.error || ""}
          clients={people}
          own={OWN_ADDRESSES}
          clientFrom={CLIENT_FROM}
        />
      </StudioShell>
      <StudioFooter />
    </>
  );
}
