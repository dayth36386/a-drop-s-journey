"use client";

import { useState } from "react";
import { QUIZ } from "@/lib/content";
import { UI, type Lang } from "@/lib/i18n";

/** Four questions; a wrong pick can be tried again, a right one locks in. */
export default function Quiz({ lang }: { lang: Lang }) {
  const [picked, setPicked] = useState<(number | null)[]>(() =>
    QUIZ.map(() => null),
  );
  const t = UI[lang].quiz;
  const score = picked.filter((p, i) => p === QUIZ[i].answer).length;
  const done = score === QUIZ.length;

  return (
    <div className="mt-6">
      <ol className="grid gap-5">
        {QUIZ.map((q, qi) => {
          const choice = picked[qi];
          const right = choice === q.answer;
          return (
            <li key={q.q.en} className="quiz-card">
              <p className="quiz-q" id={`q${qi}`}>
                <span className="quiz-n" aria-hidden>
                  {qi + 1}
                </span>
                {q.q[lang]}
              </p>
              <div
                role="group"
                aria-labelledby={`q${qi}`}
                className="mt-3 grid gap-2 sm:grid-cols-3"
              >
                {q.choices.map((c, ci) => (
                  <button
                    key={c.en}
                    type="button"
                    className="answer"
                    aria-pressed={choice === ci}
                    data-result={
                      choice === ci ? (right ? "right" : "wrong") : undefined
                    }
                    disabled={right && ci !== q.answer}
                    onClick={() =>
                      setPicked((p) => p.map((v, i) => (i === qi ? ci : v)))
                    }
                  >
                    {c[lang]}
                  </button>
                ))}
              </div>
              <p className="mt-2 min-h-[1.8em] text-sm" aria-live="polite">
                {choice === null ? null : right ? (
                  <>
                    <strong className="text-leaf">{t.correct}</strong>{" "}
                    <span className="text-ink/85">{q.why[lang]}</span>
                  </>
                ) : (
                  <strong className="text-coral">{t.wrong}</strong>
                )}
              </p>
            </li>
          );
        })}
      </ol>
      <div
        className="mt-6 flex flex-wrap items-center gap-4"
        aria-live="polite"
      >
        <p className="font-display text-xl text-deep">
          {done ? t.perfect : t.score(score, QUIZ.length)}
        </p>
        {picked.some((p) => p !== null) && (
          <button
            type="button"
            className="btn btn-line"
            onClick={() => setPicked(QUIZ.map(() => null))}
          >
            {t.reset}
          </button>
        )}
      </div>
    </div>
  );
}
