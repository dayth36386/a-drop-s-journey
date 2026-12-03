// The island diorama: its outline, the height of the ground everywhere on it, the karst towers and the river.
// Plain functions of (x, z) so the terrain, trees, water and labels all agree on where things are.

/** half-length (x) and half-width (z) of the slab */
export const A = 6.2;
export const B = 3.9;
/** underside of the slab */
export const BOTTOM = -1.75;
/** top of the groundwater layer seen on the cut face */
export const WATER_TABLE = -0.62;

export const SUN_POS: [number, number, number] = [-8.6, 6.4, -4.8];
/** middle of the rain cloud over the mountains */
export const CLOUD_C: [number, number, number] = [3.1, 4.55, -0.9];
export const CLOUD_BASE = 4.05;

const TAU = Math.PI * 2;
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Radius multiplier of the outline at angle t (t measured on the unit ellipse). */
export const outlineR = (t: number) =>
  1 +
  0.035 * Math.sin(3 * t + 0.4) +
  0.025 * Math.sin(5 * t + 1.3) +
  0.012 * Math.sin(9 * t + 2.1);

/** Same outline in GLSL, for shaders that clip to the island. */
export const OUTLINE_GLSL = /* glsl */ `
const float ISLAND_A = ${A.toFixed(3)};
const float ISLAND_B = ${B.toFixed(3)};
float outlineR(float t) {
  return 1.0 + 0.035 * sin(3.0 * t + 0.4) + 0.025 * sin(5.0 * t + 1.3) + 0.012 * sin(9.0 * t + 2.1);
}
// 1 on the outline, less inside
float islandRho(vec2 xz) {
  vec2 e = xz / vec2(ISLAND_A, ISLAND_B);
  return length(e) / outlineR(atan(e.y, e.x));
}
vec3 outlinePoint(float t, float y, float push) {
  float r = outlineR(t) + push;
  return vec3(cos(t) * ISLAND_A * r, y, sin(t) * ISLAND_B * r);
}
`;

export function islandRho(x: number, z: number) {
  const ex = x / A;
  const ez = z / B;
  return Math.hypot(ex, ez) / outlineR(Math.atan2(ez, ex));
}

export function outlinePoint(t: number, push = 0): [number, number] {
  const r = outlineR(t) + push;
  return [Math.cos(t) * A * r, Math.sin(t) * B * r];
}

/* ------------------------------------------------------------------ noise */
function hash(x: number, y: number) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x: number, y: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return mix(mix(a, b, ux), mix(c, d, ux), uy);
}
export function fbm(x: number, y: number, octaves = 4) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    s += amp * vnoise(x * f, y * f);
    f *= 2.03;
    amp *= 0.5;
  }
  return s;
}

/** Small, repeatable random numbers for placing things. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ coast, towers, river */
/** Negative out at sea, positive inland; the beach sits around -0.7. */
export const coast = (x: number, z: number) =>
  x + 0.32 * z + 0.35 * Math.sin(z * 1.4 + 0.6);

/** Limestone towers like the ones around Krabi: [x, z, height, radius] */
export const TOWERS: [number, number, number, number][] = [
  [3.0, -0.8, 2.3, 1.0], // the waterfall falls from this one
  [4.5, -1.6, 2.9, 1.1],
  [2.0, -2.2, 1.9, 0.9],
  [3.7, 0.95, 1.45, 0.78],
  [5.15, 0.25, 1.8, 0.72],
  [1.0, -1.5, 1.05, 0.6],
  [3.6, -2.6, 1.6, 0.7],
  [0.1, -2.55, 0.7, 0.55],
];

function towerHeight(x: number, z: number) {
  let h = 0;
  TOWERS.forEach(([cx, cz, H, R], i) => {
    const dx = x - cx;
    const dz = z - cz;
    const a = Math.atan2(dz, dx);
    // ragged walls: the radius wobbles with the angle
    const r =
      R * (1 + 0.12 * Math.sin(5 * a + i * 1.7) + 0.06 * Math.sin(11 * a + i));
    const s = Math.min(Math.max(1 - Math.hypot(dx, dz) / r, 0), 1);
    const t = H * smoothstep(0, 0.3, s) * (0.8 + 0.2 * s);
    h = Math.max(h, t);
  });
  return h;
}

