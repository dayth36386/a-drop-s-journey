"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Bloom,
  EffectComposer,
  ToneMapping,
} from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  A,
  B,
  BOTTOM,
  CITY_CELL,
  CITY_O,
  cityCell,
  cityness,
  CLOUD_BASE,
  CLOUD_C,
  coast,
  FALL_BOTTOM,
  FALL_TOP,
  fbm,
  height,
  islandRho,
  isPark,
  MAP,
  nearRiver,
  outlinePoint,
  POOL,
  POOL_R,
  POOL_Y,
  RIVER,
  riverSurface,
  riverWidth,
  rng,
  ROAD,
  slope,
  SUN_POS,
  TAU,
  WATER_TABLE,
} from "@/lib/island";
import { blankKey, KEYS, LABEL_IDS, mixKeys, type Key } from "@/lib/keys";
import {
  meterStore,
  play,
  timeline,
  weatherStore,
  type Weather,
} from "@/lib/timeline";
import { labelEls } from "./labels";
import {
  arrowMaterial,
  buildingMaterial,
  cloudMaterial,
  dropMaterial,
  rainMaterial,
  seaMaterial,
  seaSideMaterial,
  seepMaterial,
  skyMaterial,
  streamMaterial,
  sunMaterial,
  terrainMaterial,
  vapourMaterial,
  wallMaterial,
} from "./shaders";
import { glowTexture } from "./textures";

const SUN_V = new THREE.Vector3(...SUN_POS);
const SUN_DIR = SUN_V.clone().normalize();

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(Math.max(t, 0), 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const srgb = (hex: string) => new THREE.Color(hex);

/* ------------------------------------------------------------------ state shared by the render loop */
/** What the weather and water are doing this frame: the story's key, or the playground's model when it takes over. */
const eff = {
  heat: 0,
  vapour: 0,
  transp: 0,
  trail: 0,
  cloud: 0,
  dark: 0,
  rain: 0,
  runoff: 0,
  flow: 0,
  soak: 0,
  ground: 0,
};
const live = {
  key: blankKey(),
  target: blankKey(),
  started: false,
  simRain: 0,
  simFlow: 0.4,
  lastReport: 0,
  drop: new THREE.Vector3(),
};

/** What a tap on the island has set going. Times are on the render clock, in seconds. */
const fx = {
  now: 0,
  rainAt: -99, // the cloud was tapped: a short shower
  heatAt: -99, // the Sun was tapped: a burst of sunshine
  jumpAt: -99, // Drip was tapped: a hop
  rain: 0,
  heat: 0,
};
/** Rings spreading on the sea where it was tapped. */
const ripples: { x: number; z: number; at: number }[] = [];
const RIPPLES = 10;
function addRipple(x: number, z: number) {
  ripples.push({ x, z, at: fx.now }, { x, z, at: fx.now + 0.25 });
  while (ripples.length > RIPPLES) ripples.shift();
}
/** Trees and buildings wobbling after a tap: instance index to tap time. */
const bounces = {
  trees: new Map<number, number>(),
  buildings: new Map<number, number>(),
};
/** Meshes a tap can land on. */
const pick = {
  ground: null as THREE.Mesh | null,
  trees: null as THREE.InstancedMesh | null,
  buildings: null as THREE.InstancedMesh | null,
};
/** The mouse, for the gentle lean of the view on computers. */
const pointer = { fine: false, x: 0, y: 0, sx: 0, sy: 0 };

/** Uniforms shared by many materials; mutated once per frame. */
const U = {
  time: { value: 0 },
  heat: { value: 0 },
  sunDir: { value: SUN_DIR.clone() },
  vapour: { value: 0 },
  transp: { value: 0 },
  trail: { value: 0 },
  cloud: { value: 0 },
  dark: { value: 0 },
  rain: { value: 0 },
  runoff: { value: 0 },
  flow: { value: 0 },
  soak: { value: 0 },
  ground: { value: 0 },
  arrows: { value: 0 },
  dropOpacity: { value: 1 },
  px: { value: 800 },
  height: { value: null as unknown as THREE.Texture },
};

function keyAtScroll(y: number, out: Key) {
  const anchors = timeline.anchors;
  let i = 0;
  while (i < anchors.length - 1 && y >= anchors[i + 1].y) i++;
  const from = KEYS[anchors[i].key];
  if (i >= anchors.length - 1) return mixKeys(from, from, 0, out);
  const to = KEYS[anchors[i + 1].key];
  const span = Math.max(anchors[i + 1].y - anchors[i].y, 1);
  return mixKeys(from, to, smooth(clamp01((y - anchors[i].y) / span)), out);
}

/** Works out where everything is this frame. Runs before every other frame callback. */
function Director() {
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.1);
    const t = state.clock.elapsedTime;
    const target = timeline.pinned
      ? mixKeys(KEYS[timeline.pinned], KEYS[timeline.pinned], 0, live.target)
      : keyAtScroll(timeline.scrollY, live.target);
    const k =
      !live.started || timeline.reducedMotion ? 1 : 1 - Math.exp(-dt * 3.2);
    live.started = true;
    const key = mixKeys(live.key, target, k, live.key);

    // the playground's little weather model: heat lifts water into the cloud, a full cloud rains it out
    const evap = Math.pow(play.heat, 1.4);
    play.cloudWater = clamp01(
      play.cloudWater + (evap * 0.13 - (play.raining ? 0.22 : 0) - 0.012) * dt,
    );
    if (!play.raining && play.cloudWater > 0.9) play.raining = true;
    if (play.raining && play.cloudWater < 0.2) play.raining = false;
    live.simRain +=
      ((play.raining ? 1 : 0) - live.simRain) * (1 - Math.exp(-dt * 1.6));
    live.simFlow +=
      (0.35 + 0.65 * live.simRain - live.simFlow) * (1 - Math.exp(-dt * 0.8));
    if (t - live.lastReport > 0.2) {
      live.lastReport = t;
      const w: Weather = play.raining
        ? "raining"
        : play.heat < 0.12
          ? "calm"
          : play.cloudWater > 0.55
            ? "heavy"
            : "rising";
      weatherStore.set(w);
      meterStore.set(Math.round(play.cloudWater * 100));
    }

    const u = key.user;
    const sim = {
      heat: play.heat,
      vapour: 0.08 + 0.92 * evap,
      transp: 0.1 + 0.6 * evap,
      trail: 0.4 + 0.6 * smooth(clamp01(play.cloudWater * 1.6)),
      cloud: 0.3 + 0.7 * smooth(clamp01(play.cloudWater * 1.4)),
      dark: smooth(clamp01((play.cloudWater - 0.3) / 0.6)),
      rain: live.simRain,
      runoff: live.simRain * 0.8,
      flow: live.simFlow,
      soak: live.simRain * 0.5,
      ground: 0.3 + 0.4 * live.simRain,
    };
    for (const f of Object.keys(eff) as (keyof typeof eff)[])
      eff[f] = lerp(key[f], sim[f], u);

    // taps on the island add a quick shower from the cloud, or a burst of sunshine, on top
    fx.now = t;
    const ease = (v: number, on: boolean) =>
      v + ((on ? 1 : 0) - v) * (1 - Math.exp(-dt * (on ? 3 : 1)));
    fx.rain = ease(fx.rain, t - fx.rainAt < 3.2);
    fx.heat = ease(fx.heat, t - fx.heatAt < 3);
    if (fx.rain > 0.002) {
      eff.cloud = Math.max(eff.cloud, 0.8 * fx.rain);
      eff.dark = Math.max(eff.dark, 0.85 * fx.rain);
      eff.rain = Math.max(eff.rain, fx.rain);
      eff.runoff = Math.max(eff.runoff, 0.7 * fx.rain);
      eff.flow = Math.max(eff.flow, 0.9 * fx.rain);
    }
    if (fx.heat > 0.002) {
      eff.heat = Math.max(eff.heat, 0.9 * fx.heat);
      eff.vapour = Math.max(eff.vapour, fx.heat);
      eff.transp = Math.max(eff.transp, 0.7 * fx.heat);
    }

    U.time.value = t;
    U.heat.value = eff.heat;
    U.vapour.value = eff.vapour;
    U.transp.value = eff.transp;
    U.trail.value = eff.trail;
    U.cloud.value = eff.cloud;
    U.dark.value = eff.dark;
    U.rain.value = eff.rain;
    U.runoff.value = eff.runoff;
    U.flow.value = eff.flow;
    U.soak.value = eff.soak;
    U.ground.value = eff.ground;
    U.arrows.value = key.arrows;
    U.dropOpacity.value = lerp(1, 0.55, key.dropVapour) * key.dropShow;
    U.px.value = state.size.height * state.viewport.dpr * 0.9;
  }, -2);
  return null;
}

/* ------------------------------------------------------------------ camera */
const tmp = {
  pos: new THREE.Vector3(),
  look: new THREE.Vector3(),
  right: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
  a: new THREE.Vector3(),
  b: new THREE.Vector3(),
};

