import * as THREE from "three";
import {
  BOTTOM,
  CITY_CELL,
  CITY_O,
  CLOUD_BASE,
  CLOUD_C,
  MAP,
  OUTLINE_GLSL,
  ROAD,
  WATER_TABLE,
} from "@/lib/island";

/* ------------------------------------------------------------------ shared GLSL */

/** sRGB colour written as 0..255, turned into the linear light the renderer works in */
const SRGB = /* glsl */ `
vec3 srgb(float r, float g, float b) { return pow(vec3(r, g, b) / 255.0, vec3(2.2)); }
`;

/** Value noise on an integer hash of our own. */
const NOISE = /* glsl */ `
float hash2(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p)) + 4096);
  uint h = (q.x * 2654435761u) ^ (q.y * 2246822519u);
  h ^= h >> 15u;
  h *= 3266489917u;
  h ^= h >> 13u;
  return float(h & 0xffffffu) / 16777215.0;
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), u.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), u.x), u.y);
}
float fbm2(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s;
}
`;

const MAP_GLSL = /* glsl */ `
uniform sampler2D uHeight;
const vec4 MAP_BOUNDS = vec4(${MAP.x0.toFixed(4)}, ${MAP.x1.toFixed(4)}, ${MAP.z0.toFixed(4)}, ${MAP.z1.toFixed(4)});
float groundAt(vec2 xz) {
  vec2 uv = (xz - MAP_BOUNDS.xz) / (MAP_BOUNDS.yw - MAP_BOUNDS.xz);
  return texture(uHeight, uv).r;
}
`;

/* ------------------------------------------------------------------ the top of the island */

/** Streets, pavements and parks, drawn where the city is (aCity = 1). */
const CITY_GLSL = /* glsl */ `
const vec2 CITY_O = vec2(${CITY_O[0].toFixed(3)}, ${CITY_O[1].toFixed(3)});
const float CELL = ${CITY_CELL.toFixed(3)};
const float ROAD = ${ROAD.toFixed(3)};
// same hash as isPark() in island.ts
bool parkCell(vec2 cell) {
  uint h = uint(int(cell.x) + 64) * 374761393u + uint(int(cell.y) + 64) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  h ^= h >> 16u;
  return h % 6u == 0u;
}
vec3 cityGround(vec2 xz) {
  vec2 g = (xz - CITY_O) / CELL;
  vec2 cell = floor(g);
  vec2 d = (0.5 - abs(fract(g) - 0.5)) * CELL; // distance to the block's edges
  float edge = min(d.x, d.y);
  vec3 col = parkCell(cell) ? srgb(118.0, 196.0, 88.0) : srgb(214.0, 208.0, 198.0);
  float walk = 1.0 - smoothstep(ROAD * 0.5 + 0.02, ROAD * 0.5 + 0.025, edge);
  col = mix(col, srgb(236.0, 231.0, 221.0), walk);
  float road = 1.0 - smoothstep(ROAD * 0.5 - 0.003, ROAD * 0.5 + 0.003, edge);
  col = mix(col, srgb(112.0, 120.0, 138.0), road);
  // dashed white line down the middle of each road
  float along = d.x < d.y ? g.y : g.x;
  float dash = step(0.5, fract(along * 5.0)) * (1.0 - smoothstep(0.003, 0.006, edge));
  return mix(col, vec3(1.0), dash * road * 0.85);
}
`;

