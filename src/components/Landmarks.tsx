"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  BOAT,
  BRIDGE_AT,
  cellCentre,
  height,
  islandRho,
  PAGODA_CELL,
  RIVER,
  riverSurface,
  riverWidth,
  rng,
  TAU,
  TOWER_CELL,
  WHEEL_CELL,
} from "@/lib/island";

/* The spring town: a pagoda and torii, a red bridge over the river, a Ferris wheel,
   a lattice tower, a fishing boat and cherry petals on the wind and the sea. */

type Uniform = { value: number };

const COLOURS = {
  red: "#d8382c",
  white: "#f7f2f0",
  roof: "#3f4658",
  gold: "#e8b64a",
  stone: "#c8c0b6",
  ink: "#2b2a33",
  glass: "#8fd0ef",
  boatBlue: "#3a86ff",
};
type Paint = keyof typeof COLOURS;

/** Collects geometry by paint, then merges each paint into one mesh. */
class Kit {
  parts = new Map<Paint, THREE.BufferGeometry[]>();
  add(paint: Paint, g: THREE.BufferGeometry) {
    const list = this.parts.get(paint) ?? [];
    // merged geometries must share attributes: drop uvs everywhere
    g.deleteAttribute("uv");
    list.push(g.index ? g.toNonIndexed() : g);
    this.parts.set(paint, list);
  }
  box(
    paint: Paint,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
  ) {
    this.add(paint, new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  }
  /** A round bar between two points. */
  bar(paint: Paint, a: THREE.Vector3, b: THREE.Vector3, r: number, sides = 6) {
    const len = a.distanceTo(b);
    const g = new THREE.CylinderGeometry(r, r, len, sides);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      b.clone().sub(a).normalize(),
    );
    g.applyQuaternion(q);
    const m = a.clone().add(b).multiplyScalar(0.5);
    g.translate(m.x, m.y, m.z);
    this.add(paint, g);
  }
  build(mats: Record<Paint, THREE.Material>) {
    const group = new THREE.Group();
    for (const [paint, list] of this.parts) {
      // each part keeps its own normals, so round parts stay smooth
      const g = mergeGeometries(list)!;
      group.add(new THREE.Mesh(g, mats[paint]));
    }
    return group;
  }
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function pagodaAndTorii(kit: Kit) {
  const [cx, cz] = cellCentre(...PAGODA_CELL);
  const px = cx;
  const pz = cz - 0.03;
  let y = height(px, pz) - 0.02;
  kit.box("stone", 0.25, 0.05, 0.25, px, y + 0.025, pz);
  y += 0.05;
  for (let i = 0; i < 5; i++) {
    const w = 0.15 * (1 - 0.1 * i);
    kit.box("red", w, 0.072, w, px, y + 0.036, pz);
    y += 0.072;
    // square roof with a wide overhang
    const roof = new THREE.CylinderGeometry(
      w * 0.3 * Math.SQRT2,
      (w * 0.5 + 0.045) * Math.SQRT2,
      0.034,
      4,
    );
    roof.rotateY(Math.PI / 4);
    kit.add("roof", roof.translate(px, y + 0.017, pz));
    y += 0.03;
  }
  kit.bar("gold", v(px, y, pz), v(px, y + 0.16, pz), 0.007);
  for (let k = 0; k < 4; k++)
    kit.add(
      "gold",
      new THREE.CylinderGeometry(0.018, 0.018, 0.006, 10).translate(
        px,
        y + 0.04 + k * 0.022,
        pz,
      ),
    );
  kit.add(
    "gold",
    new THREE.SphereGeometry(0.014, 10, 8).translate(px, y + 0.165, pz),
  );

  // the torii stands at the front of the temple ground, facing the town
  const tz = cz + 0.135;
  const ty = height(cx, tz) - 0.01;
  for (const s of [-1, 1]) {
    kit.bar(
      "red",
      v(cx + s * 0.075, ty, tz),
      v(cx + s * 0.075, ty + 0.19, tz),
      0.011,
      10,
    );
    kit.box("ink", 0.03, 0.02, 0.03, cx + s * 0.075, ty + 0.01, tz);
  }
  kit.box("red", 0.2, 0.016, 0.016, cx, ty + 0.14, tz);
  kit.box("red", 0.235, 0.016, 0.026, cx, ty + 0.18, tz);
  kit.box("ink", 0.27, 0.02, 0.032, cx, ty + 0.197, tz);
}

function bridge(kit: Kit) {
  const [bx, bz] = RIVER.pts[BRIDGE_AT];
  const [ax, az] = RIVER.pts[BRIDGE_AT - 1];
  const [cx, cz] = RIVER.pts[BRIDGE_AT + 1];
  // across the river
  const tx = cx - ax;
  const tz = cz - az;
  const l = Math.hypot(tx, tz);
  const n = v(-tz / l, 0, tx / l);
  const along = v(tx / l, 0, tz / l);
  const s = RIVER.along[BRIDGE_AT];
  const d = riverWidth(s) * 2.4;
  const end = (k: number) => v(bx + n.x * d * k, 0, bz + n.z * d * k);
  const deckY =
    Math.max(
      height(end(-1).x, end(-1).z),
      height(end(1).x, end(1).z),
      riverSurface(s) + 0.03,
    ) + 0.02;
  const at = (k: number, y: number, side: number) =>
    v(bx + n.x * d * k + along.x * side, y, bz + n.z * d * k + along.z * side);

  // deck: a run of short boards so it follows the line across
  const N = 12;
  for (let i = 0; i < N; i++) {
    const a = at(-1.05 + (2.1 * i) / N, deckY, 0);
    const b = at(-1.05 + (2.1 * (i + 1)) / N, deckY, 0);
    const g = new THREE.BoxGeometry(a.distanceTo(b) + 0.002, 0.016, 0.1);
    g.rotateY(-Math.atan2(n.z, n.x));
    const m = a.add(b).multiplyScalar(0.5);
    kit.add("red", g.translate(m.x, m.y, m.z));
  }
  // two arches over the deck, with hangers down to it
  const rise = 0.16;
  const archY = (k: number) => deckY + rise * (1 - k * k);
  for (const side of [-0.05, 0.05]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const k = -1 + (2 * i) / 24;
      pts.push(at(k, archY(k), side));
    }
    kit.add(
      "red",
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.011, 6),
    );
    for (let i = 1; i < 8; i++) {
      const k = -1 + (2 * i) / 8;
      kit.bar("red", at(k, deckY, side), at(k, archY(k), side), 0.0035, 4);
    }
    // rail
    kit.bar(
      "red",
      at(-1.05, deckY + 0.035, side),
      at(1.05, deckY + 0.035, side),
      0.004,
      4,
    );
  }
  for (const k of [-0.3, 0, 0.3])
    kit.bar("red", at(k, archY(k), -0.05), at(k, archY(k), 0.05), 0.005, 4);
  // stone feet on each bank
  for (const k of [-1, 1]) {
    const p = at(k, 0, 0);
    const g = height(p.x, p.z);
    const h = deckY - g + 0.04;
    const foot = new THREE.BoxGeometry(0.07, h, 0.13);
    foot.rotateY(-Math.atan2(n.z, n.x));
    kit.add("stone", foot.translate(p.x, g - 0.04 + h / 2, p.z));
  }
}

