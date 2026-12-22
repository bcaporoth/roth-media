import { signedUrl, RELEASE_SIG_RE } from "./r2";

// Signed releases for the Vault (Studio → More → Vault). A missing table comes
// back as null so the page can say so.
const missing = (e) => /projects|releases/i.test(e.message) && /does not exist|schema cache/i.test(e.message);

async function signReleases(rows) {
  return Promise.all((rows || []).map(async (r) => ({ ...r, signature_url: RELEASE_SIG_RE.test(r.signature_key || "") ? await signedUrl(r.signature_key).catch(() => "") : "" })));
}

export async function listReleases(db) {
  const { data, error } = await db.from("releases").select("*").order("signed_at", { ascending: false }).limit(500);
  if (error) { if (missing(error)) return null; throw new Error(error.message); }
  const pids = [...new Set((data || []).map((r) => r.project_id).filter(Boolean))];
  const { data: projects } = pids.length ? await db.from("projects").select("id, title").in("id", pids) : { data: [] };
  const title = Object.fromEntries((projects || []).map((p) => [p.id, p.title]));
  return signReleases((data || []).map((r) => ({ ...r, project_title: title[r.project_id] || "" })));
}