/** Clips a vertex-coloured standard material to the island's outline, and paints the city's streets. */
export function terrainMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aCity;\nvarying vec2 vXZ;\nvarying float vCity;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvXZ = position.xz;\nvCity = aCity;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec2 vXZ;\nvarying float vCity;\n${OUTLINE_GLSL}\n${SRGB}\n${CITY_GLSL}`,
      )
      .replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif (islandRho(vXZ) > 1.0) discard;",
      )
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\nif (vCity > 0.01) diffuseColor.rgb = mix(diffuseColor.rgb, cityGround(vXZ), smoothstep(0.35, 0.8, vCity));",
      );
  };
  mat.customProgramCacheKey = () => "island-top";
  return mat;
}

/** Buildings (instanced boxes): rows of windows on the walls, a pale roof, a darker shopfront at street level. */
export function buildingMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec2 aSpan;\nvarying vec2 vSpan;\nvarying vec3 vCityPos;\nvarying vec3 vCityN;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSpan = aSpan;\nvCityN = normal;\nvCityPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec2 vSpan;\nvarying vec3 vCityPos;\nvarying vec3 vCityN;",
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        if (abs(vCityN.y) < 0.5) {
          float u = abs(vCityN.x) > 0.5 ? vCityPos.z : vCityPos.x;
          float y = vCityPos.y - vSpan.x;
          float wx = fract(u / 0.05 + 0.5);
          float wy = fract(y / 0.065);
          float win = step(0.26, wx) * step(wx, 0.74) * step(0.3, wy) * step(wy, 0.78);
          win *= step(0.07, y) * step(y, vSpan.y - vSpan.x - 0.03);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.5, 0.72), win * 0.8);
          diffuseColor.rgb *= mix(0.72, 1.0, step(0.055, y));
        } else if (vCityN.y > 0.5) {
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75), 0.5);
        }`,
      );
  };
  mat.customProgramCacheKey = () => "buildings";
  return mat;
}

/* ------------------------------------------------------------------ the cut face: soil, rock and groundwater */

