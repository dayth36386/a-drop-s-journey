import { NextResponse, type NextRequest } from "next/server";
import { DEFAULT_LANG, hasLang } from "@/lib/i18n";

/** "/" sends readers to /th or /en, whichever their browser prefers first. */
export function proxy(request: NextRequest) {
  const preferred = (request.headers.get("accept-language") ?? "")
    .split(",")
    .map((part) => part.split(";")[0].trim().slice(0, 2).toLowerCase())
    .find(hasLang);
  return NextResponse.redirect(
    new URL(`/${preferred ?? DEFAULT_LANG}`, request.url),
  );
}

export const config = {
  matcher: "/",
};
