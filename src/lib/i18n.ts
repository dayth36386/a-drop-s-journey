export const LANGS = ["th", "en"] as const;
export type Lang = (typeof LANGS)[number];
export const DEFAULT_LANG: Lang = "th";

export const hasLang = (value: string): value is Lang =>
  (LANGS as readonly string[]).includes(value);

/** A string in every language the site speaks. */
export type Text = Record<Lang, string>;

const th = {
  brand: "การเดินทางของหยดน้ำ",
  title: "การเดินทางของหยดน้ำ: วัฏจักรของน้ำสำหรับเด็ก",
  description:
    "เที่ยวไปกับน้องหยดรอบเกาะ 3 มิติที่มีทั้งภูเขา ป่า และเมือง ดูน้ำระเหยขึ้นฟ้า กลายเป็นเมฆ ตกเป็นฝน ไหลลงแม่น้ำ ซึมลงดิน แล้วกลับสู่ทะเล ลองเร่งความร้อนของดวงอาทิตย์เอง แล้วมาทายกัน",
  /** headline lines, each split into phrases that must not break apart */
  heroLines: [["ตามน้องหยด"], ["เที่ยวรอบ"], ["วัฏจักรของน้ำ"]],
  heroBody:
    "น้ำในแก้วของเราเคยเป็นเมฆ เคยเป็นเม็ดฝน และเคยไหลอยู่ในแม่น้ำ เลื่อนลงไปเที่ยวกับน้องหยด แล้วดูว่ามันเดินทางยังไง",
  start: "ออกเดินทาง",
  tapHint: "ลองแตะเมฆ ดวงอาทิตย์ ทะเล ต้นไม้ หรือน้องหยดดูสิ",
  loading: "กำลังเติมน้ำลงทะเล",
  stepOf: (i: number, n: number) => `ขั้นที่ ${i} จาก ${n}`,
  stepsLabel: (title: string) => `ขั้นตอนในหัวข้อ${title}`,
  goToStep: (i: number) => `ไปขั้นที่ ${i}`,
  fact: "รู้ไหม",
  navLabel: "หัวข้อ",
  nav: [
    { href: "#rise", label: "ลอยขึ้นฟ้า" },
    { href: "#clouds", label: "เมฆและฝน" },
    { href: "#flow", label: "ไหลกลับบ้าน" },
    { href: "#play", label: "ลองเล่น" },
  ],
  otherLang: "EN",
  otherLangLabel: "Read in English",
  labels: {
    sun: "ดวงอาทิตย์",
    sea: "ทะเล",
    cloud: "เมฆ",
    mountain: "ภูเขา",
    river: "แม่น้ำ",
    waterfall: "น้ำตก",
    mangrove: "ป่าชายเลน",
    city: "เมือง",
    groundwater: "น้ำใต้ดิน",
    evaporation: "การระเหย",
    transpiration: "การคายน้ำ",
    condensation: "การควบแน่น",
    precipitation: "หยาดน้ำฟ้า",
    runoff: "การไหลบ่า",
    infiltration: "การซึมลงดิน",
    drop: "น้องหยด",
  },
  play: {
    heat: "ความร้อนจากดวงอาทิตย์",
    cool: "แดดอ่อน",
    hot: "ร้อนจัด",
    cloudMeter: "น้ำในเมฆ",
    calm: "แดดอ่อนมาก น้ำแทบไม่ระเหยเลย ลองเร่งความร้อนดู",
    rising: "ไอน้ำกำลังลอยขึ้นไปรวมกันเป็นเมฆ",
    heavy: "เมฆเริ่มหนักและเป็นสีเทาแล้ว อีกนิดเดียว",
    raining: "ฝนตกแล้ว! น้ำไหลลงแม่น้ำกลับสู่ทะเล",
  },
  quiz: {
    correct: "ถูกต้อง!",
    wrong: "ยังไม่ใช่ ลองอีกที",
    score: (s: number, n: number) => `ตอบถูก ${s} จาก ${n} ข้อ`,
    perfect: "เก่งมาก ตอบถูกครบทุกข้อ!",
    reset: "เล่นใหม่",
  },
  where: {
    sea: "ทะเลและมหาสมุทร (น้ำเค็ม)",
    ice: "น้ำแข็งขั้วโลกและธารน้ำแข็ง",
    fresh: "น้ำจืดใต้ดิน ในแม่น้ำ บึง และในอากาศ",
    caption: "ถ้าน้ำทั้งโลกมี 100 หยด",
    count: (n: number) => `${n} หยด`,
  },
  skip: "ข้ามไปที่เนื้อหา",
  again: "เที่ยวอีกรอบ",
  madeBy: "ทำโดย",
};

const en: typeof th = {
  brand: "A Drop's Journey",
  title: "A Drop's Journey: the water cycle for kids",
  description:
    "Travel with Drip around a 3D island with mountains, forest and a city: watch water rise from the sea, turn into clouds, fall as rain, run down rivers, soak into the ground and flow back to the sea. Turn up the Sun yourself, then try the quiz.",
  heroLines: [["Follow Drip"], ["around the"], ["water cycle"]],
  heroBody:
    "The water in your glass has been a cloud, a raindrop and a river. Scroll down and follow Drip to see how it travels.",
  start: "Let's go",
  tapHint: "Try tapping the cloud, the Sun, the sea, a tree or Drip",
  loading: "Filling up the sea",
  stepOf: (i: number, n: number) => `Step ${i} of ${n}`,
  stepsLabel: (title: string) => `Steps in ${title}`,
  goToStep: (i: number) => `Go to step ${i}`,
  fact: "Did you know?",
  navLabel: "Sections",
  nav: [
    { href: "#rise", label: "Up to the sky" },
    { href: "#clouds", label: "Clouds and rain" },
    { href: "#flow", label: "Back home" },
    { href: "#play", label: "Play" },
  ],
  otherLang: "ไทย",
  otherLangLabel: "อ่านเป็นภาษาไทย",
  labels: {
    sun: "Sun",
    sea: "Sea",
    cloud: "Cloud",
    mountain: "Mountain",
    river: "River",
    waterfall: "Waterfall",
    mangrove: "Mangroves",
    city: "City",
    groundwater: "Groundwater",
    evaporation: "Evaporation",
    transpiration: "Transpiration",
    condensation: "Condensation",
    precipitation: "Precipitation",
    runoff: "Runoff",
    infiltration: "Soaking in",
    drop: "Drip",
  },
  play: {
    heat: "Heat from the Sun",
    cool: "Weak",
    hot: "Very hot",
    cloudMeter: "Water in the cloud",
    calm: "The Sun is weak, so hardly any water rises. Turn up the heat.",
    rising: "Water vapour is rising and gathering into a cloud.",
    heavy: "The cloud is getting heavy and grey. Almost there.",
    raining: "It's raining! The water runs into the river and back to the sea.",
  },
  quiz: {
    correct: "Right!",
    wrong: "Not quite, try again",
    score: (s: number, n: number) => `${s} of ${n} right`,
    perfect: "Brilliant, all of them right!",
    reset: "Play again",
  },
  where: {
    sea: "Seas and oceans (salty)",
    ice: "Ice at the poles and in glaciers",
    fresh: "Fresh water underground, in rivers and lakes, and in the air",
    caption: "If all the water on Earth were 100 drops",
    count: (n: number) => (n === 1 ? "1 drop" : `${n} drops`),
  },
  skip: "Skip to content",
  again: "Go round again",
  madeBy: "Made by",
};

export const UI = { th, en };
