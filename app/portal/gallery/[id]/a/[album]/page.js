// /portal/gallery/<id>/a/<album>: an album link written as a plain path, so
// it survives the sign-in page's ?next= (which only carries plain paths).
// It hands straight over to the gallery, opened on that album or folder.
// Used by the "Email it" album email (lib/ready-email.js).
import { redirect } from "next/navigation";

export default async function AlbumPath({ params }) {
  const { id, album } = await params;
  const ok = /^[a-z0-9-]{1,200}$/.test(String(album || ""));
  redirect(`/portal/gallery/${id}${ok ? `?album=${album}` : ""}`);
}