export function wallMaterial(uniforms: {
  uTime: { value: number };
  uGround: { value: number };
}) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float aTop;\nattribute float aSea;\nvarying float vTop;\nvarying float vSea;\nvarying vec3 vWall;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvTop = aTop;\nvSea = aSea;\nvWall = position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float uTime;
        uniform float uGround;
        varying float vTop;
        varying float vSea;
        varying vec3 vWall;
        ${SRGB}
        ${NOISE}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          float y = vWall.y;
          float d = vTop - y;
          float around = atan(vWall.z / ${0.63}, vWall.x) * 6.0;
          // slow wobble for the edges between layers, and fine grain inside them
          float warp = fbm2(vec2(around * 0.6, y * 2.0)) - 0.5;
          float grain = vnoise(vec2(around * 9.0, y * 40.0));

          // stone: broad, clean strata in warm sandstone colours
          float layer = y * 2.4 + warp * 0.45;
          float id = floor(layer);
          float f = fract(layer);
          float pick = hash2(vec2(id, 7.0));
          vec3 rock = mix(srgb(178.0, 132.0, 108.0), srgb(204.0, 160.0, 128.0), pick);
          rock = mix(rock, srgb(156.0, 112.0, 92.0), step(0.78, pick));
          // a thin darker seam where one stratum sits on the next
          rock *= 1.0 - 0.16 * smoothstep(0.05, 0.0, f) - 0.06 * smoothstep(0.12, 0.0, 1.0 - f);
          rock *= 0.95 + 0.07 * grain;

          vec3 col = rock;
          if (vSea > 0.5) {
            // under the seabed: clean sand, then stone
            vec3 sand = mix(srgb(236.0, 210.0, 160.0), srgb(212.0, 176.0, 124.0), smoothstep(0.0, 0.28, d));
            sand *= 0.96 + 0.06 * grain;
            col = mix(sand, rock, smoothstep(0.26, 0.3, d + warp * 0.08));
          } else {
            // grass along the top, with tufts hanging over the edge
            float tuft = pow(vnoise(vec2(around * 3.0, 1.7)), 3.0);
            float lip = 0.035 + tuft * 0.07 + warp * 0.012;
            vec3 grass = mix(srgb(96.0, 168.0, 70.0), srgb(122.0, 188.0, 84.0), grain);
            // warm topsoil with a few pebbles, then caramel clay
            vec3 topsoil = mix(srgb(122.0, 78.0, 52.0), srgb(142.0, 94.0, 60.0), grain);
            float pebble = smoothstep(0.84, 0.9, vnoise(vec2(around * 22.0, y * 60.0)));
            topsoil = mix(topsoil, srgb(196.0, 160.0, 128.0), pebble * 0.7);
            vec3 clay = mix(srgb(200.0, 144.0, 92.0), srgb(218.0, 166.0, 108.0), grain);
            float soilEnd = 0.17 + warp * 0.08;
            col = mix(clay, topsoil, smoothstep(soilEnd + 0.015, soilEnd - 0.015, d));
            col = mix(col, grass, smoothstep(lip + 0.01, lip - 0.01, d));
            // stone starts just under high ground, and below the groundwater under the lowland
            float wt = ${WATER_TABLE.toFixed(3)} + warp * 0.05;
            float rockTop = mix(wt - 0.3, vTop - 0.45, smoothstep(0.6, 1.2, vTop));
            col = mix(col, rock, smoothstep(rockTop + 0.02, rockTop - 0.02, y));
            // groundwater: a clear blue layer of wet gravel, glinting, with a bright water table on top
            float wet = smoothstep(wt + 0.012, wt - 0.012, y) * smoothstep(wt - 0.32, wt - 0.29, y);
            float gravel = vnoise(vec2(around * 16.0, y * 46.0));
            vec3 water = mix(srgb(58.0, 152.0, 210.0), srgb(132.0, 204.0, 238.0), smoothstep(0.5, 0.8, gravel) * 0.7);
            col = mix(col, water, wet * (0.78 + 0.22 * uGround));
            col += smoothstep(0.012, 0.0, abs(y - wt)) * srgb(200.0, 238.0, 255.0) * 0.6;
            float sparkle = smoothstep(0.84, 0.96, vnoise(vec2(around * 7.0 + uTime * 0.9, y * 30.0)));
            col += wet * sparkle * (0.3 + 0.7 * uGround) * srgb(190.0, 240.0, 255.0) * 0.8;
          }
          // a soft shadow just under the top edge, and gently darker towards the underside
          col *= 0.86 + 0.14 * smoothstep(0.0, 0.08, d);
          col *= mix(0.68, 1.0, smoothstep(${BOTTOM.toFixed(3)}, ${(BOTTOM + 0.7).toFixed(3)}, y));
          diffuseColor.rgb = col;
        }`,
      );
  };
  mat.customProgramCacheKey = () => "island-wall";
  return mat;
}

/* ------------------------------------------------------------------ the sea */

export function seaMaterial(uniforms: {
  uTime: { value: number };
  uHeat: { value: number };
  uHeight: { value: THREE.Texture };
  uSunDir: { value: THREE.Vector3 };
}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeat;
      uniform vec3 uSunDir;
      varying vec3 vWorld;
      ${OUTLINE_GLSL}
      ${MAP_GLSL}
      ${SRGB}
      ${NOISE}
      void main() {
        vec2 xz = vWorld.xz;
        if (islandRho(xz) > 1.0) discard;
        float depth = -groundAt(xz);
        if (depth < -0.004) discard;
        // small waves: slope from two drifting noise fields
        vec2 p = xz * 3.2;
        float e = 0.05;
        float w0 = fbm2(p + vec2(uTime * 0.35, uTime * 0.2)) + fbm2(p * 1.7 - vec2(uTime * 0.25, -uTime * 0.3));
        float wx = fbm2(p + vec2(e, 0) + vec2(uTime * 0.35, uTime * 0.2)) + fbm2((p + vec2(e, 0)) * 1.7 - vec2(uTime * 0.25, -uTime * 0.3));
        float wz = fbm2(p + vec2(0, e) + vec2(uTime * 0.35, uTime * 0.2)) + fbm2((p + vec2(0, e)) * 1.7 - vec2(uTime * 0.25, -uTime * 0.3));
        vec3 n = normalize(vec3((w0 - wx) * 2.2, 1.0, (w0 - wz) * 2.2));
        vec3 v = normalize(cameraPosition - vWorld);

        vec3 shallow = srgb(140.0, 244.0, 226.0);
        vec3 mid = srgb(38.0, 190.0, 196.0);
        vec3 deep = srgb(20.0, 92.0, 150.0);
        vec3 col = mix(shallow, mid, smoothstep(0.0, 0.22, depth));
        col = mix(col, deep, smoothstep(0.25, 0.85, depth));
        float lit = 0.75 + 0.35 * max(dot(n, uSunDir), 0.0);
        col *= lit;
        // the evening sky reflected at a glancing angle
        float fres = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 4.0);
        col = mix(col, srgb(222.0, 246.0, 252.0), fres * 0.3);
        // glitter on the path of sunlight
        vec3 hv = normalize(uSunDir + v);
        float spec = pow(max(dot(n, hv), 0.0), 220.0);
        col += srgb(255.0, 214.0, 140.0) * spec * (2.2 + 2.5 * uHeat);
        // warm shimmer when the Sun heats the water
        float shimmer = smoothstep(0.55, 0.9, vnoise(xz * 6.0 + vec2(0.0, uTime * 1.4)));
        col += srgb(255.0, 170.0, 90.0) * shimmer * uHeat * 0.18 * smoothstep(0.05, 0.4, depth);
        // foam where the waves meet the sand
        float shore = 1.0 - smoothstep(0.0, 0.07, depth);
        float bands = smoothstep(0.45, 0.75, sin(depth * 90.0 - uTime * 2.4 + vnoise(xz * 5.0) * 6.0) * 0.5 + 0.5);
        float foam = shore * mix(0.55, 1.0, bands);
        col = mix(col, srgb(250.0, 252.0, 255.0), foam * 0.85);
        float alpha = mix(0.55, 0.93, smoothstep(0.0, 0.5, depth));
        gl_FragColor = vec4(col, max(alpha, foam * 0.9));
      }`,
  });
}

