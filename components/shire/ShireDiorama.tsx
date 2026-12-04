"use client";
// The Shire (Bag End) as a pop-up paper diorama, the first scene a visitor sees: the hobbit-hole in its hill, the
// garden, Frodo on the path, and the signpost with the About and Projects boards (clickable, like the room's). Built
// from the baked atlases (public/paper/shire, see components/shire/art.js) into a few merged meshes; lit by the sun.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CardBatch, type CardPlacement } from "@/lib/paper/cards";
import { makePaperAnim, makePaperLights, paperMaterial } from "@/lib/paper/look";
import {
  partMesh,
  at,
  backdrop,
  type Backdrop,
  type BakedAssets,
  cardMaterials,
  ceiling,
  placeInRoom,
  makePutAway,
  towardCentre,
  quadrantGround,
  reducedMotion,
  rng,
  seamClip,
  useBakedAssets,
  v3,
  signGlow,
} from "@/lib/paper/diorama";
import { SHIRE_FRAME, sceneState } from "@/components/sceneState";
import { FENCE, PATH, R_WALL, SPOTS, distToLine, type XZ } from "./layout";

const BASE = "/paper/shire/";
const LIGHTS = makePaperLights();
const ANIM = makePaperAnim();
// pushed out a little: its neighbours' sheets (Moria's, the Doors') overlap it at the seams
const HOUSE_SCALE = 1.3;
const FRODO_SCALE = 1.45;
const SIGN_SCALE = 1.3;
const SKY: Backdrop = { radius: R_WALL, lo: "#eef4e2", hi: "#8cbfe8", span: 46 };

