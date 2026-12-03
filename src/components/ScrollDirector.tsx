"use client";

import { useEffect } from "react";
import { LESSONS } from "@/lib/content";
import { KEYS, type KeyName } from "@/lib/keys";
import { stepStore, timeline } from "@/lib/timeline";

/** sessionStorage key: scroll position handed over by the language switch */
export const SCROLL_KEY = "drop:scroll";

type Span = { index: number; top: number; travel: number; height: number };
let spans: Span[] = [];

const stepsOf = (i: number) => LESSONS[i]?.steps?.length ?? 0;

/** Scroll position that shows step i of a step-by-step section, settled. */
export function scrollForStep(index: number, i: number) {
  const span = spans.find((s) => s.index === index);
  if (!span) return 0;
  const n = stepsOf(index);
  const at = i === 0 ? 0 : i === n - 1 ? 1 : (i + 0.5) / n;
  return span.top + span.travel * at;
}

/** Measures the sections, lays out where each scene key is reached, and feeds scroll to the render loop. Renders nothing. */
export default function ScrollDirector() {
  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");

    if (process.env.NODE_ENV !== "production") {
      const pin = new URLSearchParams(window.location.search).get("k");
      if (pin && pin in KEYS) timeline.pinned = pin as KeyName;
    }

    const update = () => {
      const y = window.scrollY;
      timeline.scrollY = y;
      const mid = y + timeline.viewport * 0.5;
      const span = spans.find((s) => mid >= s.top && mid < s.top + s.height);
      if (!span) {
        stepStore.set(-100);
        return;
      }
      const n = stepsOf(span.index);
      const local = Math.min(Math.max((y - span.top) / span.travel, 0), 1);
      stepStore.set(span.index * 100 + Math.min(Math.floor(local * n), n - 1));
    };

    const measure = () => {
      const vh = window.innerHeight;
      timeline.viewport = vh;
      const anchors: { y: number; key: KeyName }[] = [];
      spans = [];
      document
        .querySelectorAll<HTMLElement>("[data-key], [data-section]")
        .forEach((el) => {
          const top = el.getBoundingClientRect().top + window.scrollY;
          const height = el.offsetHeight;
          if (el.dataset.section !== undefined) {
            // step-by-step: hold each step's key, blend across the hand-over between steps
            const index = Number(el.dataset.section);
            const steps = LESSONS[index].steps ?? [];
            const n = steps.length;
            const travel = Math.max(height - vh, 1);
            spans.push({ index, top, travel, height });
            steps.forEach((step, i) => {
              const start = i === 0 ? 0 : (i + 0.2) / n;
              const end = i === n - 1 ? 1 : (i + 0.8) / n;
              anchors.push({ y: top + travel * start, key: step.key });
              anchors.push({ y: top + travel * end, key: step.key });
            });
          } else {
            const key = el.dataset.key as KeyName;
            anchors.push({ y: top, key });
            if (height > vh) anchors.push({ y: top + height - vh, key });
          }
        });
      timeline.anchors = anchors.sort((a, b) => a.y - b.y);
      update();
    };

    const onMotion = () => {
      timeline.reducedMotion = motion.matches;
    };

    onMotion();
    measure();

    // arriving from the language switch: return to the same place (both languages share section heights)
    const handed = sessionStorage.getItem(SCROLL_KEY);
    if (handed !== null) {
      sessionStorage.removeItem(SCROLL_KEY);
      window.scrollTo({ top: Number(handed), behavior: "instant" });
      update();
    }
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", measure);
    motion.addEventListener("change", onMotion);
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", measure);
      motion.removeEventListener("change", onMotion);
    };
  }, []);

  return null;
}