function CameraRig() {
  useFrame((state) => {
    const camera = state.camera as THREE.PerspectiveCamera;
    const aspect = state.size.width / state.size.height;
    const key = live.key;
    const pos = tmp.pos.fromArray(key.pos);
    const look = tmp.look.fromArray(key.look);
    const portrait = aspect < 1;

    // resting views drift slowly round the island
    if (key.idle > 0 && !timeline.reducedMotion) {
      const angle = Math.sin(state.clock.elapsedTime * 0.06) * 0.16 * key.idle;
      pos.sub(look).applyAxisAngle(tmp.up, angle).add(look);
    }

    // tall screens: aim at the subject itself, since there is no text beside it to make room for
    if (portrait) {
      const d = tmp.a.fromArray(key.focus).sub(look);
      pos.add(d);
      look.add(d);
    }

    // narrow screens: step back so the subject still fits
    const pullBack = portrait
      ? 1 + (1 - aspect) * 1.35
      : 1 + Math.max(0, 1.7 - aspect) * 0.35;
    pos.sub(look).multiplyScalar(pullBack).add(look);

    // wide screens: slide the subject right, clear of the text
    tmp.right.subVectors(look, pos).cross(tmp.up).normalize();
    const pan = portrait ? 0 : key.shift * Math.min(1, aspect / 1.6);
    pos.addScaledVector(tmp.right, -pan);
    look.addScaledVector(tmp.right, -pan);

    // tall screens: the text sits in the lower half, so lift the subject into the upper half
    if (portrait) {
      const forward = tmp.a.subVectors(look, pos);
      const halfHeight =
        forward.length() * Math.tan(THREE.MathUtils.degToRad(key.fov / 2));
      const camUp = tmp.b.crossVectors(tmp.right, forward).normalize();
      const lift = 0.5 * halfHeight * Math.min(1, (1 - aspect) / 0.5);
      pos.addScaledVector(camUp, -lift);
      look.addScaledVector(camUp, -lift);
    }

    // on a computer, the view leans a little with the mouse
    if (pointer.fine && !timeline.reducedMotion) {
      pointer.sx += (pointer.x - pointer.sx) * 0.06;
      pointer.sy += (pointer.y - pointer.sy) * 0.06;
      const forward = tmp.a.subVectors(look, pos);
      const dist = forward.length();
      const camUp = tmp.b.crossVectors(tmp.right, forward).normalize();
      pos.addScaledVector(tmp.right, pointer.sx * dist * 0.035);
      pos.addScaledVector(camUp, pointer.sy * dist * 0.02);
    }

    camera.position.copy(pos);
    camera.lookAt(look);
    if (Math.abs(camera.fov - key.fov) > 1e-3) {
      camera.fov = key.fov;
      camera.updateProjectionMatrix();
    }
  }, -1);
  return null;
}

/* ------------------------------------------------------------------ the island's shape, built once */
type Spot = { x: number; y: number; z: number; s: number; r: number };

function scatter(
  seed: number,
  count: number,
  ok: (x: number, z: number, h: number) => boolean,
  size: [number, number],
): Spot[] {
  const rand = rng(seed);
  const out: Spot[] = [];
  for (let tries = 0; out.length < count && tries < count * 40; tries++) {
    const x = (rand() * 2 - 1) * A;
    const z = (rand() * 2 - 1) * B;
    if (islandRho(x, z) > 0.965) continue;
    const h = height(x, z);
    if (!ok(x, z, h)) continue;
    out.push({ x, y: h, z, s: lerp(size[0], size[1], rand()), r: rand() });
  }
  return out;
}

const nearWater = (x: number, z: number, k: number) => {
  const r = nearRiver(x, z);
  return r.d < riverWidth(r.s) * k;
};

function buildIsland() {
  /* top surface */
  const NX = 280;
  const NZ = 178;
  const top = new THREE.PlaneGeometry(2 * A * 1.02, 2 * B * 1.02, NX, NZ);
  top.rotateX(-Math.PI / 2);
  const p = top.attributes.position;
  const heights = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const h = height(p.getX(i), p.getZ(i));
    heights[i] = h;
    p.setY(i, h);
  }
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const cols = {
    seabed: srgb("#e3cf9c"),
    seabedDeep: srgb("#b9a57a"),
    sand: srgb("#f2d9a2"),
    grass: srgb("#79b957"),
    meadow: srgb("#9ccf63"),
    forest: srgb("#3f8a3e"),
    moss: srgb("#5f9c46"),
    rock: srgb("#c9bca3"),
    rockDark: srgb("#8d816f"),
    mud: srgb("#b49a6c"),
  };
  const row = NX + 1;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const h = heights[i];
    const ix = i % row;
    const iz = Math.floor(i / row);
    const hx =
      heights[iz * row + Math.min(ix + 1, NX)] -
      heights[iz * row + Math.max(ix - 1, 0)];
    const hz =
      heights[Math.min(iz + 1, NZ) * row + ix] -
      heights[Math.max(iz - 1, 0) * row + ix];
    const s = Math.hypot(hx, hz) / ((4 * A * 1.02) / NX);
    const n = fbm(x * 2.2, z * 2.2);
    const cc = coast(x, z);
    if (h < -0.02) c.copy(cols.seabed).lerp(cols.seabedDeep, clamp01(-h / 0.8));
    else if (h < 0.12 && cc < 0.25) c.copy(cols.sand);
    else {
      c.copy(cols.grass).lerp(cols.meadow, clamp01((n - 0.45) * 2.5));
      c.lerp(cols.forest, clamp01((h - 0.25) * 2.2) * 0.75);
      c.lerp(cols.sand, clamp01((0.18 - h) * 6) * clamp01((0.4 - cc) * 2));
      // steep limestone shows through, streaked and mossy
      const rocky = clamp01((s - 0.9) * 1.6);
      if (rocky > 0) {
        const r = c
          .clone()
          .copy(cols.rock)
          .lerp(cols.rockDark, clamp01(fbm(x * 9, h * 7) * 1.6 - 0.4));
        r.lerp(cols.moss, clamp01((fbm(x * 5 + 7, z * 5) - 0.55) * 3) * 0.6);
        c.lerp(r, rocky);
      }
      if (nearWater(x, z, 2.3)) c.lerp(cols.mud, 0.55);
    }
    c.multiplyScalar(0.92 + 0.16 * n);
    col.set([c.r, c.g, c.b], i * 3);
  }
  top.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const city = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) city[i] = cityness(p.getX(i), p.getZ(i));
  top.setAttribute("aCity", new THREE.BufferAttribute(city, 1));
  top.computeVertexNormals();

  /* the cut face round the edge */
  const N = 480;
  const R = 16;
  const wallPos: number[] = [];
  const wallTop: number[] = [];
  const wallSea: number[] = [];
  const sidePos: number[] = [];
  const sideBed: number[] = [];
  const sideNorm: number[] = [];
  const edge: { t: number; h: number }[] = [];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * TAU;
    const [ex, ez] = outlinePoint(t);
    const he = height(ex, ez);
    edge.push({ t, h: he });
    for (let j = 0; j <= R; j++) {
      const f = j / R;
      const y = BOTTOM + (he - BOTTOM) * f;
      const taper = lerp(-0.08, 0, smooth(clamp01(f / 0.35)));
      const bump =
        j === R ? 0 : (fbm(t * 14, y * 3.5) - 0.5) * 0.07 * (1 - f * 0.6);
      const [wx, wz] = outlinePoint(t, taper + bump);
      wallPos.push(wx, y, wz);
      wallTop.push(he);
      wallSea.push(he < 0 ? 1 : 0);
    }
    const [sx, sz] = outlinePoint(t, 0.003);
    const bed = Math.min(he, 0);
    sidePos.push(sx, bed, sz, sx, 0, sz);
    sideBed.push(bed, bed);
    const nx = Math.cos(t) / A;
    const nz = Math.sin(t) / B;
    const nl = Math.hypot(nx, nz);
    sideNorm.push(nx / nl, 0, nz / nl, nx / nl, 0, nz / nl);
  }
  const wallIdx: number[] = [];
  for (let i = 0; i < N; i++)
    for (let j = 0; j < R; j++) {
      const a = i * (R + 1) + j;
      const b = (i + 1) * (R + 1) + j;
      wallIdx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute("position", new THREE.Float32BufferAttribute(wallPos, 3));
  wall.setAttribute("aTop", new THREE.Float32BufferAttribute(wallTop, 1));
  wall.setAttribute("aSea", new THREE.Float32BufferAttribute(wallSea, 1));
  wall.setIndex(wallIdx);
  wall.computeVertexNormals();

  const sideIdx: number[] = [];
  for (let i = 0; i < N; i++) {
    const a = i * 2;
    sideIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  const seaSide = new THREE.BufferGeometry();
  seaSide.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(sidePos, 3),
  );
  seaSide.setAttribute("normal", new THREE.Float32BufferAttribute(sideNorm, 3));
  seaSide.setAttribute("aBed", new THREE.Float32BufferAttribute(sideBed, 1));
  seaSide.setIndex(sideIdx);

  /* underside */
  const shape = new THREE.Shape();
  for (let i = 0; i <= 96; i++) {
    const [x, z] = outlinePoint((i / 96) * TAU, -0.08);
    if (i === 0) shape.moveTo(x, z);
    else shape.lineTo(x, z);
  }
  const cap = new THREE.ShapeGeometry(shape);
  cap.rotateX(Math.PI / 2);
  cap.translate(0, BOTTOM, 0);

  /* heights for shaders */
  const W = 256;
  const H = 160;
  const data = new Uint16Array(W * H);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const x = lerp(MAP.x0, MAP.x1, (i + 0.5) / W);
      const z = lerp(MAP.z0, MAP.z1, (j + 0.5) / H);
      data[j * W + i] = THREE.DataUtils.toHalfFloat(height(x, z));
    }
  const heightTex = new THREE.DataTexture(
    data,
    W,
    H,
    THREE.RedFormat,
    THREE.HalfFloatType,
  );
  heightTex.magFilter = THREE.LinearFilter;
  heightTex.minFilter = THREE.LinearFilter;
  heightTex.needsUpdate = true;

  /* where things grow */
  const flat = (x: number, z: number, max: number) => slope(x, z) < max;
  const trees = scatter(
    11,
    460,
    (x, z, h) =>
      h > 0.14 &&
      h < 2.6 &&
      flat(x, z, 1.0) &&
      !nearWater(x, z, 2.2) &&
      coast(x, z) > -0.35 &&
      cityness(x, z) < 0.05,
    [0.16, 0.3],
  );
  const palms = scatter(
    23,
    60,
    (x, z, h) =>
      h > 0.05 &&
      h < 0.3 &&
      coast(x, z) > -0.72 &&
      coast(x, z) < 0.45 &&
      !nearWater(x, z, 2.4) &&
      cityness(x, z) < 0.05,
    [0.8, 1.15],
  );
  const mangroves = scatter(
    37,
    46,
    (x, z, h) =>
      h > -0.08 &&
      h < 0.13 &&
      z > 1.0 &&
      coast(x, z) > -1.1 &&
      coast(x, z) < -0.15,
    [0.75, 1.1],
  );
  const flowers = scatter(
    41,
    60,
    (x, z, h) =>
      h > 0.12 &&
      h < 0.6 &&
      flat(x, z, 0.6) &&
      !nearWater(x, z, 2.2) &&
      cityness(x, z) < 0.05,
    [0.03, 0.05],
  );
  const rocks = scatter(
    53,
    34,
    (x, z, h) =>
      cityness(x, z) < 0.05 &&
      ((h > -0.05 && h < 0.18 && coast(x, z) > -0.8) || nearWater(x, z, 2.8)),
    [0.05, 0.13],
  );
  const corals = scatter(
    61,
    90,
    (x, z, h) => h < -0.18 && h > -0.8 && islandRho(x, z) > 0.55,
    [0.07, 0.15],
  );

  /* the city: one or two buildings on each block, trees in the parks */
  const rand = rng(83);
  const buildings: {
    x: number;
    z: number;
    w: number;
    d: number;
    y0: number;
    y1: number;
    c: number;
  }[] = [];
  const parkTrees: Spot[] = [];
  const inner = (CITY_CELL - ROAD) / 2 - 0.03; // half the buildable width of a block
  const [ix0, iz0] = cityCell(-1.5, 0);
  const [ix1, iz1] = cityCell(6.2, B);
  for (let ix = ix0; ix <= ix1; ix++)
    for (let iz = iz0; iz <= iz1; iz++) {
      const cx = CITY_O[0] + (ix + 0.5) * CITY_CELL;
      const cz = CITY_O[1] + (iz + 0.5) * CITY_CELL;
      const spots = [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
        [0, 0],
      ].map(([u, v]) => [cx + u * inner, cz + v * inner]);
      if (spots.some(([x, z]) => cityness(x, z) < 0.97)) continue;
      const ground = Math.min(...spots.map(([x, z]) => height(x, z)));
      if (isPark(ix, iz)) {
        for (let k = 0; k < 4; k++) {
          const x = cx + (rand() - 0.5) * inner * 1.5;
          const z = cz + (rand() - 0.5) * inner * 1.5;
          parkTrees.push({
            x,
            y: height(x, z),
            z,
            s: 0.07 + rand() * 0.035,
            r: rand(),
          });
        }
        continue;
      }
      // taller towards the middle of town
      const downtown = Math.exp(-((cx - 1.9) ** 2 + (cz - 2.3) ** 2) / 2.6);
      const split = rand() < 0.35;
      for (const side of split ? [-1, 1] : [0]) {
        const w = split
          ? inner * (0.8 + rand() * 0.15)
          : inner * (1.35 + rand() * 0.55);
        const d = inner * (1.35 + rand() * 0.55);
        const tall = 0.16 + rand() * 0.22 + downtown * (0.3 + rand() * 0.7);
        buildings.push({
          x: cx + side * inner * 0.52,
          z: cz + (rand() - 0.5) * 0.03,
          w,
          d,
          y0: ground - 0.05,
          y1: ground + tall,
          c: rand(),
        });
      }
    }
  // blue water tanks on some roofs, as on many Thai buildings
  const tanks = buildings
    .filter(() => rand() < 0.45)
    .map((b) => ({
      x: b.x + (rand() - 0.5) * b.w * 0.5,
      y: b.y1,
      z: b.z + (rand() - 0.5) * b.d * 0.5,
    }));

  return {
    top,
    wall,
    seaSide,
    cap,
    heightTex,
    edge,
    buildings,
    tanks,
    parkTrees,
    trees,
    palms,
    mangroves,
    flowers,
    rocks,
    corals,
  };
}

