import type { Text } from "./i18n";
import type { KeyName } from "./keys";

export type Step = { key: KeyName; title: Text; body: Text };

export type Section = {
  id: string;
  title: Text;
  intro: Text;
  /** sections told step by step as the reader scrolls */
  steps?: Step[];
  fact?: Text;
  /** small print, e.g. that the picture is not to scale */
  note?: Text;
};

export const LESSONS: Section[] = [
  {
    id: "home",
    title: { th: "บ้านของน้องหยด", en: "Drip's home" },
    intro: {
      th: "น้องหยดเป็นหยดน้ำเล็กๆ ที่อาศัยอยู่ในทะเลรอบเกาะนี้",
      en: "Drip is a little drop of water who lives in the sea around this island.",
    },
    steps: [
      {
        key: "sea",
        title: { th: "น้ำส่วนใหญ่อยู่ในทะเล", en: "Most water is in the sea" },
        body: {
          th: "ทะเลกว้างใหญ่และลึกมาก ใต้ผิวน้ำมีปะการังและปลาอาศัยอยู่ น้ำทะเลมีรสเค็มเพราะมีเกลือละลายอยู่",
          en: "The sea is huge and deep, with coral and fish under the waves. Sea water tastes salty because salt is mixed into it.",
        },
      },
      {
        key: "states",
        title: { th: "น้ำแปลงร่างได้ 3 แบบ", en: "Water has three forms" },
        body: {
          th: "น้ำเป็นของแข็งได้ คือน้ำแข็ง เป็นของเหลวได้ คือน้ำที่เราดื่ม และเป็นแก๊สได้ คือไอน้ำที่มองไม่เห็น การแปลงร่างนี้แหละที่พาน้องหยดเดินทาง",
          en: "Water can be a solid (ice), a liquid (the water we drink) or a gas (water vapour, which we can't see). Changing form is how Drip gets around.",
        },
      },
    ],
    note: {
      th: "เกาะในภาพย่อส่วนไว้ให้เห็นทุกอย่างพร้อมกัน ของจริงเมฆอยู่สูงกว่านี้มาก",
      en: "The island is shrunk so everything fits in one view. Real clouds float much higher.",
    },
  },
  {
    id: "rise",
    title: { th: "ลอยขึ้นฟ้า", en: "Up to the sky" },
    intro: {
      th: "น้ำขึ้นไปบนฟ้าได้ยังไง ทั้งที่ไม่มีปีก",
      en: "How does water get up into the sky without wings?",
    },
    steps: [
      {
        key: "warm",
        title: { th: "แดดอุ่นผิวน้ำ", en: "The Sun warms the sea" },
        body: {
          th: "แสงแดดทำให้น้ำที่ผิวทะเลอุ่นขึ้น ยิ่งแดดแรงและลมพัด น้ำก็ยิ่งระเหยเร็ว",
          en: "Sunlight warms the water at the top of the sea. The stronger the Sun and the windier the day, the faster water rises.",
        },
      },
      {
        key: "vapour",
        title: { th: "การระเหย", en: "Evaporation" },
        body: {
          th: "น้ำที่อุ่นพอจะกลายเป็นไอน้ำ ซึ่งเบาและลอยขึ้นไปในอากาศ น้องหยดก็แปลงร่างเป็นไอน้ำลอยขึ้นไปด้วย",
          en: "Warm water turns into water vapour, which is light and floats up into the air. Drip turns into vapour and floats up too.",
        },
      },
      {
        key: "plants",
        title: { th: "การคายน้ำ", en: "Transpiration" },
        body: {
          th: "ต้นไม้ดูดน้ำจากดินผ่านราก แล้วปล่อยไอน้ำออกทางรูเล็กๆ ใต้ใบที่เรียกว่าปากใบ ป่าทั้งผืนจึงช่วยส่งน้ำขึ้นฟ้าด้วย",
          en: "Plants drink water through their roots and breathe out vapour through tiny holes in their leaves, called stomata. A whole forest sends water up too.",
        },
      },
    ],
    fact: {
      th: "ไอน้ำมองไม่เห็นนะ ควันขาวๆ ที่พุ่งจากกาต้มน้ำ จริงๆ คือหยดน้ำจิ๋วที่เย็นตัวลงแล้ว",
      en: "You can't see water vapour. The white cloud above a kettle is really tiny droplets that have already cooled down.",
    },
  },
  {
    id: "clouds",
    title: { th: "เมฆและฝน", en: "Clouds and rain" },
    intro: {
      th: "ยิ่งสูงขึ้นไป อากาศยิ่งเย็น แล้วไอน้ำก็เปลี่ยนไปอีกครั้ง",
      en: "The higher you go, the colder the air, and the vapour changes again.",
    },
    steps: [
      {
        key: "cool",
        title: { th: "การควบแน่น", en: "Condensation" },
        body: {
          th: "บนที่สูงอากาศเย็น ไอน้ำจึงกลับเป็นหยดน้ำจิ๋วเกาะอยู่รอบฝุ่นเล็กๆ ในอากาศ หยดจิ๋วนับล้านรวมกันเป็นเมฆ",
          en: "High up the air is cold, so vapour turns back into tiny droplets around specks of dust. Millions of them together make a cloud.",
        },
      },
      {
        key: "cloudGrey",
        title: { th: "เมฆอุ้มน้ำ", en: "The cloud fills up" },
        body: {
          th: "หยดน้ำในเมฆชนกันแล้วรวมเป็นหยดใหญ่ขึ้นเรื่อยๆ เมฆที่อุ้มน้ำมากจะหนาและเป็นสีเทาเข้ม",
          en: "Droplets in the cloud bump together and grow bigger. A cloud full of water gets thick and dark grey.",
        },
      },
      {
        key: "rain",
        title: { th: "หยาดน้ำฟ้า", en: "Precipitation" },
        body: {
          th: "เมื่อหยดน้ำหนักจนอากาศพยุงไว้ไม่ไหว ก็ตกลงมาเป็นฝน ที่ที่หนาวมากอาจตกลงมาเป็นหิมะหรือลูกเห็บ",
          en: "When the drops get too heavy for the air to hold, they fall as rain. Where it's very cold they can fall as snow or hail.",
        },
      },
    ],
    fact: {
      th: "เม็ดฝนจริงๆ ไม่ได้เป็นรูปหยดน้ำแบบน้องหยด เม็ดเล็กกลมดิก ส่วนเม็ดใหญ่จะแบนด้านล่างคล้ายขนมปังแฮมเบอร์เกอร์",
      en: "Real raindrops aren't shaped like Drip. Small ones are round, and big ones get flat underneath, like a burger bun.",
    },
  },
  {
    id: "flow",
    title: { th: "ไหลกลับบ้าน", en: "Back home" },
    intro: {
      th: "น้ำฝนที่ตกบนภูเขาจะหาทางกลับลงทะเลเสมอ",
      en: "Rain that falls on the mountains always finds its way back down to the sea.",
    },
    steps: [
      {
        key: "runoff",
        title: { th: "การไหลบ่า", en: "Runoff" },
        body: {
          th: "น้ำฝนไหลลงตามความลาดของภูเขา รวมกันเป็นลำธารสายเล็กๆ แล้วไหลไปรวมกันเป็นสายใหญ่ ส่วนในเมือง น้ำฝนไหลจากหลังคาและถนนลงท่อระบายน้ำ แล้วไหลไปลงแม่น้ำ",
          en: "Rain runs down the slopes of the mountain, joins up into little streams, and the streams join into bigger ones. In the city, rain runs off roofs and roads into the drains, and on into the river.",
        },
      },
      {
        key: "waterfall",
        title: { th: "น้ำตก", en: "The waterfall" },
        body: {
          th: "ตรงที่ลำน้ำไหลมาถึงหน้าผา น้ำจะตกลงมาเป็นน้ำตก แล้วไหลต่อไปเป็นแม่น้ำ",
          en: "Where a stream reaches the edge of a cliff, the water tumbles down as a waterfall, then carries on as a river.",
        },
      },
      {
        key: "river",
        title: { th: "แม่น้ำสู่ทะเล", en: "River to the sea" },
        body: {
          th: "แม่น้ำคดเคี้ยวผ่านเมืองไปจนถึงปากแม่น้ำ ที่นั่นมีป่าชายเลนที่โตได้ในน้ำกร่อย แล้วน้ำจืดก็ไหลลงไปรวมกับทะเล",
          en: "The river winds past the city to its mouth, where mangroves grow in water that is part fresh, part salty. Then it joins the sea.",
        },
      },
    ],
    fact: {
      th: "ป่าชายเลนมีรากโผล่พ้นน้ำเหมือนขาโต๊ะ ช่วยกันคลื่นไม่ให้กัดเซาะชายฝั่ง และเป็นบ้านของปูและลูกปลา",
      en: "Mangroves stand on roots like stilts. They shelter the coast from waves and are home to crabs and baby fish.",
    },
  },
  {
    id: "ground",
    title: { th: "ใต้ผืนดิน", en: "Under the ground" },
    intro: {
      th: "ไม่ใช่น้ำทุกหยดจะไหลไปตามแม่น้ำ บางส่วนแอบมุดลงดิน",
      en: "Not every drop runs off down a river. Some of it sneaks into the ground.",
    },
    steps: [
      {
        key: "soak",
        title: { th: "การซึมลงดิน", en: "Soaking in" },
        body: {
          th: "น้ำฝนซึมผ่านช่องว่างเล็กๆ ระหว่างเม็ดดินและทราย ลึกลงไปเรื่อยๆ เหมือนน้ำที่ซึมลงฟองน้ำ แต่ถนนและตึกในเมืองไม่ยอมให้น้ำซึม น้ำจึงขังจนท่วมได้ง่าย สวนและต้นไม้ช่วยให้น้ำซึมลงดินได้",
          en: "Rain seeps through the tiny gaps between grains of soil and sand, deeper and deeper, like water into a sponge. Roads and buildings don't let it through, so city streets flood easily. Parks and trees help it sink in.",
        },
      },
      {
        key: "groundwater",
        title: { th: "น้ำใต้ดิน", en: "Groundwater" },
        body: {
          th: "ลึกลงไปมีชั้นที่น้ำขังอยู่เต็มช่องว่าง เรียกว่าน้ำใต้ดิน มันค่อยๆ ไหลอย่างช้ามากจนออกสู่แม่น้ำและทะเล",
          en: "Deep down there's a layer where every gap is full of water. This is groundwater. It creeps very slowly towards rivers and the sea.",
        },
      },
    ],
    fact: {
      th: "บ่อน้ำบาดาลคือการเจาะลงไปถึงชั้นน้ำใต้ดินแล้วสูบน้ำขึ้นมาใช้ หลายหมู่บ้านในไทยมีน้ำใช้ได้เพราะน้ำใต้ดินนี่แหละ",
      en: "A well is a hole dug down to the groundwater so people can pump it up. Many villages get their water this way.",
    },
  },
  {
    id: "loop",
    title: { th: "วนครบรอบ", en: "All the way round" },
    intro: {
      th: "น้องหยดกลับถึงทะเลแล้ว แต่การเดินทางยังไม่จบ",
      en: "Drip is back in the sea, but the journey isn't over.",
    },
    steps: [
      {
        key: "loop",
        title: { th: "วัฏจักรของน้ำ", en: "The water cycle" },
        body: {
          th: "ระเหย ควบแน่น ตกเป็นฝน ไหลกลับลงทะเล แล้วก็เริ่มใหม่ วนไปเรื่อยๆ ไม่มีวันจบ จึงเรียกว่าวัฏจักร",
          en: "Rising, cooling into clouds, falling as rain, flowing back to the sea, then starting again, round and round forever. That's why it's called a cycle.",
        },
      },
      {
        key: "loopWide",
        title: { th: "น้ำชุดเดิมตลอดกาล", en: "The same water, always" },
        body: {
          th: "น้ำบนโลกไม่ได้หายไปไหน และแทบไม่มีน้ำใหม่เพิ่มขึ้นมา มันแค่เดินทางวนไปวนมา น้ำในแก้วของเราจึงเคยไปเที่ยวมาแล้วนับครั้งไม่ถ้วน",
          en: "Earth's water doesn't disappear, and almost no new water is made. It just keeps travelling round, so the water in your glass has made this trip countless times.",
        },
      },
    ],
    fact: {
      th: "น้ำที่เราดื่มวันนี้ อาจเคยเป็นน้ำที่ไดโนเสาร์ดื่มเมื่อหลายล้านปีก่อน",
      en: "The water you drink today might once have been drunk by a dinosaur, millions of years ago.",
    },
  },
];

