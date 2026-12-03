# A Drop's Journey (การเดินทางของหยดน้ำ)

A scroll-along 3D lesson for kids on the water cycle, in Thai and English.

**Live site:** https://a-drop-s-journey.vercel.app (Thai at
[/th](https://a-drop-s-journey.vercel.app/th), English at
[/en](https://a-drop-s-journey.vercel.app/en))

<p align="center">
  <a href="https://a-drop-s-journey.vercel.app/en">
    <img src="docs/demo.webp" width="800" alt="Scrolling through the lessons: Drip in the sea, vapour rising to the cloud, rain on the mountains, the river running past the city, groundwater on the island's cut face, and arrows round the whole cycle">
  </a>
</p>

Made by [Dechawiwatwong Detchang](https://github.com/dayth36386).

Drip, a little drop of water, travels round a floating island on a bright, sunny day. The island has a sea with coral and fish, limestone mountains, a forest, a waterfall, and a small city on the river plain. As you scroll, Drip goes through:

- the sea, and the three forms of water
- evaporation from the sea and transpiration from the forest
- condensation into a cloud, and rain
- runoff down the mountain and off the city's roofs and roads, the waterfall, the river past the city and the mangroves
- soaking into the ground and the groundwater layer, seen on the island's cut face, and why paved cities flood while parks and trees help water soak in
- the whole cycle, round and round

Then comes a picture of all Earth's water as 100 drops, a playground where you set the Sun's heat and watch the cloud fill up until it rains, and a short quiz.

## Screenshots

<p align="center">
  <img src="docs/screenshots/loop.jpg" width="800" alt="The floating island on a bright day, with arrows round the whole water cycle: vapour rising from the sea, rain from the cloud, and the river running past the city back to the sea">
</p>

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/hero-en.jpg" alt="Opening view in English: the island with its glass-sided sea, waterfall, city and a white cloud"></td>
    <td width="50%"><img src="docs/screenshots/rain.jpg" alt="A dark grey cloud raining on the mountains above the city, with Drip falling in the rain"></td>
  </tr>
  <tr>
    <td align="center">The island</td>
    <td align="center">Rain on the mountains (Thai)</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/river-en.jpg" alt="The river winding past the city to the mangroves and the sea, with labels for the river, the city and the mangroves"></td>
    <td width="50%"><img src="docs/screenshots/soak.jpg" alt="Drip soaking down through the soil under the city, seen on the island's cut face"></td>
  </tr>
  <tr>
    <td align="center">River to the sea</td>
    <td align="center">Soaking into the ground (Thai)</td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/play-th.jpg" width="50%" alt="The playground in Thai, with the heat slider and the cloud meter"></td>
  </tr>
  <tr>
    <td colspan="2" align="center">Be the Sun (Thai)</td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/mobile-hero.jpg" width="260" alt="Opening page on a phone, in Thai">
  &nbsp;
  <img src="docs/screenshots/mobile-states.jpg" width="260" alt="Drip with an ice cube and a puff of vapour, showing the three forms of water, on a phone">
</p>

## How it works

- **One height function shapes the whole island** ([island.ts](src/lib/island.ts)): seabed, beach, the green hill, the limestone towers, the waterfall pool and the river channel. Trees, streams, labels and shaders all read the same function, so everything sits where it should.
- **The city is laid out on the same map.** A `cityness` field marks the flat land beside the river. It is cut into blocks, and a small hash picks which blocks are parks. The terrain shader paints roads, pavements and parks from the same grid and the same hash, so the buildings, park trees and streets line up. Taller buildings gather downtown, and some roofs have blue water tanks.
- **The sea is see-through at the cut.** The sea surface, the glass side and the seabed share a height map, so you see coral and fish under the waves. The soil, rock and the glinting groundwater layer are drawn on the cut face by a shader ([shaders.ts](src/components/shaders.ts)).
- **Streams find their own way down.** Little streams start on the slopes and walk downhill until they reach the river or the sea.
- **Scrolling blends between scene keys** ([keys.ts](src/lib/keys.ts)). Each lesson step names a key: camera, where Drip is, how hot the Sun is, how grown and grey the cloud is, rain, runoff and so on. [ScrollDirector](src/components/ScrollDirector.tsx) maps scroll position to keys.
- **The playground runs a tiny weather model**: heat lifts water into the cloud, a full cloud rains until it is light again, and the river swells while it rains.

## Stack

- Next.js 16 (App Router, `/th` and `/en`)
- React 19
- three.js with React Three Fiber and postprocessing
- Tailwind CSS 4
- Fonts: Itim and Noto Sans Thai Looped

## Getting started

```bash
npm install
npm run dev
```

Open http://localhost:3000. It redirects to `/th` or `/en` to match the browser's language.

In development, add `?k=<key>` (for example `/th?k=rain`) to freeze the stage on one scene key.

## Scripts

| Script                 | What it does                          |
| ---------------------- | ------------------------------------- |
| `npm run dev`          | Development server                    |
| `npm run build`        | Production build                      |
| `npm run lint`         | ESLint                                |
| `npm run format:check` | Prettier check (`format` to fix)      |
| `npm run typecheck`    | Generate route types, then type-check |

Husky runs ESLint and Prettier on staged files before each commit.

## Project layout

```
src/
  app/[lang]/        page and layout for /th and /en
  components/
    Scene.tsx        the 3D stage: island, city, sea, reef, plants, water, clouds, rain, Drip, labels
    shaders.ts       sky, sea, glass side, cut face, streets, buildings, streams, clouds, rain, vapour
    labels.ts        names that float next to things on the stage
    ScrollDirector   scroll position to scene keys and lesson steps
    StepPanel, Playground, Quiz, LangSwitch
  lib/
    content.ts       all lesson text, in Thai and English
    i18n.ts          interface text, in Thai and English
    island.ts        the island's shape, river, waterfall, city grid and cloud positions
    keys.ts          scene keys
    timeline.ts      state shared between the page and the render loop
```

## Deployment

GitHub Actions runs lint, format and type checks on every push, then deploys
to Vercel: `main` goes to production and any other branch gets a preview link.
The workflow needs this site's Vercel project IDs (at the top of
[ci.yml](.github/workflows/ci.yml)) and a `VERCEL_TOKEN` repository secret.
Vercel's own Git deployments are turned off in `vercel.json` so each push
builds once.

## Credits

Thank you to the people whose work this site builds on.

- **Fonts** are [Itim](https://fonts.google.com/specimen/Itim) by Cadson Demak and [Noto Sans Thai Looped](https://fonts.google.com/noto/specimen/Noto+Sans+Thai+Looped) by Google. Both use the SIL Open Font License 1.1 and are served through `next/font`.
- **3D and effects** use [three.js](https://threejs.org) and [React Three Fiber](https://github.com/pmndrs/react-three-fiber) (MIT), plus [postprocessing](https://github.com/pmndrs/postprocessing) (Zlib).
- **The site itself** is built with [Next.js](https://nextjs.org), [React](https://react.dev) and [Tailwind CSS](https://tailwindcss.com) (MIT).

Everything else was written for this project: the code, the island, the city and their shaders, Drip, and the lessons in Thai and English. There are no image or model files to download: the whole island is built in the browser.
