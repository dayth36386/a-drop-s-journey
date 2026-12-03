"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { UI, type Lang } from "@/lib/i18n";
import { meterStore, play, weatherStore, type Weather } from "@/lib/timeline";

const serverWeather = (): Weather => "rising";
const serverMeter = () => 30;

/** Be the Sun: a heat slider, what the weather is doing about it, and how full the cloud is. */
export default function Playground({ lang }: { lang: Lang }) {
  const id = useId();
  const [heat, setHeat] = useState(() => Math.round(play.heat * 100));
  const weather = useSyncExternalStore(
    weatherStore.subscribe,
    weatherStore.get,
    serverWeather,
  );
  const meter = useSyncExternalStore(
    meterStore.subscribe,
    meterStore.get,
    serverMeter,
  );
  const t = UI[lang].play;

  return (
    <div className="play-panel mt-6">
      <label htmlFor={id} className="block font-display text-lg">
        {t.heat}
      </label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        value={heat}
        onChange={(e) => {
          const v = Number(e.target.value);
          setHeat(v);
          play.heat = v / 100;
        }}
        aria-valuetext={`${heat}%`}
        className="heat-slider mt-1 w-full"
      />
      <div className="flex justify-between text-sm text-muted" aria-hidden>
        <span>{t.cool}</span>
        <span>{t.hot}</span>
      </div>

      <p className="status mt-4" data-weather={weather} aria-live="polite">
        {t[weather]}
      </p>

      <div className="mt-3 flex items-center gap-3">
        <span className="shrink-0 text-sm text-muted" id={`${id}-meter`}>
          {t.cloudMeter}
        </span>
        <div
          role="meter"
          aria-labelledby={`${id}-meter`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={meter}
          aria-valuetext={`${meter}%`}
          className="meter"
        >
          <div className="meter-fill" style={{ width: `${meter}%` }} />
        </div>
        <span className="w-10 shrink-0 text-right text-sm tabular-nums">
          {meter}%
        </span>
      </div>
    </div>
  );
}