/** River centre line from the pool under the waterfall to the sea. */
const RIVER_CTRL: [number, number][] = [
  [2.22, 0.05],
  [1.7, 0.55],
  [0.9, 0.38],
  [0.2, 0.78],
  [-0.35, 1.45],
  [-0.95, 1.85],
  [-1.7, 2.15],
  [-2.6, 2.45],
];

function catmull(p: [number, number][], n: number) {
  const out: [number, number][] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const p0 = p[Math.max(i - 1, 0)];
    const p1 = p[i];
    const p2 = p[i + 1];
    const p3 = p[Math.min(i + 2, p.length - 1)];
    for (let j = 0; j < n; j++) {
      const t = j / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 *
        (2 * b +
          (-a + c) * t +
          (2 * a - 5 * b + 4 * c - d) * t2 +
          (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

/** Dense river centre line, with how far along (0..1) each point is. */
export const RIVER = (() => {
  const pts = catmull(RIVER_CTRL, 24);
  const along = [0];
  for (let i = 1; i < pts.length; i++)
    along.push(
      along[i - 1] +
        Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]),
    );
  const total = along[along.length - 1];
  return { pts, along: along.map((a) => a / total), length: total };
})();

/** Box around the river and its banks, to skip the distance test far away from it. */
const RIVER_BOX = (() => {
  const xs = RIVER.pts.map((p) => p[0]);
  const zs = RIVER.pts.map((p) => p[1]);
  const m = 0.75;
  return [
    Math.min(...xs) - m,
    Math.max(...xs) + m,
    Math.min(...zs) - m,
    Math.max(...zs) + m,
  ];
})();

/** Water surface height along the river: from the pool down to the sea. */
export const riverSurface = (s: number) => 0.34 * Math.pow(1 - s, 1.3) + 0.015;
export const riverWidth = (s: number) => 0.12 + 0.13 * s;

/** Distance to the river centre line and how far along it the nearest point is. */
export function nearRiver(x: number, z: number) {
  const { pts, along } = RIVER;
  let best = Infinity;
  let bestS = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const vx = bx - ax;
    const vz = bz - az;
    const l2 = vx * vx + vz * vz;
    const t = Math.min(Math.max(((x - ax) * vx + (z - az) * vz) / l2, 0), 1);
    const d = Math.hypot(x - ax - vx * t, z - az - vz * t);
    if (d < best) {
      best = d;
      bestS = mix(along[i], along[i + 1], t);
    }
  }
  return { d: best, s: bestS };
}

export const POOL: [number, number] = [2.2, 0.06];
export const POOL_R = 0.36;
export const POOL_Y = 0.355;

/** Top and bottom of the waterfall, in front of the tower's cliff. */
export const FALL_TOP: [number, number, number] = [2.55, 1.96, -0.3];
export const FALL_BOTTOM: [number, number, number] = [2.24, POOL_Y, 0.02];

/* ------------------------------------------------------------------ height of the ground */
export function height(x: number, z: number) {
  const c = coast(x, z);
  const landT = smoothstep(-1.65, 0.35, c);
  const n = fbm(x * 0.9 + 3.1, z * 0.9 - 1.7);
  const seabed =
    -0.88 +
    0.6 * smoothstep(-5.6, -1.1, c) +
    0.08 * (fbm(x * 2.1, z * 2.1) - 0.5);
  const land = 0.05 + 0.24 * smoothstep(-0.8, 1.8, c) + 0.16 * (n - 0.45);
  let h = mix(seabed, land, landT);

  // a broad green hill under the towers
  const mx = (x - 3.3) / 2.3;
  const mz = (z + 1.2) / 1.8;
  const massif = 1.15 * Math.exp(-(mx * mx + mz * mz)) * (0.85 + 0.3 * n);
  // blended by landT so neither one lifts the seabed out at sea
  h = mix(h, Math.max(h, massif + 0.05), landT);
  h = mix(h, Math.max(h, towerHeight(x, z)), landT);

  // the pool under the waterfall
  const dp = Math.hypot(x - POOL[0], z - POOL[1]);
  if (dp < POOL_R * 2.2)
    h = mix(POOL_Y - 0.08, h, smoothstep(POOL_R * 0.8, POOL_R * 2.2, dp));

  // the river cuts a channel just below its own surface
  if (
    x < RIVER_BOX[0] ||
    x > RIVER_BOX[1] ||
    z < RIVER_BOX[2] ||
    z > RIVER_BOX[3]
  )
    return h;
  const r = nearRiver(x, z);
  const w = riverWidth(r.s);
  if (r.d < w * 2.6) {
    const bed = riverSurface(r.s) - 0.07;
    h = Math.min(h, mix(bed, h, smoothstep(w * 0.7, w * 2.6, r.d)));
  }
  return h;
}

/** Rough slope (0 flat, bigger is steeper) from neighbouring heights. */
export function slope(x: number, z: number, e = 0.04) {
  const hx = height(x + e, z) - height(x - e, z);
  const hz = height(x, z + e) - height(x, z - e);
  return Math.hypot(hx, hz) / (2 * e);
}

/* ------------------------------------------------------------------ the city on the river plain */
/** Street grid: blocks are CITY_CELL across, with roads of ROAD width on the block edges. */
export const CITY_CELL = 0.42;
export const ROAD = 0.085;
export const CITY_O: [number, number] = [0.05, 0.12];

/** z of the river's centre line at x, over the stretch where the river runs east to west. */
function riverZ(x: number) {
  const { pts } = RIVER;
  // the centre line runs from x = 2.22 down to x = -2.6, so x only ever falls along it
  if (x >= pts[0][0]) return pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    if (x <= ax && x >= bx) return mix(az, bz, (ax - x) / (ax - bx || 1));
  }
  return pts[pts.length - 1][1];
}