/** The play-with-it section */
export const PLAY = {
  title: { th: "ลองเป็นดวงอาทิตย์", en: "Be the Sun" },
  intro: {
    th: "เลื่อนปรับความร้อน แล้วดูว่าต้องร้อนแค่ไหนเมฆถึงจะอุ้มน้ำจนฝนตก",
    en: "Slide the heat up and down, and see how hot it has to be before the cloud fills up and rain falls.",
  },
} satisfies Record<string, Text>;

export const WHERE = {
  title: { th: "น้ำบนโลกอยู่ที่ไหน", en: "Where is Earth's water?" },
  intro: {
    th: "น้ำเกือบทั้งหมดเป็นน้ำเค็มในทะเล น้ำจืดที่เราดื่มและใช้ได้มีน้อยนิดเดียว เราจึงต้องช่วยกันใช้อย่างประหยัด",
    en: "Almost all of it is salty sea water. The fresh water we can drink and use is only a tiny part, so it's worth looking after.",
  },
  note: {
    th: "ตัวเลขปัดให้ดูง่าย ของจริงทะเลราว 97 ส่วน น้ำแข็งราว 2 ส่วน และน้ำจืดที่เหลือราว 1 ส่วน",
    en: "Rounded to make it easy: about 97 parts sea, about 2 parts ice, and about 1 part everything else.",
  },
} satisfies Record<string, Text>;

