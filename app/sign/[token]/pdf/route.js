import { isAdminRequest } from "../../../../lib/admin-guard";
import { offerExpired } from "../../../../lib/agreements";
import { logPaper } from "../../../../lib/paper-history";
import { siteOf } from "../../../../lib/paper-email";
import { paperName, paperPdf } from "../../../../lib/paper-pdf";
import { adminConfigured, supabaseAdmin } from "../../../../lib/supabase-admin";

export const dynamic = "force-dynamic";

// The invoice or agreement behind a private link, as a PDF. Opens in the
// browser to print; ?download=1 saves it.
export async function GET(request, { params }) {
  const { token } = await params;
  if (!adminConfigured || !/^[A-Za-z0-9_-]{8,40}$/.test(String(token || ""))) return new Response("Not found", { status: 404 });
  const { data: row } = await supabaseAdmin().from("agreements").select("*").eq("token", token).maybeSingle();
  if (!row || row.status === "void" || offerExpired(row)) return new Response("This link isn't active any more. Text Brandon at 845-549-4425.", { status: 404 });
  if (!(await isAdminRequest())) await logPaper(supabaseAdmin(), row.id, "opened"); // "See invoice" in their portal comes straight here
  const save = new URL(request.url).searchParams.get("download") === "1";
  return new Response(await paperPdf(row, siteOf(request)), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${save ? "attachment" : "inline"}; filename="${paperName(row)}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