let island: ReturnType<typeof buildIsland> | null = null;
function getIsland() {
  if (!island) {
    island = buildIsland();
    U.height.value = island.heightTex;
  }
  return island;
}

/* ------------------------------------------------------------------ the land, the cut face and the sea */
function Island() {
  const parts = useMemo(() => {
    const isl = getIsland();
    return {
      ...isl,
      topMat: terrainMaterial(),
      wallMat: wallMaterial({ uTime: U.time, uGround: U.ground }),
      capMat: new THREE.MeshStandardMaterial({
        color: "#8a7663",
        roughness: 1,
      }),
      seaMat: seaMaterial({
        uTime: U.time,
        uHeat: U.heat,
        uHeight: U.height,
        uSunDir: U.sunDir,
      }),
      sideMat: seaSideMaterial({ uTime: U.time }),
      sea: new THREE.PlaneGeometry(2 * A * 1.02, 2 * B * 1.02).rotateX(
        -Math.PI / 2,
      ),
    };
  }, []);
  const ground = useRef<THREE.Mesh>(null);
  useEffect(() => {
    pick.ground = ground.current;
    return () => {
      pick.ground = null;
    };
  }, []);
  return (
    <group>
      <mesh ref={ground} geometry={parts.top} material={parts.topMat} />
      <mesh geometry={parts.wall} material={parts.wallMat} />
      <mesh geometry={parts.cap} material={parts.capMat} />
      <mesh geometry={parts.seaSide} material={parts.sideMat} renderOrder={1} />
      <mesh geometry={parts.sea} material={parts.seaMat} renderOrder={2} />
    </group>
  );
}

/* ------------------------------------------------------------------ plants and rocks */
const dummy = new THREE.Object3D();

/** Places one tree; wob above or below 0 squashes the crown like jelly after a tap. */
function placeTree(
  trunks: THREE.InstancedMesh,
  crowns: THREE.InstancedMesh,
  t: Spot,
  i: number,
  wob: number,
) {
  const trunkH = t.s * 1.1 * (1 - 0.08 * wob);
  dummy.position.set(t.x, t.y - 0.02, t.z);
  dummy.rotation.set(0, t.r * TAU, 0);
  dummy.scale.set(t.s, trunkH, t.s);
  dummy.updateMatrix();
  trunks.setMatrixAt(i, dummy.matrix);
  dummy.position.set(t.x, t.y + trunkH + t.s * 0.45, t.z);
  dummy.scale.set(
    t.s * (1 + 0.25 * wob),
    t.s * (0.85 + t.r * 0.3) * (1 - 0.2 * wob),
    t.s * (1 + 0.25 * wob),
  );
  dummy.updateMatrix();
  crowns.setMatrixAt(i, dummy.matrix);
}

/** A tap's wobble: quick, and gone in about a second. */
const wobble = (age: number) => Math.sin(age * 16) * Math.exp(-age * 3.2);

function jitter(g: THREE.BufferGeometry, amount: number, seed: number) {
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // same position, same push, so shared corners stay joined
    const k = 1 + (fbm(v.x * 3.1 + seed, v.y * 3.7 + v.z * 2.3) - 0.5) * amount;
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

function palmGeometry() {
  const trunk = new THREE.TubeGeometry(
    new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.06, 0.5, 0),
      new THREE.Vector3(0.2, 0.95, 0),
    ),
    8,
    0.028,
    5,
  );
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) {
    const leaf = new THREE.PlaneGeometry(0.1, 0.42, 1, 6);
    const lp = leaf.attributes.position;
    for (let j = 0; j < lp.count; j++) {
      const y = lp.getY(j) + 0.21;
      const w = Math.sin((y / 0.42) * Math.PI) * 1.1;
      lp.setXYZ(j, lp.getX(j) * w, -y * y * 1.1, y);
    }
    leaf.rotateY((i / 7) * TAU + 0.3);
    leaf.translate(0.2, 0.96, 0);
    leaves.push(leaf);
  }
  const crown = mergeGeometries(leaves)!;
  crown.computeVertexNormals();
  return { trunk, crown };
}

function mangroveRoots() {
  const roots: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.2, 0),
      new THREE.Vector3(Math.cos(a) * 0.08, 0.16, Math.sin(a) * 0.08),
      new THREE.Vector3(Math.cos(a) * 0.14, -0.04, Math.sin(a) * 0.14),
    );
    roots.push(new THREE.TubeGeometry(curve, 5, 0.01, 4));
  }
  return mergeGeometries(roots)!;
}

