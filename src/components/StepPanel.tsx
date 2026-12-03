"use client";

import { useSyncExternalStore } from "react";
import { LESSONS } from "@/lib/content";
import { UI, type Lang } from "@/lib/i18n";
import { decode, stepStore, timeline } from "@/lib/timeline";
import { scrollForStep } from "./ScrollDirector";

const serverCode = () => -100;

/** Sticky text for a section that plays out step by step as the reader scrolls. */
export default function StepPanel({
  index,
  lang,
}: {
  index: number;
  lang: Lang;
}) {
  const code = useSyncExternalStore(
    stepStore.subscribe,
    stepStore.get,
    serverCode,
  );
  const lesson = LESSONS[index];
  const steps = lesson.steps ?? [];
  const n = steps.length;
  const now = decode(code);
  // before the section: first step; after it: last step
  const shown =
    now.section === index
      ? now.step
      : code !== -100 && now.section > index
        ? n - 1
        : 0;
  const step = steps[shown];
  const t = UI[lang];
  const title = lesson.title[lang];
  const last = shown === n - 1;

  const go = (i: number) =>
    window.scrollTo({
      top: scrollForStep(index, i),
      behavior: timeline.reducedMotion ? "auto" : "smooth",
    });

  return (
    <div className="reading col-span-full md:col-span-6 lg:col-span-5">
      <h2 className="display-2">{title}</h2>
      <p className="lede mt-2 md:mt-3">{lesson.intro[lang]}</p>

      <div className="step-card mt-4 md:mt-6 short:mt-4" aria-live="polite">
        <p className="text-sm text-muted">{t.stepOf(shown + 1, n)}</p>
        <h3 className="step-title mt-0.5">{step.title[lang]}</h3>
        <p className="step-body mt-1.5">{step.body[lang]}</p>
      </div>

      <nav aria-label={t.stepsLabel(title)} className="mt-4 short:mt-3">
        <ol className="flex items-center gap-2">
          {steps.map((s, i) => (
            <li key={s.key}>
              <button
                type="button"
                className="step-dot"
                aria-label={`${t.goToStep(i + 1)}: ${s.title[lang]}`}
                aria-current={i === shown ? "step" : undefined}
                data-done={i < shown || undefined}
                onClick={() => go(i)}
              />
            </li>
          ))}
        </ol>
      </nav>

      {(lesson.fact || lesson.note) && (
        <div
          className={`aside mt-4 transition-opacity duration-500 short:mt-3 ${last ? "opacity-100" : "pointer-events-none opacity-0"}`}
          aria-hidden={!last}
        >
          {lesson.fact && (
            <p className="fact">
              <span className="fact-tag">{t.fact}</span> {lesson.fact[lang]}
            </p>
          )}
          {lesson.note && (
            <p className="mt-1 text-sm text-muted">{lesson.note[lang]}</p>
          )}
        </div>
      )}
    </div>
  );
}
