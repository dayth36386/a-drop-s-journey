// Shared, non-React state between the page (scroll, controls) and the render loop (useFrame).
import type { KeyName } from "./keys";

export const timeline = {
  scrollY: 0,
  viewport: 1,
  /** scroll positions where each key is fully reached, in order */
  anchors: [{ y: 0, key: "hero" as KeyName }],
  reducedMotion: false,
  /** set from ?k=<key> in development to freeze the stage on one key */
  pinned: null as KeyName | null,
};

/** The playground: how hot the reader has made the Sun, and the little weather model that follows from it. */
export const play = {
  heat: 0.55,
  /** how much water the cloud holds, 0..1 */
  cloudWater: 0.3,
  raining: false,
};

type Listener = () => void;
function store<T extends string | number>(initial: T) {
  const listeners = new Set<Listener>();
  let value = initial;
  return {
    subscribe(fn: Listener) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    get: () => value,
    set(next: T) {
      if (next === value) return;
      value = next;
      listeners.forEach((f) => f());
    },
  };
}

/** Section on screen and which of its steps is showing, encoded as section * 100 + step so it stays a primitive. */
export const stepStore = store<number>(-100);
export const decode = (code: number) => ({
  section: Math.floor(code / 100),
  step: ((code % 100) + 100) % 100,
});

/** What the playground's weather is doing, for the words under the slider. */
export type Weather = "calm" | "rising" | "heavy" | "raining";
export const weatherStore = store<Weather>("rising");
/** The cloud meter, in whole percent so it only re-renders when the number changes. */
export const meterStore = store<number>(30);