function tower(kit: Kit) {
  const [cx, cz] = cellCentre(...TOWER_CELL);
  const g = height(cx, cz) - 0.02;
  const H = 1.2;
  const half = (y: number) => 0.095 * Math.pow(1 - y / H, 1.6) + 0.016;
  const corner = (y: number, i: number) => {
    const a = (i / 4) * TAU + Math.PI / 4;
    const r = half(y) * Math.SQRT2;
    return v(cx + Math.cos(a) * r, g + y, cz + Math.sin(a) * r);
  };
  const LEVELS = 10;
  for (let j = 0; j < LEVELS; j++) {
    const y0 = (H * j) / LEVELS;
    const y1 = (H * (j + 1)) / LEVELS;
    // red and white bands, red at the top like a warning to aircraft
    const paint: Paint = j % 2 === 1 || j >= LEVELS - 2 ? "red" : "white";
    for (let i = 0; i < 4; i++) {
      kit.bar(paint, corner(y0, i), corner(y1, i), 0.008, 5);
      kit.bar(paint, corner(y1, i), corner(y1, (i + 1) % 4), 0.004, 4);
      kit.bar(paint, corner(y0, i), corner(y1, (i + 1) % 4), 0.003, 4);
      kit.bar(paint, corner(y0, (i + 1) % 4), corner(y1, i), 0.003, 4);
    }
  }
  // two lookout decks and the mast
  for (const [y, r, h] of [
    [0.52, 0.075, 0.055],
    [0.9, 0.045, 0.035],
  ]) {
    kit.add(
      "white",
      new THREE.CylinderGeometry(r, r * 0.92, h, 8).translate(cx, g + y, cz),
    );
    kit.add(
      "glass",
      new THREE.CylinderGeometry(r * 1.02, r * 1.02, h * 0.45, 8).translate(
        cx,
        g + y + h * 0.08,
        cz,
      ),
    );
  }
  kit.bar("white", v(cx, g + H, cz), v(cx, g + H + 0.14, cz), 0.007);
  kit.bar("red", v(cx, g + H + 0.14, cz), v(cx, g + H + 0.3, cz), 0.004);
}