// ---- where everything stands -------------------------------------------------------------------------------------
function layoutCards(batch: CardBatch) {
  const r = rng(77);
  const add = (id: string, o: CardPlacement) => {
    if (!batch.has(id)) return;
    // rounded things are bedded into the ground
    if (/^(shrub|mush)/.test(id)) {
      const b = batch.manifest.cards[id].box;
      o = { ...o, position: { ...o.position, y: o.position.y - (b[3] - b[1]) * (o.scale ?? 1) * 0.06 } };
    }
    batch.add(id, o);
  };
  const avoid: { p: XZ; r: number }[] = [
    { p: SPOTS.sign, r: 6.5 },
    { p: SPOTS.frodo, r: 2.5 },
    { p: SPOTS.mail, r: 2 },
    { p: SPOTS.lamp, r: 2 },
    { p: SPOTS.cart, r: 3.5 },
    { p: SPOTS.clothes, r: 4 },
    { p: SPOTS.tree, r: 5 },
  ];
  const free = (x: number, z: number, m: number, fromPath = 2.4) => {
    if (Math.abs(x) > -z - m * 1.2 - 1 || Math.hypot(x, z) > R_WALL - 10 - m || Math.hypot(x, z) < 12) return false;
    if (z < -66 + Math.abs(x) * 0.1) return false; // behind the hill nothing shows
    if (distToLine(x, z, PATH) < fromPath + m) return false;
    if (FENCE.some(([x0, x1, fz]) => x > x0 - m && x < x1 + m && Math.abs(z - fz) < 1 + m)) return false;
    return avoid.every((a) => Math.hypot(x - a.p[0], z - a.p[1]) > a.r + m);
  };
  const scatter = (n: number, m: number, fromPath: number, fn: (x: number, z: number, i: number) => void, rad0 = 14) => {
    let placed = 0;
    for (let tries = 0; placed < n && tries < n * 80; tries++) {
      const phi = (r() - 0.5) * (Math.PI / 2), rad = rad0 + Math.sqrt(r()) * (R_WALL - 12 - rad0);
      const x = Math.sin(phi) * rad, z = -Math.cos(phi) * rad;
      if (!free(x, z, m, fromPath)) continue;
      avoid.push({ p: [x, z], r: m });
      fn(x, z, placed++);
    }
  };
  let delay = 0;
  const popAt = (x: number, z: number) => 0.05 + (Math.hypot(x, z + 60) / 60) * 0.9 + r() * 0.12 + delay;

  // the far hills in the haze, on an arc just inside the back sheet (flat cards would run through its curve)
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.33, rad = 85.2 - (i % 2) * 0.6;
    const x = Math.sin(a) * rad, z = -Math.cos(a) * rad;
    add(`far${i % 2}`, { position: at(x, z), yaw: -a, scale: 1 + (i % 2) * 0.1, flip: i > 2, pop: 0.02, thickness: 0.3 });
  }
  // the downs at the back, Bag End's hill in front of them, the hobbit-hole dug into it
  add("downs2", { position: at(0, -84), scale: 1.05, pop: 0.05, thickness: 0.4 });
  add("downs0", { position: at(-36, -73), yaw: 0.5, pop: 0.08, thickness: 0.4 });
  add("downs1", { position: at(37, -72), yaw: -0.5, pop: 0.08, thickness: 0.4 });
  // smials in the far hillsides
  add("house", { position: at(-31, -69.5, 2.2), yaw: 0.5, scale: 0.28, pop: 0.12, thickness: 0.1 });
  add("house", { position: at(33, -69, 1.6), yaw: -0.5, scale: 0.24, flip: true, pop: 0.12, thickness: 0.1 });
  add("house", { position: at(-12, -82.5, 4.5), scale: 0.16, pop: 0.1, thickness: 0.08 });
  add("house", { position: at(15, -82.2, 3.6), scale: 0.15, flip: true, pop: 0.1, thickness: 0.08 });
  // woods between Bag End's hill and the downs: clumps of round trees showing over its shoulders
  for (const [x, z, k, sc] of [
    [-33, -77, 0, 1.05], [-27, -79.5, 1, 1.15], [-21, -78, 2, 0.95], [-38.5, -74.5, 2, 0.9],
    [24, -79, 1, 1.1], [30, -77, 0, 1.0], [36, -75.5, 2, 0.95], [19, -80.5, 0, 0.85],
    [-6, -81.5, 2, 0.7], [7, -81.8, 0, 0.75],
  ] as [number, number, number, number][]) {
    add(`roundTree${k}`, { position: at(x, z), yaw: towardCentre(x, z, 0.5) + (r() - 0.5) * 0.3, scale: sc, flip: r() < 0.5, sway: 0.008, pop: 0.12 + r() * 0.06, thickness: 0.15 });
  }
  // the village on the downs: hobbit-holes and trees set on the slopes (just in front of each down, at the height
  // of its slope there)
  const onDown = (down: string, [dx, dz]: XZ, yaw: number, sc: number, u: number, k: number, id: string, o: Partial<CardPlacement>) => {
    const b = batch.manifest.cards[down]?.box;
    if (!b) return;
    const half = ((b[2] - b[0]) / 2) * sc;
    const t = (1 - u) / 2, crest = b[3] * sc * 0.9 * Math.pow(Math.sin(Math.PI * t), 0.55);
    const lx = u * half, lz = 0.5;
    const x = dx + Math.cos(yaw) * lx + Math.sin(yaw) * lz, z = dz - Math.sin(yaw) * lx + Math.cos(yaw) * lz;
    add(id, { position: at(x, z, crest * k), yaw, pop: 0.1, thickness: 0.08, ...o });
  };
  for (const [u, k, kind, s] of [
    [-0.62, 0.3, "house", 0.17], [-0.34, 0.45, "house", 0.15], [0.42, 0.38, "house", 0.16], [0.7, 0.22, "house", 0.15],
    [-0.75, 0.25, "roundTree0", 0.42], [-0.5, 0.55, "roundTree2", 0.38], [-0.2, 0.62, "roundTree1", 0.36], [0.05, 0.7, "roundTree0", 0.34],
    [0.28, 0.6, "roundTree2", 0.36], [0.55, 0.5, "roundTree1", 0.4], [0.85, 0.2, "roundTree0", 0.42],
  ] as [number, number, string, number][]) {
    onDown("downs2", [0, -84], 0, 1.05, u, k, kind, { scale: s, flip: r() < 0.5 });
  }
  for (const [down, pos, yaw] of [["downs0", [-36, -73], 0.5], ["downs1", [37, -72], -0.5]] as [string, XZ, number][]) {
    for (const [u, k, kind, s] of [[-0.45, 0.35, "roundTree1", 0.45], [0.1, 0.5, "roundTree2", 0.4], [0.5, 0.3, "roundTree0", 0.48], [-0.1, 0.25, "house", 0.18]] as [number, number, string, number][]) {
      onDown(down, pos, yaw, 1, u * (yaw > 0 ? 1 : -1), k, kind, { scale: s, flip: r() < 0.5 });
    }
  }
  add("hill", { position: at(SPOTS.hill[0], SPOTS.hill[1]), pop: 0.15, thickness: 0.5 });
  add("chimney", { position: at(SPOTS.chimney[0], SPOTS.chimney[1], 8.6), pop: 0.3, thickness: 0.3 });
  add("house", { position: at(SPOTS.house[0], SPOTS.house[1]), scale: HOUSE_SCALE, pop: 0.35, thickness: 0.3 });
  add("hedge0", { position: at(-27, -60), yaw: 0.55, pop: 0.3, thickness: 0.15 });
  add("hedge1", { position: at(29, -50), yaw: -0.6, pop: 0.3, thickness: 0.15 });
  add("tree", { position: at(SPOTS.tree[0], SPOTS.tree[1]), yaw: towardCentre(SPOTS.tree[0], SPOTS.tree[1], 0.4), pop: 0.4, sway: 0.012, thickness: 0.2 });
  // the Party Tree on the west field, and a smaller one by it
  add("roundTree1", { position: at(SPOTS.party[0], SPOTS.party[1]), yaw: towardCentre(SPOTS.party[0], SPOTS.party[1], 0.5), scale: 1.45, sway: 0.008, pop: 0.38, thickness: 0.2 });
  add("roundTree2", { position: at(SPOTS.party[0] - 7, SPOTS.party[1] + 5), yaw: towardCentre(SPOTS.party[0] - 7, SPOTS.party[1] + 5, 0.5), scale: 0.8, flip: true, sway: 0.01, pop: 0.42, thickness: 0.15 });
  avoid.push({ p: SPOTS.party, r: 8 }, { p: [SPOTS.party[0] - 7, SPOTS.party[1] + 5], r: 4 });
  // a neighbour's hole in the east meadow, a tree over it
  add("house", { position: at(SPOTS.neighbour[0], SPOTS.neighbour[1]), yaw: towardCentre(SPOTS.neighbour[0], SPOTS.neighbour[1], 0.6), scale: 0.5, flip: true, pop: 0.36, thickness: 0.2 });
  add("roundTree0", { position: at(SPOTS.neighbour[0] + 6, SPOTS.neighbour[1] - 3), yaw: towardCentre(SPOTS.neighbour[0], SPOTS.neighbour[1], 0.5), scale: 0.85, sway: 0.01, pop: 0.4, thickness: 0.15 });
  avoid.push({ p: SPOTS.neighbour, r: 7 });
  // beehives along the west garden, a bench by the door
  for (const [x, z] of [[-24, -51], [-21.5, -50.5], [-26.5, -52]] as XZ[]) {
    add("skep", { position: at(x, z), yaw: towardCentre(x, z, 0.6) + (r() - 0.5) * 0.3, scale: 0.95, pop: popAt(x, z), thickness: 0.1 });
    avoid.push({ p: [x, z], r: 1.6 });
  }
  add("bench", { position: at(SPOTS.bench[0], SPOTS.bench[1]), yaw: towardCentre(SPOTS.bench[0], SPOTS.bench[1], 0.7), pop: 0.4, thickness: 0.12 });
  avoid.push({ p: SPOTS.bench, r: 2.6 });
  // haystacks in the side meadows
  for (const [x, z, k, sc] of [[-36, -55, 0, 1], [-41, -59.5, 1, 0.9], [-32.5, -50, 1, 0.8], [31.5, -51, 0, 1], [37.5, -55, 1, 0.85]] as [number, number, number, number][]) {
    add(`hay${k}`, { position: at(x, z), yaw: towardCentre(x, z, 0.6) + (r() - 0.5) * 0.4, scale: sc, flip: r() < 0.5, pop: popAt(x, z), thickness: 0.2 });
    avoid.push({ p: [x, z], r: 3 });
  }

  // the garden: fence either side of the gate, mailbox, lamp, cart, washing line
  for (const [x0, x1, z] of FENCE) {
    const n = Math.max(1, Math.round((x1 - x0) / 7.2));
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.5) / n) * (x1 - x0);
      add("fence", { position: at(x, z), yaw: (r() - 0.5) * 0.08, scale: (x1 - x0) / n / 7.2, pop: popAt(x, z), thickness: 0.12 });
    }
  }
  const put = (id: string, [x, z]: XZ, o: Partial<CardPlacement> = {}) =>
    add(id, { position: at(x, z), yaw: towardCentre(x, z, 0.6), pop: popAt(x, z), thickness: 0.12, ...o });
  put("mail", SPOTS.mail);
  put("lamp", SPOTS.lamp, { flip: true });
  put("cart", SPOTS.cart, { yaw: -0.35 });
  put("clothes", SPOTS.clothes, { yaw: 0.45, sway: 0.03 });

  // stepping stones up the path
  // (spaced wider than a stone, so no two overlap; and each a hair higher than the last, so two that touch never
  // fight over which is on top)
  let d = 0, last: XZ = PATH[0], n = 0;
  for (const p of PATH) {
    d += Math.hypot(p[0] - last[0], p[1] - last[1]);
    last = p;
    if (d < 3.1) continue;
    d = 0;
    const [x, z] = p, side = r() < 0.5 ? -1 : 1;
    add("stone", { position: at(x + side * 0.25, z, 0.04 + (n++ % 3) * 0.02), flat: true, yaw: r() * 6.28, scale: 0.78 + r() * 0.12, thickness: 0.1 });
  }

  // shrubs and flowers round the garden and the meadow, mushrooms under the tree and the hedges
  delay = 0.1;
  scatter(13, 2.6, 3, (x, z) => add(r() < 0.5 ? "shrubL" : "shrubXL", { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.5, scale: 0.75 + r() * 0.35, pop: popAt(x, z), thickness: 0.1 }), 26);
  // flower beds along the fence (inside) and drifts in the meadow
  for (const [x0, x1, z] of FENCE) {
    for (let x = x0 + 0.8; x < x1; x += 1.3 + r() * 1.2) {
      if (Math.abs(x - SPOTS.mail[0]) < 1.6 || Math.abs(x - SPOTS.lamp[0]) < 1.6) continue;
      const id = ["flowerR", "flowerW", "flowerY"][Math.floor(r() * 3)];
      add(id, { position: at(x, z - 1.4 - r() * 0.8), yaw: (r() - 0.5) * 0.6, scale: 0.75 + r() * 0.4, sway: 0.06, pop: popAt(x, z), thickness: 0.03 });
    }
  }
  scatter(60, 0.9, 1.6, (x, z) => {
    const id = ["flowerR", "flowerW", "flowerY", "flowerW"][Math.floor(r() * 4)];
    add(id, { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.8, scale: 0.7 + r() * 0.5, sway: 0.06, pop: popAt(x, z), thickness: 0.03 });
  });
  scatter(18, 0.9, 1.6, (x, z) => add(r() < 0.6 ? "mushR" : "mushY", { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.6, scale: 0.7 + r() * 0.5, pop: popAt(x, z), thickness: 0.04 }), 18);
  scatter(85, 0.7, 1.2, (x, z) => add("grass", { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 1.2, scale: 0.7 + r() * 0.6, sway: 0.05, pop: popAt(x, z), thickness: 0.02 }));
}

