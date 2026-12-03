"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { UI, type Lang } from "@/lib/i18n";
import { LABELS, labelEls, labelText } from "./labels";

const Scene = dynamic(() => import("./Scene"), { ssr: false });

/** The fixed 3D stage behind the page, with a cover that lifts once the first frame is drawn. */
export default function SceneLayer({ lang }: { lang: Lang }) {
  const [ready, setReady] = useState(false);
  const [mobile, setMobile] = useState(false);
  const onReady = useCallback(() => setReady(true), []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  return (
    <>
      <div className="pointer-events-none fixed inset-0 z-0">
        <Scene onReady={onReady} mobile={mobile} />
        <div aria-hidden className="absolute inset-0 overflow-hidden">
          {LABELS.map(({ id, tone }) => (
            <div
              key={id}
              ref={(el) => {
                if (el) labelEls.set(id, el);
                else labelEls.delete(id);
              }}
              className={`label label-${tone}`}
              style={{ visibility: "hidden" }}
            >
              {labelText(lang, id)}
            </div>
          ))}
        </div>
      </div>
      <div
        role="status"
        aria-live="polite"
        className={`fixed inset-0 z-30 flex flex-col items-center justify-center gap-5 bg-sky transition-opacity duration-700 ${
          ready ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <span className="loader-drop" aria-hidden />
        <p className="font-display text-lg text-ink">{UI[lang].loading}</p>
      </div>
    </>
  );
}