/** 1 where the city is built (south of the river, off the beach, on flat low ground), 0 elsewhere. */
export function cityness(x: number, z: number) {
  const rho = islandRho(x, z);
  if (rho > 0.95) return 0;
  const side = z - riverZ(Math.min(x, 2.22));
  if (side < 0.3) return 0;
  const h = height(x, z);
  return (
    smoothstep(0.32, 0.52, side) *
    smoothstep(0.3, 0.65, coast(x, z)) *
    (1 - smoothstep(0.36, 0.46, h)) *
    (1 - smoothstep(0.86, 0.92, rho))
  );
}

/** Which block a point is in. */
export const cityCell = (x: number, z: number): [number, number] => [
  Math.floor((x - CITY_O[0]) / CITY_CELL),
  Math.floor((z - CITY_O[1]) / CITY_CELL),
];

/** About one block in six is a park. The terrain shader uses the same integer hash. */
export function isPark(ix: number, iz: number) {
  let h = ((ix + 64) * 374761393 + (iz + 64) * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) % 6 === 0;
}

/** Bounds of the height map texture that shaders sample. */
export const MAP = { x0: -A * 1.08, x1: A * 1.08, z0: -B * 1.08, z1: B * 1.08 };

export { TAU, smoothstep, mix };

/* ------------------------------------------------------------------ landmarks of the spring town */
/** Centre of a city block. */
export const cellCentre = (ix: number, iz: number): [number, number] => [
  CITY_O[0] + (ix + 0.5) * CITY_CELL,
  CITY_O[1] + (iz + 0.5) * CITY_CELL,
];

/** Park blocks that hold a landmark instead of trees. */
export const PAGODA_CELL: [number, number] = [11, 2];
export const WHEEL_CELL: [number, number] = [0, 4];
export const TOWER_CELL: [number, number] = [6, 5];
export const isLandmarkCell = (ix: number, iz: number) =>
  [PAGODA_CELL, WHEEL_CELL, TOWER_CELL].some(([a, b]) => a === ix && b === iz);

/** The red bridge crosses the river at this point of its centre line, where the town meets the far bank. */
export const BRIDGE_AT = 76;
export const nearBridge = (x: number, z: number) => {
  const [bx, bz] = RIVER.pts[BRIDGE_AT];
  return Math.hypot(x - bx, z - bz) < 0.6;
};

/** A fishing boat out at sea, off the river mouth. */
export const BOAT: [number, number] = [-2.9, 2.95];