/** The see-through side of the sea where the slab is cut. */
export function seaSideMaterial(uniforms: { uTime: { value: number } }) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aBed;
      varying vec3 vWorld;
      varying float vBed;
      varying vec3 vN;
      void main() {
        vBed = aBed;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorld;
      varying float vBed;
      varying vec3 vN;
      ${SRGB}
      ${NOISE}
      void main() {
        float t = clamp(-vWorld.y / max(-vBed, 0.05), 0.0, 1.0);
        vec3 col = mix(srgb(96.0, 226.0, 218.0), srgb(24.0, 110.0, 160.0), t);
        // light rippling through the water
        float around = atan(vWorld.z, vWorld.x) * 9.0;
        float c = vnoise(vec2(around * 3.0 + uTime * 0.4, vWorld.y * 7.0 - uTime * 0.3));
        col += srgb(200.0, 255.0, 245.0) * smoothstep(0.7, 0.95, c) * (1.0 - t) * 0.35;
        // bright edge where the surface meets the glass
        float top = smoothstep(-0.035, 0.0, vWorld.y);
        col = mix(col, srgb(235.0, 255.0, 250.0), top * 0.8);
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = pow(clamp(1.0 - abs(dot(normalize(vN), v)), 0.0, 1.0), 3.0);
        float alpha = mix(0.42, 0.72, t) + fres * 0.2 + top * 0.3;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }`,
  });
}

/* ------------------------------------------------------------------ rivers, streams and the waterfall */

/** Running water on a ribbon: u across it (0..1), v along it in scene units. */
export function streamMaterial(
  uniforms: {
    uTime: { value: number };
    uFlow: { value: number };
    /** fades the whole ribbon in and out */
    uShow: { value: number };
  },
  speed: number,
  foamy: number,
) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      ...uniforms,
      uSpeed: { value: speed },
      uFoamy: { value: foamy },
    },
    vertexShader: /* glsl */ `
      attribute float aFade;
      varying vec2 vUv;
      varying float vFade;
      void main() {
        vUv = uv;
        vFade = aFade;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlow;
      uniform float uShow;
      uniform float uSpeed;
      uniform float uFoamy;
      varying vec2 vUv;
      varying float vFade;
      ${SRGB}
      ${NOISE}
      void main() {
        float across = abs(vUv.x * 2.0 - 1.0);
        float run = vUv.y * 4.0 - uTime * uSpeed;
        float streak = vnoise(vec2(vUv.x * 7.0, run * 1.6)) * 0.6 + vnoise(vec2(vUv.x * 15.0, run * 3.1)) * 0.4;
        vec3 col = mix(srgb(70.0, 224.0, 214.0), srgb(30.0, 150.0, 190.0), 1.0 - across);
        float foam = smoothstep(0.62 - uFoamy * 0.25, 0.9, streak) + smoothstep(0.72, 1.0, across) * 0.6;
        col = mix(col, srgb(240.0, 255.0, 252.0), clamp(foam, 0.0, 1.0) * (0.45 + 0.4 * uFlow));
        col *= 0.75 + 0.5 * uFlow;
        float alpha = (0.62 + 0.3 * uFlow) * smoothstep(1.0, 0.86, across) * vFade * uShow;
        gl_FragColor = vec4(col, alpha);
      }`,
  });
}

/* ------------------------------------------------------------------ clouds */

/** Puffs of one cloud (instanced). Each puff grows in when the cloud's amount passes its delay. */
export function cloudMaterial(uniforms: {
  uCloud: { value: number };
  uTrail: { value: number };
  uDark: { value: number };
  uTime: { value: number };
  uSunDir: { value: THREE.Vector3 };
}) {
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      attribute float aDelay;
      attribute float aTrail;
      uniform float uCloud;
      uniform float uTrail;
      uniform float uTime;
      varying vec3 vN;
      varying vec3 vWorld;
      varying float vTrail;
      ${NOISE}
      void main() {
        float amount = mix(uCloud, uTrail, aTrail);
        float grow = smoothstep(aDelay * 0.75, aDelay * 0.75 + 0.25, amount);
        vec3 p = position;
        // lumpy surface, slowly churning
        float bump = vnoise(p.xy * 3.0 + vec2(aDelay * 40.0, uTime * 0.05)) + vnoise(p.yz * 3.0 + aDelay * 17.0);
        p += normal * (bump - 1.0) * 0.16;
        p *= grow;
        vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0);
        vWorld = w.xyz;
        vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
        vTrail = aTrail;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uDark;
      uniform vec3 uSunDir;
      varying vec3 vN;
      varying vec3 vWorld;
      varying float vTrail;
      ${SRGB}
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(cameraPosition - vWorld);
        float dark = uDark * (1.0 - vTrail * 0.7);
        float wrap = clamp((dot(n, uSunDir) + 0.45) / 1.45, 0.0, 1.0);
        vec3 lit = mix(srgb(255.0, 255.0, 255.0), srgb(170.0, 178.0, 196.0), dark);
        vec3 warm = mix(srgb(255.0, 246.0, 228.0), lit, 0.5);
        vec3 shade = mix(srgb(228.0, 206.0, 228.0), srgb(98.0, 106.0, 130.0), dark);
        vec3 col = mix(shade, mix(lit, warm, smoothstep(0.6, 1.0, wrap)), wrap);
        // flat, darker underside, as clouds have
        col *= mix(mix(0.62, 0.45, dark), 1.0, smoothstep(${CLOUD_BASE.toFixed(2)}, ${(CLOUD_BASE + 0.7).toFixed(2)}, vWorld.y) * (1.0 - vTrail) + vTrail);
        float rim = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 2.0);
        col += rim * mix(srgb(255.0, 255.0, 255.0), srgb(150.0, 156.0, 176.0), dark) * 0.3;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/* ------------------------------------------------------------------ rain */

export function rainMaterial(uniforms: {
  uTime: { value: number };
  uRain: { value: number };
  uHeight: { value: THREE.Texture };
}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed;
      attribute float aEnd;
      uniform float uTime;
      uniform float uRain;
      varying float vAlpha;
      ${MAP_GLSL}
      void main() {
        vec2 xz = vec2(${CLOUD_C[0].toFixed(2)} + (aSeed.x - 0.5) * 3.9, ${CLOUD_C[2].toFixed(2)} + (aSeed.z - 0.5) * 2.0);
        float ground = max(groundAt(xz), 0.0);
        float top = ${(CLOUD_BASE + 0.1).toFixed(2)};
        float fall = fract(uTime * (0.55 + aSeed.y * 0.25) + aSeed.y * 7.0);
        float y = mix(top, ground, fall) + aEnd * 0.2;
        vec3 p = vec3(xz.x - fall * 0.25, y, xz.y);
        float on = step(aSeed.w, uRain);
        vAlpha = on * smoothstep(0.0, 0.08, fall) * smoothstep(1.0, 0.92, fall) * (0.5 + 0.4 * aEnd);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      ${SRGB}
      void main() {
        gl_FragColor = vec4(srgb(70.0, 140.0, 225.0), vAlpha);
      }`,
  });
}

