"use client";

import { UI, type Lang } from "@/lib/i18n";
import { SCROLL_KEY } from "./ScrollDirector";

/**
 * A full page load (so the old language's 3D stage is not kept alive in the background) that hands the scroll
 * position to the next page, which puts the reader back in place.
 */
export default function LangSwitch({ lang }: { lang: Lang }) {
  const other: Lang = lang === "th" ? "en" : "th";
  const t = UI[lang];
  return (
    <a
      href={`/${other}`}
      onClick={() =>
        sessionStorage.setItem(SCROLL_KEY, String(Math.round(window.scrollY)))
      }
      hrefLang={other}
      lang={other}
      aria-label={t.otherLangLabel}
      className="chip"
    >
      {t.otherLang}
    </a>
  );
}
