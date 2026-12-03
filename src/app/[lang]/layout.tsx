import type { Metadata, Viewport } from "next";
import { Itim, Noto_Sans_Thai_Looped } from "next/font/google";
import { notFound } from "next/navigation";
import "../globals.css";
import LangSwitch from "@/components/LangSwitch";
import SceneLayer from "@/components/SceneLayer";
import ScrollDirector from "@/components/ScrollDirector";
import { hasLang, LANGS, UI } from "@/lib/i18n";
import { AUTHOR } from "@/lib/site";

// Itim: soft, hand-lettered headings in Thai and Latin (one weight only, so never fake-bolded)
const itim = Itim({
  variable: "--font-itim",
  subsets: ["thai", "latin"],
  weight: "400",
});

// looped Thai letterforms are the ones children learn to read first
const notoLooped = Noto_Sans_Thai_Looped({
  variable: "--font-noto-looped",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600"],
});

const SITE_URL = "https://a-drop-s-journey.vercel.app";

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLang(lang)) return {};
  const { title, description } = UI[lang];
  // Link-preview card per language, drawn on the site's own whole-cycle view
  const image = {
    url: `/og/${lang}.jpg`,
    width: 1200,
    height: 630,
    alt: title,
  };
  return {
    metadataBase: new URL(SITE_URL),
    title,
    description,
    authors: [AUTHOR],
    creator: AUTHOR.name,
    alternates: { canonical: `/${lang}`, languages: { th: "/th", en: "/en" } },
    openGraph: {
      type: "website",
      siteName: UI[lang].brand,
      url: `/${lang}`,
      title,
      description,
      locale: lang === "th" ? "th_TH" : "en_US",
      alternateLocale: lang === "th" ? "en_US" : "th_TH",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#e3f4ff",
};

export default async function RootLayout({
  children,
  params,
}: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLang(lang)) notFound();
  const t = UI[lang];

  return (
    <html lang={lang} className={`${itim.variable} ${notoLooped.variable}`}>
      <body>
        <a href="#home" className="skip-link">
          {t.skip}
        </a>
        {/* the 3D stage lives in the layout so it stays put while the page scrolls over it */}
        <SceneLayer lang={lang} />
        <ScrollDirector />
        <div className="reading-band" aria-hidden />

        <header className="site-header fixed inset-x-0 top-0 z-20">
          <div className="page-grid">
            <div className="col-span-full flex items-center justify-between gap-6 py-3.5">
              <a
                href="#top"
                className="flex items-center gap-2.5 font-display text-xl text-ink"
              >
                <svg
                  viewBox="0 0 32 32"
                  width="30"
                  height="30"
                  aria-hidden
                  className="shrink-0"
                >
                  <path
                    d="M16 2.5c4.6 6.4 9 11.2 9 16a9 9 0 0 1-18 0c0-4.8 4.4-9.6 9-16z"
                    fill="#19b3d6"
                  />
                  <path
                    d="M11.6 18.6a4.6 4.6 0 0 0 3 4.4"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
                {t.brand}
              </a>
              <div className="flex items-center gap-6">
                <nav aria-label={t.navLabel} className="hidden md:block">
                  <ul className="flex items-center gap-5 text-[0.9375rem]">
                    {t.nav.map((item) => (
                      <li key={item.href}>
                        <a className="nav-link" href={item.href}>
                          {item.label}
                        </a>
                      </li>
                    ))}
                  </ul>
                </nav>
                <LangSwitch lang={lang} />
              </div>
            </div>
          </div>
        </header>

        {children}
      </body>
    </html>
  );
}
