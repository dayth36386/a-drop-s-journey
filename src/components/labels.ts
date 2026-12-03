import { UI, type Lang } from "@/lib/i18n";
import { LABEL_IDS, type LabelId } from "@/lib/keys";

/** How each label looks: places are plain, the stages of the cycle get the cycle's colours. */
const TONE: Record<LabelId, string> = {
  sun: "sun",
  sea: "plain",
  cloud: "plain",
  mountain: "plain",
  river: "plain",
  waterfall: "plain",
  mangrove: "plain",
  city: "plain",
  groundwater: "deep",
  evaporation: "up",
  transpiration: "leaf",
  condensation: "sky",
  precipitation: "sky",
  runoff: "water",
  infiltration: "deep",
  drop: "drop",
  ice: "plain",
  liquid: "plain",
  gas: "plain",
};

export const LABELS = LABEL_IDS.map((id) => ({ id, tone: TONE[id] }));

const FORMS = {
  th: { ice: "น้ำแข็ง · ของแข็ง", liquid: "น้ำ · ของเหลว", gas: "ไอน้ำ · แก๊ส" },
  en: { ice: "Ice · solid", liquid: "Water · liquid", gas: "Vapour · gas" },
};

export const labelText = (lang: Lang, id: LabelId) =>
  id === "ice" || id === "liquid" || id === "gas"
    ? FORMS[lang][id]
    : UI[lang].labels[id];

/** The label elements on the page, filled in by SceneLayer and read every frame by the stage. */
export const labelEls = new Map<LabelId, HTMLElement>();