export const QUIZ_TITLE = {
  title: { th: "มาทายกัน", en: "Quiz time" },
  intro: {
    th: "จำได้ไหมว่าน้องหยดเดินทางยังไง",
    en: "Do you remember how Drip travelled?",
  },
} satisfies Record<string, Text>;

export type Question = {
  q: Text;
  choices: Text[];
  answer: number;
  why: Text;
};

export const QUIZ: Question[] = [
  {
    q: {
      th: "น้ำในทะเลขึ้นไปอยู่บนฟ้าได้ยังไง",
      en: "How does sea water get up into the sky?",
    },
    choices: [
      { th: "ปลาพ่นขึ้นไป", en: "Fish spray it up" },
      {
        th: "แดดทำให้น้ำระเหยเป็นไอน้ำ",
        en: "The Sun turns it into vapour",
      },
      { th: "เครื่องบินขนขึ้นไป", en: "Planes carry it up" },
    ],
    answer: 1,
    why: {
      th: "แสงแดดทำให้น้ำอุ่นขึ้นจนกลายเป็นไอน้ำที่ลอยขึ้นไป เรียกว่าการระเหย",
      en: "Sunlight warms the water until it turns into vapour and floats up. That's evaporation.",
    },
  },
  {
    q: { th: "เมฆทำมาจากอะไร", en: "What is a cloud made of?" },
    choices: [
      { th: "สำลีลอยฟ้า", en: "Floating cotton wool" },
      { th: "ควันจากไฟ", en: "Smoke from fires" },
      { th: "หยดน้ำจิ๋วจำนวนมาก", en: "Lots of tiny water droplets" },
    ],
    answer: 2,
    why: {
      th: "ไอน้ำเจออากาศเย็นข้างบนแล้วกลายเป็นหยดน้ำจิ๋ว รวมกันเป็นเมฆ เรียกว่าการควบแน่น",
      en: "Vapour meets cold air high up and turns into tiny droplets that gather into a cloud. That's condensation.",
    },
  },
  {
    q: {
      th: "ต้นไม้ปล่อยไอน้ำออกมาทางไหน",
      en: "How do plants let out water vapour?",
    },
    choices: [
      { th: "รูเล็กๆ ที่ใบ", en: "Tiny holes in their leaves" },
      { th: "ทางราก", en: "Through their roots" },
      { th: "ทางดอก", en: "Through their flowers" },
    ],
    answer: 0,
    why: {
      th: "ต้นไม้ปล่อยไอน้ำทางปากใบที่ใบ เรียกว่าการคายน้ำ",
      en: "Plants breathe out vapour through tiny holes in their leaves. That's transpiration.",
    },
  },
  {
    q: {
      th: "น้ำฝนที่ซึมลงไปลึกๆ ในดินเรียกว่าอะไร",
      en: "What do we call rain that soaks deep into the ground?",
    },
    choices: [
      { th: "ลูกเห็บ", en: "Hail" },
      { th: "น้ำใต้ดิน", en: "Groundwater" },
      { th: "ไอน้ำ", en: "Water vapour" },
    ],
    answer: 1,
    why: {
      th: "น้ำที่ซึมลงไปขังอยู่ในชั้นดินเรียกว่าน้ำใต้ดิน คนเจาะบ่อบาดาลเพื่อสูบขึ้นมาใช้",
      en: "Water stored deep in the ground is groundwater. People dig wells to pump it up.",
    },
  },
];

export const FINALE = {
  title: { th: "ทุกหยดมีค่า", en: "Every drop counts" },
  body: {
    th: "น้ำจืดที่ใช้ได้มีน้อย ช่วยน้องหยดด้วยการปิดก๊อกตอนแปรงฟัน ใช้น้ำเท่าที่จำเป็น และไม่ทิ้งขยะลงแม่น้ำ",
    en: "There isn't much fresh water to go round. Help Drip by turning off the tap while you brush your teeth, using only what you need, and keeping rubbish out of rivers.",
  },
} satisfies Record<string, Text>;
