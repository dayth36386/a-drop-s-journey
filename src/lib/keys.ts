import { CLOUD_C, FALL_TOP, height } from "./island";

type V3 = [number, number, number];

/** Everything the 3D stage shows at one moment of the story. Scrolling blends from one key to the next. */
export type Key = {
  /** camera position and the point it looks at */
  pos: V3;
  look: V3;
  /** what to centre on tall phone screens, where nothing sits beside the subject (defaults to `look`) */
  focus: V3;
  /** where Drip is */
  drop: V3;
  fov: number;
  /** pans the camera so the subject sits right of the text on wide screens (scene units) */
  shift: number;
  /** Drip: 0 hidden, 1 shown; 0 a drop of water, 1 a little puff of vapour */
  dropShow: number;
  dropVapour: number;
  /** ice cube and vapour puff beside Drip, for the three forms of water */
  states: number;
  /** how strongly the Sun heats the sea */
  heat: number;
  /** vapour rising from the sea and from the forest */
  vapour: number;
  transp: number;
  /** the wisp of cloud leading up to the big one, and the big one: how grown, how grey */
  trail: number;
  cloud: number;
  dark: number;
  rain: number;
  /** little streams running down the mountain */
  runoff: number;
  /** how full and bright the river and waterfall look */
  flow: number;
  /** drops seeping into the ground, and the glow of the groundwater layer on the cut face */
  soak: number;
  ground: number;
  /** arrows round the whole cycle */
  arrows: number;
  /** how much each floating label shows */
  lab: Record<LabelId, number>;
  /** gentle drifting while the reader rests on the opening and closing views */
  idle: number;
  /** 1 = the playground's simulation drives the weather */
  user: number;
};

/** Names that float next to things on the stage. */
export const LABEL_IDS = [
  "sun",
  "sea",
  "cloud",
  "mountain",
  "river",
  "waterfall",
  "mangrove",
  "city",
  "groundwater",
  "evaporation",
  "transpiration",
  "condensation",
  "precipitation",
  "runoff",
  "infiltration",
  "drop",
  "ice",
  "liquid",
  "gas",
] as const;
export type LabelId = (typeof LABEL_IDS)[number];

const NO_LABELS = Object.fromEntries(LABEL_IDS.map((id) => [id, 0])) as Record<
  LabelId,
  number
>;

const BASE: Omit<Key, "pos" | "look" | "focus" | "drop" | "lab"> = {
  fov: 36,
  shift: 2.4,
  dropShow: 1,
  dropVapour: 0,
  states: 0,
  heat: 0.35,
  vapour: 0.15,
  transp: 0.1,
  trail: 0,
  cloud: 0.55,
  dark: 0.1,
  rain: 0,
  runoff: 0,
  flow: 0.45,
  soak: 0,
  ground: 0.2,
  arrows: 0,
  idle: 0,
  user: 0,
};

const key = (
  k: Partial<Omit<Key, "lab">> &
    Pick<Key, "pos" | "look" | "drop"> & { lab?: LabelId[] },
): Key => ({
  ...BASE,
  focus: k.look,
  ...k,
  lab: {
    ...NO_LABELS,
    ...Object.fromEntries((k.lab ?? []).map((id) => [id, 1])),
  },
});

/** a point resting on the ground (or water) at x, z */
const onGround = (x: number, z: number, lift = 0.16): V3 => [
  x,
  Math.max(height(x, z), 0) + lift,
  z,
];

const SEA_DROP: V3 = [-3.1, 0.17, 2.4];
const [cx, cy, cz] = CLOUD_C;