function buildDiorama(a: BakedAssets) {
  const { manifest } = a;
  const { mats, depth } = cardMaterials(a, LIGHTS, ANIM, 1.2);
  const root = new THREE.Group();
  root.name = "shire-diorama";

  a.paperN.wrapS = a.paperN.wrapT = THREE.RepeatWrapping;
  a.paperN.repeat.set(14, 14);
  const ground = new THREE.Mesh(
    quadrantGround(R_WALL, []),
    paperMaterial({ map: a.ground, normalMap: a.paperN, normalScale: 0.5, lights: LIGHTS, anim: ANIM }),
  );
  ground.receiveShadow = true;
  root.add(ground);

  root.add(backdrop(a.paperN, SKY, LIGHTS), ceiling(a.paperN, SKY, LIGHTS));

  const batch = new CardBatch(manifest);
  layoutCards(batch);
  batch.build().forEach((geo, k) => {
    const m = new THREE.Mesh(geo, mats[k]);
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = depth[k];
    m.frustumCulled = false; // the hinges move vertices past the bounds while the cards rise
    root.add(m);
  });
  const part = (id: string, o: Partial<CardPlacement> = {}) => partMesh(manifest, mats, depth, [[id, { position: v3(0, 0, 0), thickness: 0.06, ...o }]]);

  // Frodo on the path, turned a little toward the signpost
  const frodo = part("frodo", { thickness: 0.08 });
  frodo.position.set(SPOTS.frodo[0], 0, SPOTS.frodo[1]);
  frodo.rotation.y = towardCentre(SPOTS.frodo[0], SPOTS.frodo[1], 0.5) + 0.2;
  frodo.scale.setScalar(FRODO_SCALE);
  root.add(frodo);

  // the signpost by the gate: About on its left arm, Projects on its right; each board its own clickable group
  const sign = new THREE.Group();
  sign.position.set(SPOTS.sign[0], 0, SPOTS.sign[1]);
  sign.rotation.y = towardCentre(SPOTS.sign[0], SPOTS.sign[1], 0.85);
  sign.scale.setScalar(SIGN_SCALE);
  sign.add(part("signpost", { thickness: 0.3 }));
  const glows: ReturnType<typeof signGlow>[] = [];
  const boards = (["about", "projects"] as const).map((id, i) => {
    const arm = new THREE.Group();
    arm.position.set(i ? 3.7 : -3.7, 11.6, i ? 0.15 : -0.15);
    const board = part(id, { position: v3(0, -7.2, 0) });
    arm.add(board);
    glows.push(signGlow(board, { color: "#fff0b8", strength: 0.42 }));
    const click = new THREE.Group();
    click.name = i ? "CLICK_Projects" : "CLICK_About";
    click.add(arm);
    sign.add(click);
    return arm;
  });
  root.add(sign);

  // chimney smoke: puffs rising, swelling and thinning away
  const smoke = [0, 1, 2, 3].map((i) => {
    const g = part("smoke", { thickness: 0.05 });
    g.traverse((o) => (o.castShadow = false));
    root.add(g);
    return { g, ph: i / 4 };
  });
  const top = new THREE.Vector3(SPOTS.chimney[0], 14.4, SPOTS.chimney[1]);

  // clouds over the downs
  const clouds: THREE.Object3D[] = [];
  for (const [x, y, z, sc] of [[-30, 30, -78, 0.9], [4, 36, -84, 1.2], [32, 28, -74, 0.8], [-12, 43, -82, 0.65], [21, 41, -80, 0.7], [-44, 37, -66, 0.6]]) {
    const c = part("cloud", { thickness: 0.3 });
    c.position.set(x, y, z);
    c.scale.setScalar(sc);
    c.rotation.y = towardCentre(x, z, 0.3);
    c.traverse((o) => (o.castShadow = false));
    c.userData.x = x;
    clouds.push(c);
    root.add(c);
  }

  // birds hopping along the fence, butterflies over the garden
  const birds = [
    [-17, 3.25, -47.1],
    [-12.5, 3.25, -47.1],
    [12, 3.25, -47.6],
  ].map(([x, y, z], i) => {
    const g = part("bird", { thickness: 0.05, flip: i === 1 });
    g.position.set(x, y, z);
    g.rotation.y = towardCentre(x, z, 0.5);
    root.add(g);
    return { g, x, y, ph: i * 2.1 };
  });
  const br = rng(3);
  const flies = Array.from({ length: 6 }, (_, i) => {
    const wing = part(`butterfly${i % 2}`, { thickness: 0.02 });
    wing.traverse((o) => (o.castShadow = false));
    const g = new THREE.Group();
    g.add(wing);
    g.scale.setScalar(0.9);
    root.add(g);
    const [cx, cz] = [[-14, -40], [10, -38], [-6, -55], [16, -60], [-20, -30], [4, -24]][i];
    return { g, wing, cx, cz, r: 2 + br() * 3, w: (0.4 + br() * 0.3) * (br() < 0.5 ? -1 : 1), ph: br() * 6.28 };
  });

  return {
    root,
    /** the cut at the quadrant's edges, on while the camera is between scenes */
    clip: seamClip(root, LIGHTS),
    putAway: makePutAway(),
    /** life: the smoke rises, the boards swing, Frodo shifts his weight, birds hop, butterflies flutter */
    animate(t: number) {
      for (const s of smoke) {
        const k = (t * 0.12 + s.ph) % 1;
        s.g.position.set(top.x + Math.sin(k * 3 + s.ph * 6) * 0.6 + k * 2.5, top.y + k * 9, top.z);
        s.g.scale.setScalar(0.35 + k * 1.1 * (1 - Math.pow(k, 6)));
        s.g.rotation.y = towardCentre(top.x, top.z, 0.5);
      }
      boards.forEach((b, i) => (b.rotation.z = Math.sin(t * 1.3 + i * 1.7) * 0.035));
      for (const g of glows) g.update(t);
      frodo.rotation.z = Math.sin(t * 0.9) * 0.015;
      frodo.position.y = Math.abs(Math.sin(t * 0.9)) * 0.04;
      for (const c of clouds) c.position.x = c.userData.x + Math.sin(t * 0.05 + c.userData.x) * 3;
      for (const b of birds) {
        const hop = Math.max(0, Math.sin(t * 2.2 + b.ph)) ** 8;
        b.g.position.y = b.y + hop * 0.5;
        b.g.position.x = b.x + Math.sin(t * 0.3 + b.ph) * 1.2;
      }
      for (const f of flies) {
        const a = f.ph + t * f.w;
        f.g.position.set(f.cx + Math.cos(a) * f.r, 2.2 + Math.sin(t * 1.7 + f.ph) * 0.8, f.cz + Math.sin(a) * f.r * 0.6);
        f.g.rotation.y = towardCentre(f.g.position.x, f.g.position.z, 0.5) + Math.sin(a) * 0.4;
        f.wing.scale.x = 0.25 + 0.75 * Math.abs(Math.sin(t * 9 + f.ph * 3));
      }
    },
  };
}