function boat(kit: Kit) {
  // hull outline seen from above, bow towards -x
  const outline = new THREE.Shape();
  outline.moveTo(0.15, -0.05);
  outline.lineTo(-0.09, -0.05);
  outline.quadraticCurveTo(-0.15, -0.035, -0.18, 0);
  outline.quadraticCurveTo(-0.15, 0.035, -0.09, 0.05);
  outline.lineTo(0.15, 0.05);
  outline.lineTo(0.15, -0.05);
  const hull = (depth: number, y: number, s: number) => {
    const g = new THREE.ExtrudeGeometry(outline, {
      depth,
      bevelEnabled: false,
    });
    g.rotateX(Math.PI / 2);
    g.scale(s, 1, s);
    return g.translate(0, y + depth, 0);
  };
  kit.add("red", hull(0.025, -0.02, 0.97));
  kit.add("white", hull(0.04, 0.005, 1));
  kit.box("white", 0.09, 0.055, 0.075, 0.05, 0.072, 0);
  kit.box("boatBlue", 0.105, 0.012, 0.088, 0.05, 0.105, 0);
  kit.box("glass", 0.002, 0.022, 0.06, 0.004, 0.08, 0);
  kit.bar("white", v(-0.05, 0.045, 0), v(-0.05, 0.22, 0), 0.004);
  kit.bar("white", v(-0.05, 0.2, 0), v(0.12, 0.11, 0), 0.0025, 4);
}

/* ------------------------------------------------------------------ the Ferris wheel turns, so it gets its own parts */
const WHEEL_R = 0.27;
const CABINS = 12;
const CABIN_COLOURS = [
  "#ff8fb8",
  "#ffd166",
  "#7fd0ff",
  "#9be3b8",
  "#ff6b6b",
  "#c3a6ff",
];