function Plants({ mobile }: { mobile: boolean }) {
  const parts = useMemo(() => {
    const isl = getIsland();
    const crown = jitter(new THREE.IcosahedronGeometry(1, 1), 0.35, 1);
    crown.scale(1, 0.82, 1);
    const trunk = new THREE.CylinderGeometry(0.05, 0.08, 1, 6).translate(
      0,
      0.5,
      0,
    );
    const palm = palmGeometry();
    return {
      isl,
      trees: (mobile ? isl.trees.slice(0, 300) : isl.trees).concat(
        isl.parkTrees,
      ),
      crown,
      trunk,
      palm,
      roots: mangroveRoots(),
      blob: jitter(new THREE.IcosahedronGeometry(1, 1), 0.3, 5),
      rock: jitter(new THREE.IcosahedronGeometry(1, 0), 0.4, 9),
      leafMat: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
      barkMat: new THREE.MeshStandardMaterial({
        color: "#7a5a3c",
        roughness: 1,
      }),
      palmLeafMat: new THREE.MeshStandardMaterial({
        color: "#5fae3f",
        roughness: 0.8,
        side: THREE.DoubleSide,
      }),
      rockMat: new THREE.MeshStandardMaterial({
        color: "#a89a86",
        roughness: 1,
        flatShading: true,
      }),
      flowerMat: new THREE.MeshStandardMaterial({
        color: "#ff4d5e",
        roughness: 0.6,
        emissive: "#ff2244",
        emissiveIntensity: 0.25,
      }),
    };
  }, [mobile]);

  const treeCrowns = useRef<THREE.InstancedMesh>(null);
  const treeTrunks = useRef<THREE.InstancedMesh>(null);
  const palmTrunks = useRef<THREE.InstancedMesh>(null);
  const palmCrowns = useRef<THREE.InstancedMesh>(null);
  const mangCrowns = useRef<THREE.InstancedMesh>(null);
  const mangRoots = useRef<THREE.InstancedMesh>(null);
  const flowers = useRef<THREE.InstancedMesh>(null);
  const rocks = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const greens = [
      "#3f8f3a",
      "#58a845",
      "#2f7a3a",
      "#7bbf4a",
      "#4c9c3c",
      "#6aa83f",
    ].map(srgb);
    const c = new THREE.Color();
    parts.trees.forEach((t, i) => {
      placeTree(treeTrunks.current!, treeCrowns.current!, t, i, 0);
      c.copy(greens[Math.floor(t.r * greens.length)]).multiplyScalar(
        0.85 + (t.y > 1.2 ? 0.1 : 0.2) * t.r,
      );
      treeCrowns.current!.setColorAt(i, c);
    });
    parts.isl.palms.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.02, t.z);
      dummy.rotation.set(0, t.r * TAU, 0);
      dummy.scale.setScalar(t.s * 0.55);
      dummy.updateMatrix();
      palmTrunks.current!.setMatrixAt(i, dummy.matrix);
      palmCrowns.current!.setMatrixAt(i, dummy.matrix);
    });
    parts.isl.mangroves.forEach((t, i) => {
      const base = Math.max(t.y, -0.02);
      dummy.position.set(t.x, base, t.z);
      dummy.rotation.set(0, t.r * TAU, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      mangRoots.current!.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, base + 0.24 * t.s, t.z);
      dummy.scale.set(0.15 * t.s, 0.1 * t.s, 0.15 * t.s);
      dummy.updateMatrix();
      mangCrowns.current!.setMatrixAt(i, dummy.matrix);
      mangCrowns.current!.setColorAt(
        i,
        c.set("#3d7d3a").multiplyScalar(0.9 + 0.3 * t.r),
      );
    });
    parts.isl.flowers.forEach((t, i) => {
      dummy.position.set(t.x, t.y + t.s * 0.8, t.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(t.s);
      dummy.updateMatrix();
      flowers.current!.setMatrixAt(i, dummy.matrix);
    });
    parts.isl.rocks.forEach((t, i) => {
      dummy.position.set(t.x, t.y + t.s * 0.3, t.z);
      dummy.rotation.set(t.r * 3, t.r * 7, t.r * 5);
      dummy.scale.set(t.s * 1.3, t.s * 0.8, t.s);
      dummy.updateMatrix();
      rocks.current!.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [
      treeCrowns,
      treeTrunks,
      palmTrunks,
      palmCrowns,
      mangCrowns,
      mangRoots,
      flowers,
      rocks,
    ]) {
      m.current!.instanceMatrix.needsUpdate = true;
      if (m.current!.instanceColor) m.current!.instanceColor.needsUpdate = true;
      m.current!.computeBoundingSphere();
    }
  }, [parts]);

  useEffect(() => {
    pick.trees = treeCrowns.current;
    return () => {
      pick.trees = null;
    };
  }, []);
  useFrame(() => {
    if (bounces.trees.size === 0) return;
    for (const [i, at] of bounces.trees) {
      const age = fx.now - at;
      const done = age > 1.4;
      placeTree(
        treeTrunks.current!,
        treeCrowns.current!,
        parts.trees[i],
        i,
        done ? 0 : wobble(age),
      );
      if (done) bounces.trees.delete(i);
    }
    treeTrunks.current!.instanceMatrix.needsUpdate = true;
    treeCrowns.current!.instanceMatrix.needsUpdate = true;
  });

  const { isl } = parts;
  return (
    <group>
      <instancedMesh
        ref={treeTrunks}
        args={[parts.trunk, parts.barkMat, parts.trees.length]}
      />
      <instancedMesh
        ref={treeCrowns}
        args={[parts.crown, parts.leafMat, parts.trees.length]}
      />
      <instancedMesh
        ref={palmTrunks}
        args={[parts.palm.trunk, parts.barkMat, isl.palms.length]}
      />
      <instancedMesh
        ref={palmCrowns}
        args={[parts.palm.crown, parts.palmLeafMat, isl.palms.length]}
      />
      <instancedMesh
        ref={mangRoots}
        args={[parts.roots, parts.barkMat, isl.mangroves.length]}
      />
      <instancedMesh
        ref={mangCrowns}
        args={[parts.blob, parts.leafMat, isl.mangroves.length]}
      />
      <instancedMesh
        ref={flowers}
        args={[parts.blob, parts.flowerMat, isl.flowers.length]}
      />
      <instancedMesh
        ref={rocks}
        args={[parts.rock, parts.rockMat, isl.rocks.length]}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ the city */
const FACADES = [
  "#ffd6a5",
  "#fdffb6",
  "#caffbf",
  "#bde0fe",
  "#a0c4ff",
  "#cdb4db",
  "#ffc8dd",
  "#ffadad",
  "#ffffff",
  "#f8edeb",
];

type Building = ReturnType<typeof buildIsland>["buildings"][number];

/** Places one building; a tap makes it wobble sideways, so the roof (and its tank) stays put. */
function placeBuilding(
  boxes: THREE.InstancedMesh,
  b: Building,
  i: number,
  wob: number,
) {
  dummy.position.set(b.x, b.y0, b.z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(b.w * (1 + 0.12 * wob), b.y1 - b.y0, b.d * (1 + 0.12 * wob));
  dummy.updateMatrix();
  boxes.setMatrixAt(i, dummy.matrix);
}

function City() {
  const parts = useMemo(() => {
    const { buildings, tanks } = getIsland();
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    // street level and roof height of each building, for its windows
    box.setAttribute(
      "aSpan",
      new THREE.InstancedBufferAttribute(
        new Float32Array(buildings.flatMap((b) => [b.y0 + 0.05, b.y1])),
        2,
      ),
    );
    return {
      buildings,
      tanks,
      box,
      mat: buildingMaterial(),
      tank: new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0),
      tankMat: new THREE.MeshStandardMaterial({
        color: "#3f8fd8",
        roughness: 0.45,
      }),
    };
  }, []);
  const boxes = useRef<THREE.InstancedMesh>(null);
  const tanks = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const palette = FACADES.map(srgb);
    parts.buildings.forEach((b, i) => {
      placeBuilding(boxes.current!, b, i, 0);
      boxes.current!.setColorAt(i, palette[Math.floor(b.c * palette.length)]);
    });
    parts.tanks.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.scale.set(0.022, 0.045, 0.022);
      dummy.updateMatrix();
      tanks.current!.setMatrixAt(i, dummy.matrix);
    });
    for (const m of [boxes, tanks]) {
      m.current!.instanceMatrix.needsUpdate = true;
      if (m.current!.instanceColor) m.current!.instanceColor.needsUpdate = true;
      m.current!.computeBoundingSphere();
    }
  }, [parts]);

  useEffect(() => {
    pick.buildings = boxes.current;
    return () => {
      pick.buildings = null;
    };
  }, []);
  useFrame(() => {
    if (bounces.buildings.size === 0) return;
    for (const [i, at] of bounces.buildings) {
      const age = fx.now - at;
      const done = age > 1.4;
      placeBuilding(
        boxes.current!,
        parts.buildings[i],
        i,
        done ? 0 : wobble(age),
      );
      if (done) bounces.buildings.delete(i);
    }
    boxes.current!.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh
        ref={boxes}
        args={[parts.box, parts.mat, parts.buildings.length]}
      />
      <instancedMesh
        ref={tanks}
        args={[parts.tank, parts.tankMat, parts.tanks.length]}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ the reef behind the glass */
const FISH = 22;

function Reef() {
  const parts = useMemo(() => {
    const isl = getIsland();
    const branch = mergeGeometries(
      [0, 1, 2, 3, 4].map((i) => {
        const g = new THREE.CylinderGeometry(0.06, 0.12, 1, 5).translate(
          0,
          0.5,
          0,
        );
        g.rotateZ((i - 2) * 0.32);
        g.rotateY(i * 1.3);
        return g;
      }),
    )!;
    const body = new THREE.SphereGeometry(1, 10, 8).scale(1, 0.55, 0.32);
    const tail = new THREE.ConeGeometry(0.5, 0.8, 4)
      .rotateZ(Math.PI / 2)
      .translate(-1.25, 0, 0)
      .scale(1, 1, 0.4);
    const fish = mergeGeometries([body, tail])!;
    const rand = rng(77);
    const fishes = Array.from({ length: FISH }, () => {
      // swim in front, near the glass, at mid depth
      const t = lerp(1.95, 3.6, rand());
      const [ex, ez] = outlinePoint(t, -0.12 - rand() * 0.25);
      const bed = height(ex, ez);
      return {
        x: ex,
        z: ez,
        y: lerp(bed + 0.12, -0.12, rand()),
        r: 0.25 + rand() * 0.45,
        speed: (0.25 + rand() * 0.35) * (rand() < 0.5 ? -1 : 1),
        phase: rand() * TAU,
        s: 0.06 + rand() * 0.035,
        color: ["#ffd23f", "#4fc3ff", "#ff8a3d", "#ffffff"][
          Math.floor(rand() * 4)
        ],
      };
    });
    return {
      corals: isl.corals,
      branch,
      blob: jitter(new THREE.IcosahedronGeometry(1, 1), 0.45, 3),
      fish,
      fishes,
      coralMat: new THREE.MeshStandardMaterial({ roughness: 0.7 }),
      fishMat: new THREE.MeshStandardMaterial({
        roughness: 0.4,
        emissive: "#202040",
        emissiveIntensity: 0.3,
      }),
    };
  }, []);
  const branches = useRef<THREE.InstancedMesh>(null);
  const blobs = useRef<THREE.InstancedMesh>(null);
  const fish = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const palette = [
      "#ff7a8a",
      "#ff9f5a",
      "#b48cff",
      "#ffe066",
      "#4fd8c0",
      "#ff5fa2",
    ].map(srgb);
    const half = Math.ceil(parts.corals.length / 2);
    parts.corals.forEach((t, i) => {
      const m = i < half ? branches.current! : blobs.current!;
      const j = i < half ? i : i - half;
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(0, t.r * TAU, 0);
      if (i < half) dummy.scale.set(t.s * 0.8, t.s * 1.6, t.s * 0.8);
      else dummy.scale.set(t.s, t.s * 0.6, t.s);
      dummy.updateMatrix();
      m.setMatrixAt(j, dummy.matrix);
      m.setColorAt(j, palette[Math.floor(t.r * palette.length)]);
    });
    parts.fishes.forEach((f, i) => fish.current!.setColorAt(i, srgb(f.color)));
    for (const m of [branches, blobs, fish]) {
      m.current!.instanceMatrix.needsUpdate = true;
      if (m.current!.instanceColor) m.current!.instanceColor.needsUpdate = true;
      m.current!.computeBoundingSphere();
    }
  }, [parts]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const m = fish.current!;
    parts.fishes.forEach((f, i) => {
      const a = f.phase + t * f.speed;
      dummy.position.set(
        f.x + Math.cos(a) * f.r,
        f.y + Math.sin(a * 2.3) * 0.02,
        f.z + Math.sin(a) * f.r * 0.45,
      );
      // face along the path
      const dir = Math.sign(f.speed);
      dummy.rotation.set(
        0,
        -Math.atan2(Math.cos(a) * f.r * 0.45 * dir, -Math.sin(a) * f.r * dir),
        Math.sin(t * 6 + i) * 0.06,
      );
      dummy.scale.setScalar(f.s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  });

  const half = Math.ceil(parts.corals.length / 2);
  return (
    <group>
      <instancedMesh
        ref={branches}
        args={[parts.branch, parts.coralMat, half]}
      />
      <instancedMesh
        ref={blobs}
        args={[parts.blob, parts.coralMat, parts.corals.length - half]}
      />
      <instancedMesh
        ref={fish}
        args={[parts.fish, parts.fishMat, FISH]}
        frustumCulled={false}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ the river, streams and the waterfall */

/** A flat ribbon along a path of [x, y, z] points; uv.x across, uv.y along in scene units, fading at the ends. */
function ribbon(
  pts: THREE.Vector3[],
  width: (i: number, n: number) => number,
  across: (i: number, along: THREE.Vector3) => THREE.Vector3,
  fade: [number, number] = [0, 0],
) {
  const pos: number[] = [];
  const uv: number[] = [];
  const fades: number[] = [];
  const idx: number[] = [];
  let len = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    if (i > 0) len += pts[i].distanceTo(pts[i - 1]);
    const along = pts[Math.min(i + 1, n - 1)]
      .clone()
      .sub(pts[Math.max(i - 1, 0)])
      .normalize();
    const side = across(i, along).multiplyScalar(width(i, n));
    const l = pts[i].clone().add(side);
    const r = pts[i].clone().sub(side);
    pos.push(l.x, l.y, l.z, r.x, r.y, r.z);
    uv.push(0, len, 1, len);
    const f = i / (n - 1);
    const a = Math.min(
      fade[0] > 0 ? f / fade[0] : 1,
      fade[1] > 0 ? (1 - f) / fade[1] : 1,
      1,
    );
    fades.push(a, a);
    if (i < n - 1) {
      const k = i * 2;
      idx.push(k, k + 2, k + 1, k + 2, k + 3, k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("aFade", new THREE.Float32BufferAttribute(fades, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const flatAcross = (_: number, along: THREE.Vector3) =>
  new THREE.Vector3(-along.z, 0, along.x).normalize();

/** Streams that run down the mountain: follow the ground downhill until they reach the river or the sea. */
function rivulets() {
  const starts = (() => {
    const rand = rng(91);
    const out: [number, number][] = [];
    for (let k = 0; out.length < 11 && k < 4000; k++) {
      const x = lerp(1.6, 5.6, rand());
      const z = lerp(-1.4, 1.6, rand());
      const h = height(x, z);
      if (h < 0.55 || h > 1.7 || islandRho(x, z) > 0.9) continue;
      if (out.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < 0.55)) continue;
      out.push([x, z]);
    }
    return out;
  })();
  const paths: THREE.Vector3[][] = [];
  const e = 0.03;
  for (const [sx, sz] of starts) {
    let x = sx;
    let z = sz;
    const pts: THREE.Vector3[] = [];
    for (let step = 0; step < 140; step++) {
      const h = height(x, z);
      pts.push(new THREE.Vector3(x, h + 0.014, z));
      // stop at the river, the sea, or the edge of town where the drains take over
      if (
        h < 0.06 ||
        islandRho(x, z) > 0.95 ||
        nearWater(x, z, 1.0) ||
        cityness(x, z) > 0.3
      )
        break;
      const gx = height(x + e, z) - height(x - e, z);
      const gz = height(x, z + e) - height(x, z - e);
      const gl = Math.hypot(gx, gz) || 1;
      // downhill, with a little wander so streams meander
      const wob = (fbm(x * 4, z * 4) - 0.5) * 0.8;
      const dx = -gx / gl + wob * (gz / gl);
      const dz = -gz / gl - wob * (gx / gl);
      const dl = Math.hypot(dx, dz) || 1;
      x += (dx / dl) * 0.045;
      z += (dz / dl) * 0.045;
    }
    if (pts.length > 6) paths.push(pts);
  }
  return paths;
}

function Water() {
  const parts = useMemo(() => {
    // river: from the pool to the sea
    const { pts, along } = RIVER;
    const riverPts = pts.map(
      ([x, z], i) => new THREE.Vector3(x, riverSurface(along[i]) + 0.004, z),
    );
    const river = ribbon(
      riverPts,
      (i) => riverWidth(along[i]) * 1.15,
      flatAcross,
      [0.02, 0.12],
    );

    // the waterfall: from the cliff top, bulging out a little, into the pool
    const top = new THREE.Vector3(...FALL_TOP);
    const bottom = new THREE.Vector3(...FALL_BOTTOM);
    const out = new THREE.Vector3(top.x - 3.0, 0, top.z + 0.8).normalize();
    const fallPts = Array.from({ length: 24 }, (_, i) => {
      const k = i / 23;
      return top
        .clone()
        .lerp(bottom, k)
        .addScaledVector(
          out,
          Math.sin(Math.PI * Math.pow(k, 0.7)) * 0.1 + k * 0.02,
        );
    });
    const fallAcross = () => new THREE.Vector3(-out.z, 0, out.x);
    const fall = ribbon(
      fallPts,
      (i, n) => lerp(0.11, 0.17, i / (n - 1)),
      fallAcross,
      [0.03, 0],
    );

    // the stream on the tower top that feeds it
    const lipPts = Array.from({ length: 10 }, (_, i) => {
      const k = i / 9;
      const x = lerp(3.12, top.x, k);
      const z = lerp(-0.95, top.z, k);
      return new THREE.Vector3(x, Math.max(height(x, z), top.y) + 0.015, z);
    });
    const lip = ribbon(lipPts, () => 0.07, flatAcross, [0.3, 0]);

    const streams = rivulets().map((p) =>
      ribbon(p, () => 0.022, flatAcross, [0.15, 0.1]),
    );

    const mist = new THREE.BufferGeometry();
    const rand = rng(5);
    const n = 60;
    const base = new Float32Array(n * 3);
    const seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      base.set(
        [
          POOL[0] + (rand() - 0.5) * 0.4,
          POOL_Y,
          POOL[1] + (rand() - 0.5) * 0.3,
        ],
        i * 3,
      );
      seed.set([rand(), rand() * 3, rand(), rand() * 0.9], i * 4);
    }
    mist.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(n * 3), 3),
    );
    mist.setAttribute("aBase", new THREE.BufferAttribute(base, 3));
    mist.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));

    return {
      river,
      fall,
      lip,
      streams,
      mist,
      pool: new THREE.CircleGeometry(POOL_R * 1.05, 32)
        .rotateX(-Math.PI / 2)
        .translate(POOL[0], POOL_Y, POOL[1]),
      riverMat: streamMaterial(
        { uTime: U.time, uFlow: U.flow, uShow: { value: 1 } },
        0.9,
        0.2,
      ),
      fallMat: streamMaterial(
        { uTime: U.time, uFlow: U.flow, uShow: { value: 1 } },
        3.2,
        1,
      ),
      streamMat: streamMaterial(
        { uTime: U.time, uFlow: U.flow, uShow: U.runoff },
        2.0,
        0.6,
      ),
      poolMat: new THREE.MeshStandardMaterial({
        color: "#3fd2cf",
        roughness: 0.15,
        transparent: true,
        opacity: 0.88,
        emissive: "#0d6e78",
        emissiveIntensity: 0.35,
      }),
      mistMat: vapourMaterial(
        { uTime: U.time, uAmount: U.flow, uPx: U.px },
        { height: 0.6, toCloud: 0, size: 0.32, tint: [215, 240, 255] },
      ),
    };
  }, []);
  return (
    <group>
      <mesh geometry={parts.pool} material={parts.poolMat} renderOrder={3} />
      <mesh geometry={parts.river} material={parts.riverMat} renderOrder={3} />
      <mesh geometry={parts.lip} material={parts.riverMat} renderOrder={3} />
      {parts.streams.map((g, i) => (
        <mesh key={i} geometry={g} material={parts.streamMat} renderOrder={3} />
      ))}
      <mesh geometry={parts.fall} material={parts.fallMat} renderOrder={4} />
      <points
        geometry={parts.mist}
        material={parts.mistMat}
        frustumCulled={false}
        renderOrder={5}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ clouds and rain */
function Clouds() {
  const parts = useMemo(() => {
    const rand = rng(19);
    const puffs: {
      x: number;
      y: number;
      z: number;
      r: number;
      delay: number;
      trail: number;
    }[] = [];
    const [cx, cy, cz] = CLOUD_C;
    for (let i = 0; i < 64; i++) {
      const u = rand() * 2 - 1;
      const v = rand();
      const w = rand() * 2 - 1;
      const x = cx + u * 2.3;
      const z = cz + w * 1.15 * Math.sqrt(1 - u * u * 0.6);
      const middle = 1 - Math.min(Math.hypot(u, w * 0.9), 1);
      const r = lerp(0.34, 0.82, middle * 0.8 + rand() * 0.2);
      const y = Math.max(
        cy - 0.3 + v * 0.9 * (0.4 + middle),
        CLOUD_BASE + r * 0.55,
      );
      puffs.push({
        x,
        y,
        z,
        r,
        delay: clamp01(1 - middle + rand() * 0.15),
        trail: 0,
      });
    }
    // a wisp curling up from the sea towards the big cloud
    const wisp = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-4.8, 3.2, -1.8),
      new THREE.Vector3(-3.0, 3.9, -1.5),
      new THREE.Vector3(-1.0, 4.35, -1.25),
      new THREE.Vector3(cx - 2.0, cy + 0.15, cz - 0.2),
    ]);
    for (const k of [0.12, 0.38, 0.62, 0.86]) {
      const p = wisp.getPoint(k);
      const size = lerp(0.55, 1, k);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + rand();
        const d = i === 0 ? 0 : 0.28 * size;
        puffs.push({
          x: p.x + Math.cos(a) * d * 1.6,
          y: p.y + (i === 0 ? 0.08 : (rand() - 0.3) * 0.12) * size,
          z: p.z + Math.sin(a) * d * 0.8,
          r: (i === 0 ? 0.34 : 0.2 + rand() * 0.08) * size,
          delay: clamp01(k * 0.9 + rand() * 0.05),
          trail: 1,
        });
      }
    }
    const geo = new THREE.IcosahedronGeometry(1, 3);
    geo.setAttribute(
      "aDelay",
      new THREE.InstancedBufferAttribute(
        new Float32Array(puffs.map((p) => p.delay)),
        1,
      ),
    );
    geo.setAttribute(
      "aTrail",
      new THREE.InstancedBufferAttribute(
        new Float32Array(puffs.map((p) => p.trail)),
        1,
      ),
    );

    // rain: short streaks under the cloud
    const drops = 1600;
    const rain = new THREE.BufferGeometry();
    const seeds = new Float32Array(drops * 2 * 4);
    const ends = new Float32Array(drops * 2);
    for (let i = 0; i < drops; i++) {
      const s = [rand(), rand(), rand(), rand()];
      seeds.set(s, i * 8);
      seeds.set(s, i * 8 + 4);
      ends[i * 2 + 1] = 1;
    }
    rain.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(drops * 6), 3),
    );
    rain.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
    rain.setAttribute("aEnd", new THREE.BufferAttribute(ends, 1));

    return {
      puffs,
      geo,
      mat: cloudMaterial({
        uCloud: U.cloud,
        uTrail: U.trail,
        uDark: U.dark,
        uTime: U.time,
        uSunDir: U.sunDir,
      }),
      rain,
      rainMat: rainMaterial({
        uTime: U.time,
        uRain: U.rain,
        uHeight: U.height,
      }),
    };
  }, []);
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    parts.puffs.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(p.r);
      dummy.updateMatrix();
      mesh.current!.setMatrixAt(i, dummy.matrix);
    });
    mesh.current!.instanceMatrix.needsUpdate = true;
    mesh.current!.computeBoundingSphere();
  }, [parts]);
  return (
    <group>
      <instancedMesh
        ref={mesh}
        args={[parts.geo, parts.mat, parts.puffs.length]}
      />
      <lineSegments
        geometry={parts.rain}
        material={parts.rainMat}
        frustumCulled={false}
        renderOrder={6}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ vapour from the sea and the forest, drops seeping down */
function Vapour({ mobile }: { mobile: boolean }) {
  const parts = useMemo(() => {
    const isl = getIsland();
    const rand = rng(29);
    const points = (bases: [number, number, number][]) => {
      const g = new THREE.BufferGeometry();
      const base = new Float32Array(bases.length * 3);
      const seed = new Float32Array(bases.length * 4);
      bases.forEach((b, i) => {
        base.set(b, i * 3);
        seed.set([rand(), rand(), rand(), rand()], i * 4);
      });
      g.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(bases.length * 3), 3),
      );
      g.setAttribute("aBase", new THREE.BufferAttribute(base, 3));
      g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
      return g;
    };
    const seaBases: [number, number, number][] = [];
    for (let k = 0; seaBases.length < (mobile ? 260 : 420) && k < 20000; k++) {
      const x = lerp(-6, -1, rand());
      const z = lerp(-3.8, 3.8, rand());
      if (islandRho(x, z) > 0.95 || height(x, z) > -0.06) continue;
      seaBases.push([x, 0.03, z]);
    }
    const leafBases: [number, number, number][] = isl.trees
      .filter((t) => t.y < 1.2)
      .slice(0, mobile ? 220 : 380)
      .map((t) => [t.x, t.y + t.s * 2.2, t.z]);

    // seeping drops start along the front cut face, over land
    const seep = new THREE.BufferGeometry();
    const n = mobile ? 160 : 260;
    const base4 = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const t = lerp(0.35, 1.8, rand());
      const [ex, ez] = outlinePoint(t);
      base4.set([t, height(ex, ez), rand(), rand()], i * 4);
    }
    seep.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(n * 3), 3),
    );
    seep.setAttribute("aBase", new THREE.BufferAttribute(base4, 4));

    return {
      sea: points(seaBases),
      leaves: points(leafBases),
      seep,
      seaMat: vapourMaterial(
        { uTime: U.time, uAmount: U.vapour, uPx: U.px },
        { height: 3.6, toCloud: 0.55, size: 0.62, tint: [140, 205, 255] },
      ),
      leafMat: vapourMaterial(
        { uTime: U.time, uAmount: U.transp, uPx: U.px },
        { height: 1.6, toCloud: 0.15, size: 0.36, tint: [130, 220, 170] },
      ),
      seepMat: seepMaterial({
        uTime: U.time,
        uSoak: U.soak,
        uGround: U.ground,
        uPx: U.px,
      }),
    };
  }, [mobile]);
  return (
    <group>
      <points
        geometry={parts.sea}
        material={parts.seaMat}
        frustumCulled={false}
        renderOrder={5}
      />
      <points
        geometry={parts.leaves}
        material={parts.leafMat}
        frustumCulled={false}
        renderOrder={5}
      />
      <points
        geometry={parts.seep}
        material={parts.seepMat}
        frustumCulled={false}
        renderOrder={5}
      />
    </group>
  );
}

