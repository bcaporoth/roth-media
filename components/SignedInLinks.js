"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowser } from "../lib/supabase-browser";
import { EMAIL } from "../lib/site";

// The public headers (homepage, SiteNav, the guest bar) used to send the logo
// to "/" and show "Client login" no matter who was looking. 2026-12-15,
// Brandon: tapping the top-left logo "logs me out". It didn't end the session,
// but it dropped him on the public homepage with a "Client login" button, so it
// looked exactly like it. Now, once the page knows someone is signed in, the
// logo and the login link take them home instead:
//   Brandon (the admin)  -> /portal/admin  (Studio)
//   anyone else signed in -> /portal       (their portal; crew get sent on to /portal/crew there)
// Signed-out visitors see the same links as before. The check reads the
// session the browser already has (no network call), after the first paint,
// so the pages stay static.

const ADMIN = EMAIL.toLowerCase();

export function useSignedInHome() {
  const [home, setHome] = useState(null);
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return;
    let live = true;
    createSupabaseBrowser()
      .auth.getSession()
      .then(({ data }) => {
        const email = data?.session?.user?.email?.toLowerCase();
        if (!live || !email) return;
        setHome(email === ADMIN ? { href: "/portal/admin", label: "Studio" } : { href: "/portal", label: "My portal" });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return home;
}

// The top-left logo link. Signed out: the homepage, as before.
export function BrandHomeLink({ className, children }) {
  const home = useSignedInHome();
  return (
    <Link href={home ? home.href : "/"} className={className} aria-label={home ? `Roth Media — back to ${home.label}` : "Roth Media — home"}>
      {children}
    </Link>
  );
}

// "Client login" -> "Studio" / "My portal" once signed in.
export function PortalLoginLink({ className, ariaCurrent, children = "Client login" }) {
  const home = useSignedInHome();
  return (
    <Link href={home ? home.href : "/portal"} className={className} aria-current={ariaCurrent}>
      {home ? home.label : children}
    </Link>
  );
}