function FerrisWheel({ mats }: { mats: Record<Paint, THREE.Material> }) {
  const parts = useMemo(() => {
    const [x0, cz] = cellCentre(...WHEEL_CELL);
    // a little west of the park's middle, so the rim clears the next block's buildings
    const cx = x0 - 0.04;
    const g = height(cx, cz) - 0.01;
    const hubY = g + WHEEL_R + 0.06;
    const legs = new Kit();
    for (const s of [-1, 1]) {
      for (const k of [-1, 1])
        legs.bar(
          "white",
          v(cx + k * 0.16, g, cz + s * 0.05),
          v(cx, hubY, cz + s * 0.03),
          0.007,
        );
      legs.bar(
        "white",
        v(cx - 0.08, g + 0.15, cz + s * 0.045),
        v(cx + 0.08, g + 0.15, cz + s * 0.045),
        0.004,
      );
    }
    legs.box("stone", 0.4, 0.03, 0.16, cx, g + 0.005, cz);
    legs.bar(
      "white",
      v(cx, hubY, cz - 0.04),
      v(cx, hubY, cz + 0.04),
      0.016,
      10,
    );

    const wheel = new Kit();
    for (const z of [-0.022, 0.022])
      wheel.add(
        "white",
        new THREE.TorusGeometry(WHEEL_R, 0.006, 6, 64).translate(0, 0, z),
      );
    wheel.add("white", new THREE.TorusGeometry(WHEEL_R * 0.55, 0.004, 5, 40));
    for (let i = 0; i < CABINS * 2; i++) {
      const a = (i / (CABINS * 2)) * TAU;
      const p = v(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 0);
      for (const z of [-0.022, 0.022])
        wheel.bar("white", v(0, 0, z), p.clone().setZ(z), 0.0025, 4);
    }
    for (let i = 0; i < CABINS; i++) {
      const a = (i / CABINS) * TAU;
      wheel.bar(
        "red",
        v(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, -0.03),
        v(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R, 0.03),
        0.004,
        4,
      );
    }
    const cabin = new THREE.BoxGeometry(0.042, 0.046, 0.042);
    const cabinMats = CABIN_COLOURS.map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }),
    );
    return {
      legs: legs.build(mats),
      wheel: wheel.build(mats),
      cabin,
      cabinMats,
      hub: v(cx, hubY, cz),
    };
  }, [mats]);
  const wheel = useRef<THREE.Group>(null);
  const cabins = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime * 0.12;
    wheel.current!.rotation.z = t;
    cabins.current!.children.forEach((c, i) => {
      const a = t + (i / CABINS) * TAU;
      // cabins hang level as the wheel turns
      c.position.set(Math.cos(a) * WHEEL_R, Math.sin(a) * WHEEL_R - 0.03, 0);
    });
  });
  return (
    <group>
      <primitive object={parts.legs} />
      <group position={parts.hub}>
        <group ref={wheel}>
          <primitive object={parts.wheel} />
        </group>
        <group ref={cabins}>
          {Array.from({ length: CABINS }, (_, i) => (
            <mesh
              key={i}
              geometry={parts.cabin}
              material={parts.cabinMats[i % parts.cabinMats.length]}
            />
          ))}
        </group>
      </group>
    </group>
  );
}