/* ------------------------------------------------------------------ arrows round the cycle */
function Arrows() {
  const parts = useMemo(() => {
    const [cx, cy, cz] = CLOUD_C;
    const { pts, along } = RIVER;
    const riverPath = pts
      .filter((_, i) => i % 12 === 0)
      .map(
        ([x, z], i, arr) =>
          new THREE.Vector3(
            x,
            riverSurface(along[i * 12]) + 0.32 - (i / arr.length) * 0.05,
            z,
          ),
      );
    const defs: { pts: THREE.Vector3[]; color: string }[] = [
      {
        color: "#ff9f1c",
        pts: [
          new THREE.Vector3(-3.9, 0.4, 1.7),
          new THREE.Vector3(-4.0, 2.0, 1.0),
          new THREE.Vector3(-2.7, 3.45, 0.0),
          new THREE.Vector3(-0.6, 4.25, -0.6),
          new THREE.Vector3(cx - 2.3, cy - 0.05, cz + 0.1),
        ],
      },
      {
        color: "#3a86ff",
        pts: [
          new THREE.Vector3(cx - 0.1, CLOUD_BASE - 0.1, cz + 0.9),
          new THREE.Vector3(cx - 0.2, 3.1, cz + 1.0),
          new THREE.Vector3(cx - 0.35, 2.3, cz + 1.05),
        ],
      },
      {
        color: "#00b4d8",
        pts: [
          new THREE.Vector3(FALL_BOTTOM[0], 0.75, FALL_BOTTOM[2]),
          ...riverPath.slice(1),
          new THREE.Vector3(-2.9, 0.3, 2.55),
        ],
      },
    ];
    return defs.map(({ pts: p, color }) => {
      const curve = new THREE.CatmullRomCurve3(p);
      const tube = new THREE.TubeGeometry(curve, 90, 0.045, 8);
      const end = curve.getPoint(1);
      const dir = curve.getTangent(1);
      const head = new THREE.ConeGeometry(0.13, 0.32, 14);
      head.translate(0, 0.1, 0);
      head.applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          dir,
        ),
      );
      head.translate(end.x, end.y, end.z);
      return {
        tube,
        head,
        mat: arrowMaterial({ uTime: U.time, uOpacity: U.arrows }, color),
        headColor: new THREE.Color(color).multiplyScalar(1.4),
      };
    });
  }, []);
  const heads = useRef<(THREE.Mesh | null)[]>([]);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const o = U.arrows.value;
    group.current!.visible = o > 0.01;
    heads.current.forEach((h) => {
      if (h) (h.material as THREE.MeshBasicMaterial).opacity = o * 0.9;
    });
  });
  return (
    <group ref={group}>
      {parts.map((a, i) => (
        <group key={i}>
          <mesh geometry={a.tube} material={a.mat} renderOrder={7} />
          <mesh
            ref={(m) => {
              heads.current[i] = m;
            }}
            geometry={a.head}
            renderOrder={7}
          >
            <meshBasicMaterial
              color={a.headColor}
              transparent
              depthWrite={false}
              opacity={0}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ Drip */
const DROP_SIZE = 0.2;
/** Drip's group, so labels can follow it and the props beside it */
const dripRef: { current: THREE.Group | null } = { current: null };

function teardrop() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = (i / 40) * Math.PI;
    // point at the top (t = 0), round at the bottom
    pts.push(new THREE.Vector2(Math.sin(t) * Math.sin(t / 2), Math.cos(t)));
  }
  return new THREE.LatheGeometry(pts.reverse(), 40);
}

function Drip() {
  const parts = useMemo(() => {
    const smile = new THREE.TorusGeometry(0.15, 0.03, 8, 20, Math.PI);
    smile.rotateZ(Math.PI);
    return {
      body: teardrop(),
      bodyMat: dropMaterial({ uOpacity: U.dropOpacity, uSunDir: U.sunDir }),
      eye: new THREE.SphereGeometry(0.1, 16, 12).scale(1, 1.15, 0.6),
      eyeMat: new THREE.MeshBasicMaterial({ color: "#14143a" }),
      shine: new THREE.SphereGeometry(0.035, 8, 6),
      shineMat: new THREE.MeshBasicMaterial({ color: "#ffffff" }),
      smile,
      cheek: new THREE.SphereGeometry(0.09, 12, 8).scale(1, 0.6, 0.35),
      cheekMat: new THREE.MeshBasicMaterial({
        color: "#ff8fb3",
        transparent: true,
        opacity: 0.7,
      }),
      puff: new THREE.IcosahedronGeometry(1, 2),
      puffMat: new THREE.MeshStandardMaterial({
        color: "#f4f8ff",
        roughness: 1,
        transparent: true,
        opacity: 0.9,
        emissive: "#9aa6e0",
        emissiveIntensity: 0.45,
      }),
      ice: new THREE.BoxGeometry(0.62, 0.62, 0.62),
      iceMat: new THREE.MeshStandardMaterial({
        color: "#d8f3ff",
        roughness: 0.08,
        transparent: true,
        opacity: 0.78,
        emissive: "#6ec4ff",
        emissiveIntensity: 0.25,
      }),
    };
  }, []);
  const group = useRef<THREE.Group>(null);
  const face = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Group>(null);
  const props = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);

  useEffect(() => {
    dripRef.current = group.current;
    return () => {
      dripRef.current = null;
    };
  }, []);

  useFrame((state) => {
    const k = live.key;
    const g = group.current!;
    const t = state.clock.elapsedTime;
    const still = timeline.reducedMotion ? 0 : 1;
    g.position.fromArray(k.drop);
    g.position.y += Math.sin(t * 2.1) * 0.03 * still;
    live.drop.copy(g.position);
    const cam = state.camera.position;
    g.rotation.y = Math.atan2(cam.x - g.position.x, cam.z - g.position.z);
    const v = k.dropVapour;
    const show = k.dropShow;
    g.scale.set(
      DROP_SIZE * show * (1 + 0.12 * v),
      DROP_SIZE * show * (1 - 0.08 * v),
      DROP_SIZE * show * (1 + 0.12 * v),
    );
    g.visible = show > 0.01;
    face.current!.visible = v < 0.85;
    halo.current!.scale.setScalar(v);
    halo.current!.rotation.y = t * 0.6 * still;
    props.current!.scale.setScalar(k.states);
    props.current!.visible = k.states > 0.01;
    props.current!.children[0].rotation.set(0.4, t * 0.5 * still, 0.2);

    // a tap makes Drip hop and twirl, then land with a wobble
    const b = body.current!;
    const age = t - fx.jumpAt;
    if (age >= 0 && age < 1.4) {
      const j = Math.min(age / 0.8, 1);
      const hop = Math.sin(j * Math.PI);
      const land =
        age > 0.8 ? Math.sin((age - 0.8) * 22) * Math.exp(-(age - 0.8) * 7) : 0;
      b.position.y = hop * 2.2;
      b.rotation.y = smooth(j) * TAU;
      const wide = 1 - 0.08 * hop + 0.12 * land;
      b.scale.set(wide, 1 + 0.16 * hop - 0.18 * land, wide);
    } else if (b.position.y !== 0 || b.rotation.y !== 0) {
      b.position.y = 0;
      b.rotation.y = 0;
      b.scale.set(1, 1, 1);
    }
  });

  return (
    <group ref={group}>
      <group ref={body}>
        <mesh geometry={parts.body} material={parts.bodyMat} renderOrder={8} />
        <group ref={face}>
          {[-1, 1].map((s) => (
            <group key={s}>
              <mesh
                geometry={parts.eye}
                material={parts.eyeMat}
                position={[0.25 * s, -0.12, 0.68]}
              />
              <mesh
                geometry={parts.shine}
                material={parts.shineMat}
                position={[0.22 * s, -0.06, 0.75]}
              />
              <mesh
                geometry={parts.cheek}
                material={parts.cheekMat}
                position={[0.44 * s, -0.34, 0.62]}
                rotation={[0, 0.6 * s, 0]}
              />
            </group>
          ))}
          <mesh
            geometry={parts.smile}
            material={parts.eyeMat}
            position={[0, -0.36, 0.75]}
            rotation={[-0.3, 0, 0]}
          />
        </group>
        <group ref={halo}>
          {Array.from({ length: 7 }, (_, i) => {
            const a = (i / 7) * TAU;
            return (
              <mesh
                key={i}
                geometry={parts.puff}
                material={parts.puffMat}
                position={[
                  Math.cos(a) * 1.05,
                  -0.2 + Math.sin(a * 2) * 0.25,
                  Math.sin(a) * 1.05,
                ]}
                scale={0.32 + (i % 3) * 0.08}
              />
            );
          })}
        </group>
      </group>
      {/* the three forms of water: ice on one side, vapour on the other */}
      <group ref={props}>
        <mesh
          geometry={parts.ice}
          material={parts.iceMat}
          position={[-2.3, -0.55, 0]}
        />
        <group position={[2.4, 0.2, 0]}>
          {[
            [0, 0, 0, 0.42],
            [0.4, 0.25, -0.1, 0.32],
            [-0.35, 0.3, 0.1, 0.3],
            [0.1, 0.55, 0, 0.26],
          ].map(([x, y, z, s], i) => (
            <mesh
              key={i}
              geometry={parts.puff}
              material={parts.puffMat}
              position={[x, y, z]}
              scale={s}
            />
          ))}
        </group>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ the Sun, light and the shadow under the island */
function Sun() {
  const parts = useMemo(() => {
    const glow = glowTexture(256, 2.4);
    return {
      ball: new THREE.SphereGeometry(0.85, 40, 24),
      mat: sunMaterial(),
      glowMat: new THREE.SpriteMaterial({
        map: glow,
        color: "#ffd45c",
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
      sky: new THREE.SphereGeometry(90, 32, 16),
      skyMat: skyMaterial(),
      shadowMat: new THREE.MeshBasicMaterial({
        map: glowTexture(128, 1.6),
        color: "#5d86b3",
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    };
  }, []);
  const glow = useRef<THREE.Sprite>(null);
  useFrame(() => {
    const s = 4.2 + U.heat.value * 3;
    glow.current!.scale.set(s, s, 1);
  });
  return (
    <group>
      <mesh geometry={parts.sky} material={parts.skyMat} renderOrder={-1} />
      <sprite ref={glow} material={parts.glowMat} position={SUN_POS} />
      <mesh geometry={parts.ball} material={parts.mat} position={SUN_POS} />
      <mesh
        material={parts.shadowMat}
        position={[0.3, BOTTOM - 0.55, 0.2]}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[A * 2.7, B * 2.9]} />
      </mesh>
      <directionalLight position={SUN_POS} intensity={2.6} color="#fff1d8" />
      <hemisphereLight args={["#e2f3ff", "#a9cf84", 1.25]} />
      <directionalLight position={[3, 4, 12]} intensity={0.9} color="#ffffff" />
    </group>
  );
}

/* ------------------------------------------------------------------ taps on the island */
function Ripples() {
  const parts = useMemo(
    () => ({
      ring: new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2),
      mats: Array.from(
        { length: RIPPLES },
        () =>
          new THREE.MeshBasicMaterial({
            color: "#ffffff",
            transparent: true,
            depthWrite: false,
            opacity: 0,
          }),
      ),
    }),
    [],
  );
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    group.current!.children.forEach((child, i) => {
      const m = child as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshBasicMaterial
      >;
      const r = ripples[i];
      const age = r ? fx.now - r.at : 99;
      if (!r || age < 0 || age > 1.6) {
        m.visible = false;
        return;
      }
      m.visible = true;
      m.position.set(r.x, 0.015, r.z);
      m.scale.setScalar(0.06 + age * 0.5);
      m.material.opacity = 0.85 * Math.pow(1 - age / 1.6, 1.5);
    });
  });
  return (
    <group ref={group}>
      {parts.mats.map((mat, i) => (
        <mesh
          key={i}
          geometry={parts.ring}
          material={mat}
          visible={false}
          renderOrder={7}
        />
      ))}
    </group>
  );
}

/** Taps (and clicks) that miss the page's own controls and text go to the island. */
const ON_PAGE =
  "a, button, input, select, textarea, label, summary, [role='meter'], .reading, .step-card, .quiz-card, .phone-card";
const CLOUD_MID = new THREE.Vector3(CLOUD_C[0], CLOUD_C[1] + 0.2, CLOUD_C[2]);

function Interact() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const unit = new THREE.Sphere(new THREE.Vector3(), 1);
    const local = new THREE.Ray();
    const hitPoint = new THREE.Vector3();
    const radii = new THREE.Vector3();
    const drip = new THREE.Vector3();
    pointer.fine = matchMedia("(pointer: fine)").matches;

    const onPage = (target: EventTarget | null) =>
      target instanceof Element && target.closest(ON_PAGE) !== null;
    const aim = (x: number, y: number) => {
      ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
    };
    /** Distance along the ray to an ellipsoid, or Infinity. */
    const ellipsoid = (centre: THREE.Vector3, r: THREE.Vector3) => {
      local.origin.copy(ray.ray.origin).sub(centre).divide(r);
      local.direction.copy(ray.ray.direction).divide(r).normalize();
      if (!local.intersectSphere(unit, hitPoint)) return Infinity;
      return hitPoint.multiply(r).add(centre).distanceTo(ray.ray.origin);
    };
    /** The nearest thing under the pointer, and what tapping it does. */
    const find = (withGround: boolean) => {
      const best = { d: Infinity, act: null as null | (() => void) };
      const offer = (d: number, act: () => void) => {
        if (d < best.d) {
          best.d = d;
          best.act = act;
        }
      };
      const cloud = U.cloud.value;
      if (cloud > 0.12) {
        const s = 0.6 + 0.5 * cloud;
        offer(
          ellipsoid(CLOUD_MID, radii.set(2.5 * s, 1.1 * s, 1.4 * s)),
          () => {
            fx.rainAt = fx.now;
          },
        );
      }
      offer(ellipsoid(SUN_V, radii.setScalar(1.3)), () => {
        fx.heatAt = fx.now;
      });
      const d = dripRef.current;
      if (d?.visible && U.dropOpacity.value > 0.2) {
        d.getWorldPosition(drip);
        offer(ellipsoid(drip, radii.setScalar(0.42)), () => {
          fx.jumpAt = fx.now;
        });
      }
      const targets = [
        pick.trees,
        pick.buildings,
        withGround ? pick.ground : null,
      ].filter((m): m is THREE.Mesh => m !== null);
      const [hit] = ray.intersectObjects(targets, false);
      if (hit) {
        const id = hit.instanceId;
        if (hit.object === pick.trees && id !== undefined)
          offer(hit.distance, () => bounces.trees.set(id, fx.now));
        else if (hit.object === pick.buildings && id !== undefined)
          offer(hit.distance, () => bounces.buildings.set(id, fx.now));
        else offer(hit.distance, () => {});
      }
      // the sea: where the ray meets the water over the seabed
      const { origin: o, direction: v } = ray.ray;
      if (v.y < -1e-4) {
        const k = -o.y / v.y;
        const x = o.x + v.x * k;
        const z = o.z + v.z * k;
        if (islandRho(x, z) < 0.97 && height(x, z) < -0.02)
          offer(k, () => addRipple(x, z));
      }
      return best.act;
    };

    const onClick = (e: MouseEvent) => {
      // skip clicks on the page's own controls, and the end of selecting text
      if (onPage(e.target) || getSelection()?.isCollapsed === false) return;
      aim(e.clientX, e.clientY);
      find(true)?.();
    };
    let lastHover = 0;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = -(e.clientY / innerHeight) * 2 + 1;
      const now = performance.now();
      if (now - lastHover < 120) return;
      lastHover = now;
      aim(e.clientX, e.clientY);
      const live = !onPage(e.target) && find(false) !== null;
      document.body.style.cursor = live ? "pointer" : "";
    };
    window.addEventListener("click", onClick);
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("click", onClick);
      window.removeEventListener("pointermove", onMove);
      document.body.style.cursor = "";
    };
  }, [camera]);
  return null;
}