/* ------------------------------------------------------------------ vapour, and drops seeping into the ground */

const SPRITE = /* glsl */ `
float softDot() {
  float d = length(gl_PointCoord - 0.5);
  return pow(smoothstep(0.5, 0.0, d), 2.6);
}
`;

/**
 * Rising wisps. aBase is where each wisp starts, aSeed holds (phase offset, speed, wobble, threshold).
 * `toCloud` bends the path towards the cloud; `height` is how far a wisp climbs.
 */
export function vapourMaterial(
  uniforms: {
    uTime: { value: number };
    uAmount: { value: number };
    uPx: { value: number };
  },
  opts: {
    height: number;
    toCloud: number;
    size: number;
    tint: [number, number, number];
  },
) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aBase;
      attribute vec4 aSeed;
      uniform float uTime;
      uniform float uAmount;
      uniform float uPx;
      varying float vAlpha;
      void main() {
        float p = fract(uTime * (0.06 + aSeed.y * 0.05) + aSeed.x);
        vec3 pos = aBase;
        pos.y += p * ${opts.height.toFixed(2)};
        pos.x += p * p * ${opts.toCloud.toFixed(2)} * (${CLOUD_C[0].toFixed(2)} - aBase.x) + sin(p * 7.0 + aSeed.z * 6.3) * 0.14;
        pos.z += p * p * ${opts.toCloud.toFixed(2)} * (${CLOUD_C[2].toFixed(2)} - aBase.z) + cos(p * 5.0 + aSeed.z * 4.1) * 0.1;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float on = step(aSeed.w, uAmount);
        vAlpha = on * sin(3.14159 * p) * (0.16 + 0.3 * uAmount);
        gl_PointSize = ${opts.size.toFixed(2)} * (0.6 + p * 1.2) * uPx / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      ${SRGB}
      ${SPRITE}
      void main() {
        gl_FragColor = vec4(srgb(${opts.tint.map((c) => c.toFixed(1)).join(", ")}), softDot() * vAlpha);
      }`,
  });
}

/** Drops seeping down the cut face to the groundwater, then creeping along it towards the sea. */
export function seepMaterial(uniforms: {
  uTime: { value: number };
  uSoak: { value: number };
  uGround: { value: number };
  uPx: { value: number };
}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec4 aBase; // angle on the outline, ground height there, phase, threshold
      uniform float uTime;
      uniform float uSoak;
      uniform float uGround;
      uniform float uPx;
      varying float vAlpha;
      ${OUTLINE_GLSL}
      void main() {
        float p = fract(uTime * 0.07 + aBase.z);
        float wt = ${WATER_TABLE.toFixed(3)} - 0.12;
        float y;
        float t = aBase.x;
        float amount;
        if (p < 0.5) {
          float q = p / 0.5;
          y = mix(aBase.y - 0.04, wt, q * q);
          amount = uSoak;
        } else {
          float q = (p - 0.5) / 0.5;
          y = wt - 0.1 * q + sin(q * 9.0 + aBase.z * 20.0) * 0.02;
          t = mix(aBase.x, 2.05, q);
          amount = max(uSoak, uGround);
        }
        vec3 pos = outlinePoint(t, y, 0.006);
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        float on = step(aBase.w, amount);
        vAlpha = on * smoothstep(0.0, 0.06, p) * smoothstep(1.0, 0.9, p);
        gl_PointSize = 0.07 * uPx / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      ${SRGB}
      ${SPRITE}
      void main() {
        gl_FragColor = vec4(srgb(150.0, 232.0, 255.0) * 1.6, softDot() * vAlpha);
      }`,
  });
}