// ---- lights: the morning sun from the front left, the sky from the front -----------------------------------------
const KEY = { pos: new THREE.Vector3(-52, 56, 26), target: new THREE.Vector3(0, 0, -46), color: new THREE.Color("#fff0d0"), intensity: 2.6 };
const FILL = { dir: new THREE.Vector3(0.15, 0.5, 1), color: new THREE.Color("#b8d0ff"), intensity: 0.75 };

function makeShireLights() {
  const key = new THREE.DirectionalLight("#ffffff", 0);
  key.position.copy(KEY.pos);
  key.target.position.copy(KEY.target);
  key.castShadow = false; // the one shadow-casting light in the room belongs to the scene the journey is in
  key.shadow.mapSize.set(2048, 2048);
  const cam = key.shadow.camera;
  cam.left = cam.bottom = -10.5;
  cam.right = cam.top = 10.5;
  cam.near = 0.5;
  cam.far = 40.5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.01;
  const group = new THREE.Group();
  group.add(key, key.target);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const L = LIGHTS;
  L.leak.value.set("#5a7aa8");
  return {
    group,
    update() {
      placeInRoom(group, SHIRE_FRAME);
      group.updateMatrixWorld(true);
      key.castShadow = sceneState.shadowScene === "shire";
      LIGHTS.shadowK.value = key.castShadow ? sceneState.shadowK : 0;
      key.getWorldPosition(a);
      key.target.getWorldPosition(b);
      L.keyDir.value.subVectors(a, b).normalize();
      L.keyColor.value.copy(KEY.color).multiplyScalar(KEY.intensity);
      L.fillDir.value.copy(FILL.dir).applyQuaternion(group.quaternion).normalize();
      L.fillColor.value.copy(FILL.color).multiplyScalar(FILL.intensity);
      L.sky.value.set("#c8e0ff").multiplyScalar(0.85);
      L.ground.value.set("#a8b860").multiplyScalar(0.5);
    },
  };
}