/* ------------------------------------------------------------------ labels */
const LABEL_AT: Partial<Record<(typeof LABEL_IDS)[number], THREE.Vector3>> = {
  sun: new THREE.Vector3(SUN_POS[0], SUN_POS[1] - 1.5, SUN_POS[2]),
  sea: new THREE.Vector3(-4.4, 0.3, 1.4),
  cloud: new THREE.Vector3(CLOUD_C[0], CLOUD_C[1] + 1.3, CLOUD_C[2]),
  mountain: new THREE.Vector3(4.5, 3.3, -1.6),
  river: new THREE.Vector3(0.55, 0.45, 0.55),
  waterfall: new THREE.Vector3(2.95, 1.45, 0.15),
  mangrove: new THREE.Vector3(-1.15, 0.6, 2.35),
  city: new THREE.Vector3(1.9, 1.25, 2.3),
  evaporation: new THREE.Vector3(-2.7, 2.4, 0.9),
  transpiration: new THREE.Vector3(0.4, 1.75, 0.9),
  condensation: new THREE.Vector3(0.1, 4.75, -0.7),
  precipitation: new THREE.Vector3(CLOUD_C[0] + 0.9, 3.0, CLOUD_C[2] + 1.0),
  runoff: new THREE.Vector3(4.2, 1.5, 0.9),
  groundwater: (() => {
    const [x, z] = outlinePoint(1.62, 0.05);
    return new THREE.Vector3(x, WATER_TABLE - 0.2, z);
  })(),
  infiltration: (() => {
    const [x, z] = outlinePoint(1.29, 0.05);
    return new THREE.Vector3(x, -0.12, z);
  })(),
};
const label = { p: new THREE.Vector3() };