/* ------------------------------------------------------------------ arrows round the cycle */

export function arrowMaterial(
  uniforms: { uTime: { value: number }; uOpacity: { value: number } },
  color: string,
) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { ...uniforms, uColor: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        // chevrons running along the arrow
        float run = fract(vUv.x * 9.0 - uTime * 0.9);
        float glow = 0.55 + 0.45 * smoothstep(0.35, 0.0, abs(run - 0.5) - 0.12);
        float ends = smoothstep(0.0, 0.06, vUv.x);
        gl_FragColor = vec4(uColor * 1.4 * glow, uOpacity * ends * 0.9);
      }`,
  });
}

/* ------------------------------------------------------------------ Drip */

/** A jelly-like drop: lighter on top, a bright rim, and a shiny highlight. */
export function dropMaterial(uniforms: {
  uOpacity: { value: number };
  uSunDir: { value: THREE.Vector3 };
}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vView;
      varying float vUp;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        vUp = normal.y;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uSunDir;
      varying vec3 vN;
      varying vec3 vView;
      varying float vUp;
      ${SRGB}
      void main() {
        vec3 n = normalize(vN);
        vec3 v = normalize(vView);
        vec3 l = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
        vec3 col = mix(srgb(28.0, 140.0, 214.0), srgb(150.0, 236.0, 255.0), vUp * 0.5 + 0.5);
        col *= 0.75 + 0.35 * max(dot(n, l), 0.0);
        float rim = pow(clamp(1.0 - dot(n, v), 0.0, 1.0), 2.5);
        col += srgb(210.0, 250.0, 255.0) * rim * 0.9;
        float spec = pow(max(dot(n, normalize(l + v)), 0.0), 60.0);
        col += vec3(1.0) * spec * 2.2;
        gl_FragColor = vec4(col, uOpacity * (0.88 + rim * 0.12));
      }`,
  });
}

/* ------------------------------------------------------------------ the Sun */

export function sunMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vView;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vView;
      ${SRGB}
      void main() {
        float mu = clamp(dot(normalize(vN), normalize(vView)), 0.0, 1.0);
        vec3 col = mix(srgb(255.0, 150.0, 60.0), srgb(255.0, 226.0, 140.0), pow(mu, 0.7));
        gl_FragColor = vec4(col * 2.4, 1.0);
      }`,
  });
}

/* ------------------------------------------------------------------ the sky */

/** A big dome behind everything: deep blue overhead, pale at the horizon, misty below. */
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      ${SRGB}
      void main() {
        float y = vDir.y;
        // petal-pink spring sky, a little deeper overhead
        vec3 top = srgb(238.0, 140.0, 184.0);
        vec3 horizon = srgb(255.0, 212.0, 228.0);
        vec3 below = srgb(255.0, 228.0, 238.0);
        vec3 col = y > 0.0 ? mix(horizon, top, pow(clamp(y * 1.6, 0.0, 1.0), 0.8)) : mix(horizon, below, clamp(-y * 3.0, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