/* ------------------------------------------------------------------ cherry petals */
const PETAL_TIME = { value: 0 };
function petalMaterial(uniforms: { uTime: Uniform; uPx: Uniform }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aBase;
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uPx;
      varying float vAngle;
      varying float vShade;
      varying float vFade;
      varying float vFlip;
      void main() {
        vec3 pos = aBase;
        float t = uTime;
        vFade = 1.0;
        vFlip = 1.0;
        float size = 0.07 + aSeed.y * 0.04;
        if (aSeed.w > 0.5) {
          // blown off the trees: carried downwind towards the sea, tumbling, then gone
          float p = fract(aSeed.x + t * (0.045 + aSeed.y * 0.035));
          float gust = 1.0 + 0.3 * sin(t * 0.45 + aSeed.z * 2.0);
          pos += vec3(-1.0, 0.0, 0.42) * p * (2.0 + aSeed.z * 2.2) * gust;
          // lifted by the wind, then settling
          pos.y += sin(p * 3.14159) * (0.3 + aSeed.y * 0.5) - p * 0.25;
          pos.x += sin(t * 1.9 + aSeed.z * 17.0) * 0.05;
          pos.y += sin(t * 2.3 + aSeed.x * 13.0) * 0.04;
          pos.z += cos(t * 1.6 + aSeed.y * 11.0) * 0.05;
          // fade in at the tree and out at the end, so none of them pop
          vFade = smoothstep(0.0, 0.08, p) * smoothstep(1.0, 0.82, p);
          vFlip = abs(cos(t * (2.0 + aSeed.y * 3.0) + aSeed.z * 6.3));
          size = 0.09 + aSeed.y * 0.05;
        } else {
          // floating on the sea, rocking a little
          pos.x += sin(t * 0.25 + aSeed.z * 6.3) * 0.03;
          pos.z += cos(t * 0.2 + aSeed.x * 6.3) * 0.03;
        }
        vAngle = aSeed.z * 6.283 + t * (aSeed.w > 0.5 ? 1.5 + aSeed.y * 2.0 : 0.1) * (aSeed.x > 0.5 ? 1.0 : -1.0);
        vShade = aSeed.y;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_PointSize = size * uPx / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAngle;
      varying float vShade;
      varying float vFade;
      varying float vFlip;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float c = cos(vAngle), s = sin(vAngle);
        p = mat2(c, -s, s, c) * p;
        // a tumbling petal shows its edge now and then
        p.x /= max(vFlip, 0.22);
        // an oval petal with a small notch at its tip
        float d = length(p * vec2(1.0, 1.7));
        float notch = smoothstep(0.06, 0.0, length(p - vec2(0.0, 0.3)));
        float a = smoothstep(0.42, 0.34, d) * (1.0 - notch);
        if (a * vFade < 0.02) discard;
        vec3 pink = pow(mix(vec3(255.0, 176.0, 204.0), vec3(255.0, 222.0, 234.0), vShade) / 255.0, vec3(2.2));
        gl_FragColor = vec4(pink, a * 0.95 * vFade);
      }`,
  });
}

function Petals({ mobile, px }: { mobile: boolean; px: Uniform }) {
  const parts = useMemo(() => {
    const rand = rng(131);
    const base: number[] = [];
    const seed: number[] = [];
    const nSea = mobile ? 180 : 320;
    const nAir = mobile ? 240 : 520;
    for (let k = 0, n = 0; n < nSea && k < 20000; k++) {
      const x = -6 + rand() * 6;
      const z = -3.8 + rand() * 7.6;
      if (islandRho(x, z) > 0.96 || height(x, z) > -0.05) continue;
      base.push(x, 0.015, z);
      seed.push(rand(), rand(), rand(), 0);
      n++;
    }
    // they set off from about the height of the tree tops, anywhere over the land
    for (let k = 0, n = 0; n < nAir && k < 20000; k++) {
      const x = -1.2 + rand() * 7.2;
      const z = -3 + rand() * 6.4;
      const h = height(x, z);
      if (islandRho(x, z) > 0.9 || h < 0.1) continue;
      base.push(x, h + 0.25 + rand() * 0.3, z);
      seed.push(rand(), rand(), rand(), 1);
      n++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(base, 3));
    g.setAttribute("aBase", new THREE.Float32BufferAttribute(base, 3));
    g.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 4));
    return { g, mat: petalMaterial({ uTime: PETAL_TIME, uPx: px }) };
  }, [mobile, px]);
  useFrame((state) => {
    PETAL_TIME.value = state.clock.elapsedTime;
  });
  return (
    <points
      geometry={parts.g}
      material={parts.mat}
      frustumCulled={false}
      renderOrder={5}
    />
  );
}

/* ------------------------------------------------------------------ all together */
export default function Landmarks({
  mobile,
  px,
}: {
  mobile: boolean;
  px: Uniform;
}) {
  const parts = useMemo(() => {
    const mats = {} as Record<Paint, THREE.Material>;
    for (const k of Object.keys(COLOURS) as Paint[])
      mats[k] = new THREE.MeshStandardMaterial({
        color: COLOURS[k],
        roughness: k === "gold" ? 0.35 : k === "glass" ? 0.15 : 0.6,
        metalness: k === "gold" ? 0.4 : 0,
      });
    const still = new Kit();
    pagodaAndTorii(still);
    bridge(still);
    tower(still);
    const boatKit = new Kit();
    boat(boatKit);
    const boatGroup = boatKit.build(mats);
    return { mats, still: still.build(mats), boat: boatGroup };
  }, []);
  const boatRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const b = boatRef.current!;
    b.position.y = Math.sin(t * 1.4) * 0.006;
    b.rotation.x = Math.sin(t * 1.1) * 0.03;
    b.rotation.z = Math.sin(t * 0.9 + 1) * 0.02;
  });
  return (
    <group>
      <primitive object={parts.still} />
      <group position={[BOAT[0], 0, BOAT[1]]} rotation={[0, 0.5, 0]}>
        <group ref={boatRef}>
          <primitive object={parts.boat} />
        </group>
      </group>
      <FerrisWheel mats={parts.mats} />
      <Petals mobile={mobile} px={px} />
    </group>
  );
}