/** Puts each label where it belongs this frame: the plain DOM elements sit over the canvas. */
function LabelDriver() {
  useFrame((state) => {
    const k = live.key;
    const camera = state.camera;
    const { width, height: h } = state.size;
    const p = label.p;
    const drip = dripRef.current;
    for (const id of LABEL_IDS) {
      const el = labelEls.get(id);
      if (!el) continue;
      const o = k.lab[id];
      if (o < 0.01) {
        el.style.visibility = "hidden";
        continue;
      }
      if (id === "drop") p.copy(live.drop).y += 0.4;
      else if (id === "ice" || id === "liquid" || id === "gas") {
        if (!drip) continue;
        p.set(
          id === "ice" ? -2.3 : id === "gas" ? 2.4 : 0,
          // the middle one sits lower so the three never collide on a narrow screen
          id === "liquid" ? -2.75 : -1.6,
          0,
        );
        drip.localToWorld(p);
      } else p.copy(LABEL_AT[id]!);
      const v = p.project(camera);
      if (v.z > 1) {
        el.style.visibility = "hidden";
        continue;
      }
      el.style.visibility = "visible";
      el.style.opacity = o.toFixed(3);
      // keep the whole label on screen
      const half = el.offsetWidth / 2 + 8;
      const x = Math.min(Math.max(((v.x + 1) / 2) * width, half), width - half);
      el.style.transform = `translate3d(${x}px, ${((1 - v.y) / 2) * h}px, 0) translate(-50%, -50%)`;
    }
  });
  return null;
}

