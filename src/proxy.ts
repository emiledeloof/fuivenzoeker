import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale, isLocale, LOCALE_COOKIE, LOCALE_HEADER, localePath, preferredLocale } from "@/i18n/locales";

/** Dutch pages have no prefix in their address, but live under [locale] like the English ones. */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const path = pathname + search;
  const prefix = pathname.split("/")[1];

  // Every page has one address per language.
  if (prefix === defaultLocale) return redirectTo(localePath(defaultLocale, path), request);

  if (!isLocale(prefix)) {
    const cookie = request.cookies.get(LOCALE_COOKIE)?.value;
    const wanted = isLocale(cookie) ? cookie : preferredLocale(request.headers.get("accept-language"));
    // Only when someone opens a page: not for a form, nor for what the router and fetch load inside a page.
    const isVisit =
      ["GET", "HEAD"].includes(request.method) &&
      (request.headers.get("sec-fetch-dest") ?? "document") === "document";
    if (isVisit && wanted !== defaultLocale) return redirectTo(localePath(wanted, path), request);
  }

  const locale = isLocale(prefix) ? prefix : defaultLocale;
  const headers = new Headers(request.headers);
  headers.set(LOCALE_HEADER, locale);
  const url = request.nextUrl.clone();
  if (!isLocale(prefix)) url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  const response = NextResponse.rewrite(url, { request: { headers } });

  // In a header, because the build does not know the public address that static pages would need.
  const alternate = (hreflang: string, target: string) =>
    `<${process.env.BETTER_AUTH_URL}${target}>; rel="alternate"; hreflang="${hreflang}"`;
  response.headers.set(
    "Link",
    [
      alternate("nl", localePath("nl", path)),
      alternate("en", localePath("en", path)),
      alternate("x-default", localePath("nl", path)),
    ].join(", "),
  );
  return response;
}

function redirectTo(path: string, request: NextRequest) {
  return NextResponse.redirect(new URL(path, request.url));
}

// Not by file extension: a username in an address can hold a dot.
export const config = {
  matcher: "/((?!api/|uploads/|_next/|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$).*)",
};