export function ShireLights() {
  const lights = useMemo(() => makeShireLights(), []);
  useFrame(() => lights.update());
  return <primitive object={lights.group} />;
}

export default function ShireDiorama() {
  const assets = useBakedAssets(BASE);
  const built = useMemo(() => (assets ? buildDiorama(assets) : null), [assets]);
  const group = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!built) return;
    // the room's own Shire makes way for the paper one (moved off the camera's and the click ray's layer)
    for (const o of sceneState.shireRoom) o.traverse((c) => c.layers.set(31));
    sceneState.shireReady = true;
    sceneState.prewarm = true;
    if (reducedMotion()) ANIM.popAll.value = 1;
    return () => {
      for (const o of sceneState.shireRoom) o.traverse((c) => c.layers.set(0));
      built.putAway(false);
      sceneState.shireReady = false;
    };
  }, [built]);

  useFrame((state) => {
    const g = group.current;
    if (!g || !built) return;
    built.putAway(sceneState.shire > 0.985);
    const t = state.clock.elapsedTime;
    ANIM.time.value = t;
    placeInRoom(g, SHIRE_FRAME);
    built.clip(true);
    const p = sceneState.shireP;
    if (ANIM.popStart.value < 0 && p > -0.3 && p < 1.3) ANIM.popStart.value = t + 0.1;
    if (ANIM.popStart.value > 0 && t - ANIM.popStart.value > 6) ANIM.popAll.value = 1;
    const visible = p > -1.2 && p < 2.2; // its own section and the ones either side
    g.visible = visible || sceneState.prewarm;
    if (visible && sceneState.shire > 0.001) state.gl.shadowMap.needsUpdate = true;
    built.animate(t);
  });

  if (!built) return null;
  return (
    <group ref={group}>
      <primitive object={built.root} />
    </group>
  );
}