/* ------------------------------------------------------------------ canvas */
function Stage({ onReady, mobile }: { onReady: () => void; mobile: boolean }) {
  useEffect(() => {
    // the island is built while the components mount; wait for the first frame on screen
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(onReady);
    });
    return () => cancelAnimationFrame(id);
  }, [onReady]);
  return (
    <>
      <Director />
      <CameraRig />
      <Sun />
      <Island />
      <Plants mobile={mobile} />
      <City />
      <Reef />
      <Water />
      <Clouds />
      <Vapour mobile={mobile} />
      <Arrows />
      <Drip />
      <Ripples />
      <Interact />
      <LabelDriver />
    </>
  );
}

export default function Scene({
  onReady,
  mobile,
}: {
  onReady: () => void;
  mobile: boolean;
}) {
  return (
    <Canvas
      dpr={[1, mobile ? 1.5 : 1.75]}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      camera={{ fov: 36, near: 0.05, far: 200, position: [-1.2, 7.6, 15.8] }}
      aria-hidden
    >
      <color attach="background" args={["#cdeeff"]} />
      <Suspense fallback={null}>
        <Stage onReady={onReady} mobile={mobile} />
        <EffectComposer multisampling={mobile ? 0 : 4}>
          <Bloom
            mipmapBlur
            luminanceThreshold={1.05}
            luminanceSmoothing={0.2}
            intensity={0.5}
          />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      </Suspense>
    </Canvas>
  );
}
