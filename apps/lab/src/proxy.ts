import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { hasSupabase, SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

/** Keeps the Supabase session fresh on every page request and guards /account. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let signedIn = false;
  if (hasSupabase) {
    const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    });
    signedIn = Boolean((await supabase.auth.getUser()).data.user);
  }

  if (!signedIn && request.nextUrl.pathname.startsWith("/account")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(request.nextUrl.pathname)}`;
    return NextResponse.redirect(url);
  }
  response.headers.set(
    "Link",
    `<https://lab.quartifex.com${request.nextUrl.pathname === "/" ? "/" : request.nextUrl.pathname}>; rel="canonical"`,
  );
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|fonts|sequences|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp|gif|woff2|mp4|glb)$).*)",
  ],
};
