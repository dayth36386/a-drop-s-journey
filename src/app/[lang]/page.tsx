import { notFound } from "next/navigation";
import Playground from "@/components/Playground";
import Quiz from "@/components/Quiz";
import StepPanel from "@/components/StepPanel";
import { FINALE, LESSONS, PLAY, QUIZ_TITLE, WHERE } from "@/lib/content";
import { hasLang, UI, type Lang } from "@/lib/i18n";
import { AUTHOR } from "@/lib/site";

function StepSection({ index, lang }: { index: number; lang: Lang }) {
  const lesson = LESSONS[index];
  const n = lesson.steps?.length ?? 0;
  return (
    <section
      id={lesson.id}
      data-section={index}
      aria-label={lesson.title[lang]}
      className="relative"
      style={{ height: `${n * 75 + 100}svh` }}
    >
      <div className="sticky top-0 flex h-svh items-end pb-[5vh] md:items-center-safe md:py-20 short:pt-20 short:pb-4">
        <div className="page-grid">
          <StepPanel index={index} lang={lang} />
        </div>
      </div>
    </section>
  );
}

const SHARE = [
  { kind: "sea", n: 97 },
  { kind: "ice", n: 2 },
  { kind: "fresh", n: 1 },
] as const;

/** All the water on Earth as 100 drops: 97 salty, 2 frozen, 1 we can use. */
function HundredDrops({ lang }: { lang: Lang }) {
  const t = UI[lang].where;
  const drops = SHARE.flatMap(({ kind, n }) =>
    Array.from({ length: n }, () => kind),
  );
  return (
    <figure className="mt-6">
      <div
        className="drop-grid"
        role="img"
        aria-label={`${t.caption}: ${SHARE.map(({ kind, n }) => `${t[kind]} ${t.count(n)}`).join(", ")}`}
      >
        {drops.map((kind, i) => (
          <span key={i} className="drop-dot" data-kind={kind} />
        ))}
      </div>
      <figcaption className="mt-4 font-display text-lg">{t.caption}</figcaption>
      <ul className="legend mt-2">
        {SHARE.map(({ kind, n }) => (
          <li key={kind}>
            <span className="drop-dot" data-kind={kind} aria-hidden />
            <span>
              <strong className="font-display text-lg font-normal">
                {t.count(n)}
              </strong>{" "}
              <span className="text-ink/85">{t[kind]}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLang(lang)) notFound();
  const t = UI[lang];

  return (
    <main id="top" className="relative z-10">
      <section
        data-key="hero"
        className="flex min-h-svh items-end pb-[10vh] md:items-center md:pb-0"
      >
        <div className="page-grid">
          <div className="reading col-span-full md:col-span-7 lg:col-span-6">
            <h1 className="display-1">
              {t.heroLines.map((line) => (
                <span key={line.join()} className="block">
                  {line.join(" ")}
                </span>
              ))}
            </h1>
            <p className="lede mt-5 max-w-[34rem]">{t.heroBody}</p>
            <div className="mt-8">
              <a className="btn btn-sun" href="#home">
                {t.start}
              </a>
            </div>
            <p className="mt-4 text-sm text-muted">{t.tapHint}</p>
          </div>
        </div>
      </section>

      {LESSONS.map((lesson, i) => (
        <StepSection key={lesson.id} index={i} lang={lang} />
      ))}

      <section
        id="where"
        data-key="where"
        aria-labelledby="where-title"
        className="flex min-h-svh items-end pt-24 pb-[6vh] md:items-center md:pb-16"
      >
        <div className="page-grid">
          <div className="reading phone-card col-span-full md:col-span-6 lg:col-span-5">
            <h2 id="where-title" className="display-2">
              {WHERE.title[lang]}
            </h2>
            <p className="lede mt-3">{WHERE.intro[lang]}</p>
            <HundredDrops lang={lang} />
            <p className="mt-4 max-w-[34rem] text-sm text-muted">
              {WHERE.note[lang]}
            </p>
          </div>
        </div>
      </section>

      <section
        id="play"
        data-key="play"
        aria-labelledby="play-title"
        className="flex min-h-svh items-end pt-24 pb-[5vh] md:items-center md:pb-16"
      >
        <div className="page-grid">
          <div className="reading col-span-full md:col-span-6 lg:col-span-5">
            <h2 id="play-title" className="display-2">
              {PLAY.title[lang]}
            </h2>
            <p className="lede mt-3">{PLAY.intro[lang]}</p>
            <Playground lang={lang} />
          </div>
        </div>
      </section>

      <section
        id="quiz"
        data-key="quiz"
        aria-labelledby="quiz-title"
        className="flex min-h-svh items-center pt-24 pb-16"
      >
        <div className="page-grid">
          <div className="reading col-span-full md:col-span-8 lg:col-span-7">
            <h2 id="quiz-title" className="display-2">
              {QUIZ_TITLE.title[lang]}
            </h2>
            <p className="lede mt-3">{QUIZ_TITLE.intro[lang]}</p>
            <Quiz lang={lang} />
          </div>
        </div>
      </section>

      <section
        id="finale"
        data-key="finale"
        aria-labelledby="finale-title"
        className="flex min-h-svh items-end pt-24 pb-[10vh] md:items-center md:pb-0"
      >
        <div className="page-grid">
          <div className="reading col-span-full md:col-span-6 lg:col-span-5">
            <h2 id="finale-title" className="display-1">
              {FINALE.title[lang]}
            </h2>
            <p className="lede mt-4">{FINALE.body[lang]}</p>
            <div className="mt-8">
              <a className="btn btn-sun" href="#top">
                {t.again}
              </a>
            </div>
            {/* the maker's name hides behind a tiny drop until you hover it */}
            <p className="credit mt-12">
              <a
                className="credit-link"
                href={AUTHOR.url}
                target="_blank"
                rel="noreferrer"
              >
                <svg
                  viewBox="0 0 32 32"
                  width="22"
                  height="22"
                  aria-hidden
                  className="credit-mark"
                >
                  <ellipse
                    className="credit-ripple"
                    cx="16"
                    cy="28"
                    rx="11"
                    ry="2.6"
                    fill="none"
                    stroke="#19b3d6"
                    strokeWidth="1.5"
                  />
                  <path
                    className="credit-drop"
                    d="M16 3c4.2 6 8 10.2 8 14.6a8 8 0 0 1-16 0C8 13.2 11.8 9 16 3z"
                    fill="#19b3d6"
                  />
                </svg>
                <span className="credit-text">
                  {t.madeBy} <span className="credit-name">{AUTHOR.name}</span>
                </span>
              </a>
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