export const KEYS = {
  hero: key({
    pos: [-1.2, 7.6, 15.8],
    look: [0.5, 1.3, 0],
    focus: [0.6, 1.6, 0],
    drop: SEA_DROP,
    shift: 3.3,
    idle: 1,
  }),
  sea: key({
    pos: [-6.6, 2.2, 8.6],
    look: [-3.6, -0.25, 2.2],
    focus: [-3.4, -0.1, 2.4],
    drop: SEA_DROP,
    shift: 1.5,
    lab: ["sea", "drop"],
  }),
  states: key({
    pos: [-5.0, 1.35, 6.4],
    look: [-3.25, 0.32, 2.4],
    focus: [-3.1, 0.35, 2.4],
    drop: SEA_DROP,
    shift: 1.5,
    states: 1,
    lab: ["ice", "liquid", "gas"],
  }),
  warm: key({
    pos: [-1.4, 3.4, 12.2],
    look: [-5.2, 2.6, -1.2],
    focus: [-5.0, 2.0, -0.6],
    drop: SEA_DROP,
    shift: 1.6,
    heat: 1,
    vapour: 0.25,
    lab: ["sun", "sea"],
  }),
  vapour: key({
    pos: [-2.4, 3.6, 11.4],
    look: [-2.8, 2.2, 0.2],
    focus: [-2.8, 2.0, 0.6],
    drop: [-3.0, 1.9, 1.5],
    dropVapour: 1,
    shift: 1.8,
    heat: 1,
    vapour: 1,
    trail: 0.7,
    lab: ["evaporation"],
  }),
  plants: key({
    pos: [3.3, 4.1, 10.0],
    look: [0.7, 1.0, 0.5],
    focus: [0.7, 1.2, 0.6],
    drop: [-0.9, 2.9, 0.8],
    dropVapour: 1,
    shift: 1.5,
    heat: 0.9,
    vapour: 0.6,
    transp: 1,
    trail: 0.85,
    lab: ["transpiration"],
  }),
  cool: key({
    pos: [0.0, 5.3, 9.8],
    look: [2.3, 4.35, -0.8],
    focus: [2.6, 4.4, -0.8],
    drop: [1.0, 4.35, -0.1],
    dropVapour: 0.55,
    shift: 1.4,
    heat: 0.7,
    vapour: 0.6,
    trail: 1,
    cloud: 0.8,
    dark: 0.15,
    lab: ["condensation", "cloud"],
  }),
  cloudGrey: key({
    pos: [0.6, 5.0, 9.0],
    look: [cx - 0.4, cy - 0.15, cz],
    focus: [cx, cy, cz],
    drop: [cx - 1.2, cy - 0.45, cz + 1.25],
    dropVapour: 0.1,
    shift: 1.3,
    heat: 0.5,
    vapour: 0.3,
    trail: 1,
    cloud: 1,
    dark: 1,
  }),
  rain: key({
    pos: [-0.2, 3.9, 11.6],
    look: [2.9, 2.5, -0.5],
    focus: [3.0, 2.8, -0.5],
    drop: [2.45, 2.75, 0.55],
    shift: 1.6,
    heat: 0.3,
    vapour: 0.15,
    trail: 1,
    cloud: 1,
    dark: 1,
    rain: 1,
    flow: 0.6,
    lab: ["precipitation"],
  }),
  runoff: key({
    pos: [7.6, 3.6, 7.4],
    look: [3.2, 1.0, -0.2],
    focus: [3.3, 1.2, -0.2],
    drop: onGround(3.75, 0.25, 0.14),
    shift: 1.5,
    heat: 0.3,
    trail: 0.8,
    cloud: 1,
    dark: 0.8,
    rain: 0.6,
    runoff: 1,
    flow: 0.8,
    lab: ["runoff", "mountain"],
  }),
  waterfall: key({
    pos: [0.4, 1.8, 4.5],
    look: [2.45, 1.05, -0.25],
    focus: [2.45, 1.1, -0.2],
    drop: [FALL_TOP[0] - 0.12, 1.25, FALL_TOP[2] + 0.42],
    shift: 0.8,
    fov: 38,
    trail: 0.6,
    cloud: 0.9,
    dark: 0.5,
    rain: 0.2,
    runoff: 0.6,
    flow: 1,
    lab: ["waterfall"],
  }),
  river: key({
    pos: [-4.4, 2.6, 6.8],
    look: [-0.8, 0.2, 1.6],
    focus: [-0.8, 0.2, 1.7],
    drop: [-0.62, 0.17, 1.66],
    shift: 1.3,
    cloud: 0.8,
    dark: 0.3,
    flow: 1,
    lab: ["river", "mangrove", "city"],
  }),
  soak: key({
    pos: [2.2, 0.35, 9.2],
    look: [1.7, -0.45, 3.2],
    focus: [1.7, -0.45, 3.4],
    drop: [1.55, -0.32, 4.02],
    shift: 1.2,
    cloud: 0.8,
    dark: 0.4,
    rain: 0.3,
    flow: 0.7,
    soak: 1,
    ground: 0.6,
    lab: ["infiltration"],
  }),
  groundwater: key({
    pos: [-0.2, 0.1, 9.4],
    look: [-0.3, -0.62, 3.2],
    focus: [-0.3, -0.62, 3.4],
    drop: [0.55, -0.7, 4.0],
    shift: 1.2,
    cloud: 0.7,
    dark: 0.2,
    flow: 0.7,
    soak: 0.7,
    ground: 1,
    lab: ["groundwater"],
  }),
  loop: key({
    pos: [-1.0, 7.4, 15.6],
    look: [0.4, 1.9, 0],
    focus: [0.5, 2.1, 0],
    drop: SEA_DROP,
    shift: 3.1,
    heat: 0.8,
    vapour: 0.8,
    transp: 0.5,
    trail: 1,
    cloud: 1,
    dark: 0.65,
    rain: 0.7,
    runoff: 0.6,
    flow: 1,
    soak: 0.5,
    ground: 0.6,
    arrows: 1,
    lab: [
      "evaporation",
      "transpiration",
      "condensation",
      "precipitation",
      "runoff",
      "groundwater",
    ],
  }),
  loopWide: key({
    pos: [9.0, 8.6, 13.0],
    look: [0.4, 1.6, 0],
    focus: [0.5, 1.9, 0],
    drop: SEA_DROP,
    shift: 3.2,
    heat: 0.7,
    vapour: 0.6,
    transp: 0.4,
    trail: 1,
    cloud: 1,
    dark: 0.5,
    rain: 0.5,
    runoff: 0.4,
    flow: 0.9,
    soak: 0.3,
    ground: 0.5,
    arrows: 0.7,
    idle: 0.6,
  }),
  where: key({
    pos: [-2.6, 9.4, 16.4],
    look: [0.4, 1.2, 0],
    focus: [0.5, 1.6, 0],
    drop: SEA_DROP,
    shift: 3.6,
    idle: 0.8,
  }),
  play: key({
    pos: [-0.8, 6.9, 15.9],
    look: [0.6, 2.4, 0],
    focus: [0.9, 2.6, 0],
    drop: SEA_DROP,
    shift: 2.8,
    user: 1,
  }),
  quiz: key({
    pos: [-6.5, 6.2, 13.6],
    look: [0.2, 1.4, 0],
    focus: [0.3, 1.7, 0],
    drop: SEA_DROP,
    shift: 3.2,
    idle: 0.8,
  }),
  finale: key({
    pos: [-3.2, 4.9, 13.6],
    look: [0.0, 1.9, 0],
    focus: [0.2, 2.1, 0],
    drop: onGround(-1.6, 1.0, 0.16),
    shift: 2.6,
    idle: 1,
  }),
} satisfies Record<string, Key>;

export type KeyName = keyof typeof KEYS;

const NUMERIC = Object.keys(BASE) as (keyof typeof BASE)[];
const VECTORS = ["pos", "look", "focus", "drop"] as const;

/** Blends key a towards key b by t (0..1) into `out`. */
export function mixKeys(a: Key, b: Key, t: number, out: Key) {
  for (const v of VECTORS)
    for (let i = 0; i < 3; i++) out[v][i] = a[v][i] + (b[v][i] - a[v][i]) * t;
  for (const f of NUMERIC) out[f] = a[f] + (b[f] - a[f]) * t;
  for (const id of LABEL_IDS)
    out.lab[id] = a.lab[id] + (b.lab[id] - a.lab[id]) * t;
  return out;
}

export const blankKey = (): Key => ({
  ...KEYS.hero,
  pos: [...KEYS.hero.pos],
  look: [...KEYS.hero.look],
  focus: [...KEYS.hero.focus],
  drop: [...KEYS.hero.drop],
  lab: { ...KEYS.hero.lab },
});
