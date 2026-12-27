import { redirect } from "next/navigation";

// 2026-12-16 Brandon: the Inbox tab is gone. Leads live on Studio → Today
// now (Text / Call / Email / Book it / Not a fit right on each row), and
// every form anyone ever sent is still on their client page. Old links and
// bookmarks to /portal/admin/inbox land on Today.
export default function InboxPage() {
  redirect("/portal/admin/today");
}
