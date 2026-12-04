"use client";
// The river (the Argonath) as a pop-up paper diorama: the Anduin out of its gorge between the two stone kings, Frodo
// drifting toward you, a beach with a moored boat where you arrive from Moria. Built from the baked atlases
// (public/paper/river, see components/river/art.js) into a few merged meshes; lit by the sun.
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
  edgeSkirt,
  facing,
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
import { RIVER_FRAME, sceneState } from "@/components/sceneState";
import { BANK_WEST, RIVER_OUTLINE, RIVER_PTS, R_WALL, SPOTS, WATER_Y, distToLine, riverAt, riverHalf, type XZ } from "./layout";

const BASE = "/paper/river/";
/** the water sheet under the banks: the river's extent and a margin */
const WATER_W = 52, WATER_D = 96;
/** the falls: the great one out of the gorge's head, two threads off the side cliffs (x, top y, z, width, height, yaw) */
const FALLS: [number, number, number, number, number, number][] = [
  [-0.5, 23, -84.6, 5.5, 24, 0],
  [-7.4, 15, -76.2, 1.8, 15.5, 0.3],
  [8.2, 17, -77.8, 2, 17.5, -0.3],
];
const LIGHTS = makePaperLights();
const ANIM = makePaperAnim();
const SKY: Backdrop = { radius: R_WALL, lo: "#f6e2c2", hi: "#6ea6da", span: 50 };

/** A point on the river's centre line, t 0 = far .. 1 = near, and the direction it flows there. */
function onRiver(t: number): { x: number; z: number; dir: number } {
  const i = Math.min(RIVER_PTS.length - 2, Math.max(0, Math.round(t * (RIVER_PTS.length - 1))));
  const [x, z] = RIVER_PTS[i], [x2, z2] = RIVER_PTS[i + 1];
  return { x, z, dir: facing(x2 - x, z2 - z) };
}

// ---- where everything stands -------------------------------------------------------------------------------------
function layoutCards(batch: CardBatch) {
  const r = rng(23);
  const add = (id: string, o: CardPlacement) => {
    if (!batch.has(id)) return;
    // rounded things are bedded into the ground
    if (/^(pebble|bush|riverRock)/.test(id)) {
      const b = batch.manifest.cards[id].box;
      o = { ...o, position: { ...o.position, y: o.position.y - (b[3] - b[1]) * (o.scale ?? 1) * 0.14 } };
    }
    batch.add(id, o);
  };
  const pick = (prefix: string, n: number) => `${prefix}${Math.floor(r() * n)}`;
  const avoid: { p: XZ; r: number }[] = [
    { p: SPOTS.elder, r: 7 },
    { p: SPOTS.younger, r: 7 },
    { p: SPOTS.boat, r: 7 },
    { p: SPOTS.rope, r: 3 },
    { p: SPOTS.oars, r: 3.5 },
    { p: SPOTS.contact, r: 7 },
    { p: [-31, -27], r: 4 }, // the path down to the beach
  ];
  const nearRiver = (x: number, z: number) => {
    let best = Infinity, t = 0;
    RIVER_PTS.forEach(([px, pz], i) => {
      const d = Math.hypot(x - px, z - pz);
      if (d < best) { best = d; t = i / (RIVER_PTS.length - 1); }
    });
    return { d: distToLine(x, z, RIVER_PTS), half: riverHalf(t) };
  };
  const free = (x: number, z: number, m: number, fromWater = 3) => {
    if (Math.abs(x) > -z - m * 1.2 - 1 || Math.hypot(x, z) > R_WALL - 6 - m || Math.hypot(x, z) < 12) return false;
    const w = nearRiver(x, z);
    if (w.d < w.half + fromWater + m) return false;
    return avoid.every((a) => Math.hypot(x - a.p[0], z - a.p[1]) > a.r + m);
  };
  const scatter = (n: number, m: number, fromWater: number, rad0: number, fn: (x: number, z: number, i: number) => void) => {
    let placed = 0;
    for (let tries = 0; placed < n && tries < n * 80; tries++) {
      const phi = (r() - 0.5) * (Math.PI / 2), rad = rad0 + Math.sqrt(r()) * (R_WALL - 8 - rad0);
      const x = Math.sin(phi) * rad, z = -Math.cos(phi) * rad;
      if (!free(x, z, m, fromWater)) continue;
      avoid.push({ p: [x, z], r: m });
      fn(x, z, placed++);
    }
  };
  let delay = 0;
  const popAt = (x: number, z: number) => 0.05 + (Math.hypot(x, z + 50) / 60) * 0.9 + r() * 0.12 + delay;

  // the Argonath: two stone kings on their plinths at the gorge's mouth, facing down the river toward you
  for (const [spot, id, flip] of [[SPOTS.elder, "elder", false], [SPOTS.younger, "younger", true]] as const) {
    const [x, z] = spot;
    const yaw = towardCentre(x, z, 0.35) + (x < 0 ? 0.12 : -0.12);
    add("plinth", { position: at(x, z), yaw, scale: 1, pop: 0.3, thickness: 0.6 });
    add(id, { position: at(x, z - 0.2, 4.35 * 1.0), yaw, flip, pop: 0.45, thickness: 0.3 });
  }
  // the gorge: cliffs layered back on both sides, the far mountain closing it
  const cliffs: [string, number, number, number, number][] = [
    ["cliffBack", 1, -86, 1.25, 0],
    ["cliffW3", -10, -77, 1, 0.25],
    ["cliffW1", -23, -69, 1.05, 0.35],
    ["cliffW2", -33, -55, 1, 0.45],
    ["cliffE3", 11, -79, 1, -0.25],
    ["cliffE1", 24, -71, 1.05, -0.35],
    ["cliffE2", 34, -57, 1, -0.45],
  ];
  for (const [id, x, z, sc, turn] of cliffs) {
    add(id, { position: at(x, z), yaw: turn, scale: sc, pop: popAt(x, z), thickness: 0.4 });
    avoid.push({ p: [x, z], r: 9 });
  }

  // the beach: the moored boat (half on the sand), its rope and oars
  {
    const [bx, bz] = SPOTS.boat;
    add("boat", { position: at(bx, bz, -0.35), yaw: 0.55, roll: 0.05, pop: popAt(bx, bz), thickness: 0.12 });
    add("rope", { position: at(SPOTS.rope[0], SPOTS.rope[1], 0.03), flat: true, yaw: 0.3, scale: 1, thickness: 0.1 });
    add("oars", { position: at(SPOTS.oars[0], SPOTS.oars[1], 0.05), flat: true, yaw: -0.6, scale: 0.8, thickness: 0.08 });
  }

  // reeds along both banks, some standing in the shallows
  for (let i = 0; i < 34; i++) {
    const k = 4 + Math.floor(r() * (RIVER_PTS.length - 8));
    const [x0, z0] = RIVER_PTS[k], t = k / (RIVER_PTS.length - 1), side = r() < 0.5 ? -1 : 1;
    const [ax, az] = RIVER_PTS[k - 1], [bx, bz] = RIVER_PTS[k + 1];
    const n = Math.hypot(bx - ax, bz - az) || 1, ox = -(bz - az) / n, oz = (bx - ax) / n;
    const off = riverHalf(t) + (r() - 0.65) * 2.4;
    const x = x0 + ox * off * side, z = z0 + oz * off * side;
    if (avoid.slice(0, 2).some((a) => Math.hypot(x - a.p[0], z - a.p[1]) < a.r)) continue;
    const wet = off < riverHalf(t);
    add("reeds", { position: at(x, z, wet ? WATER_Y - 0.1 : 0), yaw: towardCentre(x, z) + (r() - 0.5) * 0.8, scale: 0.65 + r() * 0.5, sway: 0.05, pop: popAt(x, z), thickness: 0.04 });
  }
  // rocks in the river and on its banks
  const boatAt = onRiver(SPOTS.frodo);
  const rocks: XZ[] = [];
  for (let i = 0; i < 9; i++) {
    const k = 3 + Math.floor(r() * (RIVER_PTS.length - 6));
    const [x0, z0] = RIVER_PTS[k], t = k / (RIVER_PTS.length - 1);
    const x = x0 + (r() - 0.5) * riverHalf(t) * 1.7, z = z0 + (r() - 0.5) * 3;
    const wet = distToLine(x, z, RIVER_PTS) < riverHalf(t);
    if (Math.hypot(x - boatAt.x, z - boatAt.z) < 7) continue; // clear of Frodo's boat
    const sc = 0.6 + r() * 0.8;
    // clear of each other: two rocks (or their foam) overlapping cut through each other
    if (rocks.some(([px, pz]) => Math.hypot(x - px, z - pz) < 4.2)) continue;
    rocks.push([x, z]);
    add("riverRock", { position: at(x, z, wet ? WATER_Y + 0.2 : 0), yaw: towardCentre(x, z) + (r() - 0.5), scale: sc, pop: popAt(x, z), thickness: 0.15 });
    if (wet) add("foam", { position: at(x, z + 0.9 * sc, WATER_Y + 0.04 + rocks.length * 0.008), flat: true, yaw: (r() - 0.5) * 0.4, scale: sc * 1.1, thickness: 0.02 });
  }

  // white water at the falls' feet
  for (const [x, , z, w] of FALLS) add("splash", { position: at(x, z + 0.8, -0.6), yaw: towardCentre(x, z, 0.3), scale: Math.max(0.4, w / 6), pop: popAt(x, z), thickness: 0.06 });
  // a heron fishing in the west shallows
  {
    const i = Math.round(BANK_WEST.length * 0.74), [x, z] = BANK_WEST[i];
    add("heron", { position: at(x + 1.6, z, WATER_Y - 0.15), yaw: towardCentre(x, z, 0.5) + 0.3, scale: 0.95, pop: popAt(x, z), thickness: 0.05 });
  }
  // autumn trees and birches among the pines, foxgloves in the grass
  delay = 0.08;
  scatter(7, 2.6, 5, 24, (x, z, i) => add(`autumn${i % 2}`, { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.5, scale: 0.6 + r() * 0.3, sway: 0.015, pop: popAt(x, z), thickness: 0.08 }));
  scatter(8, 1.6, 4, 20, (x, z, i) => add(`birch${i % 2}`, { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.5, scale: 0.7 + r() * 0.35, sway: 0.02, pop: popAt(x, z), thickness: 0.06 }));
  scatter(20, 0.8, 1.8, 14, (x, z, i) => add(`foxglove${i % 2}`, { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.8, scale: 0.8 + r() * 0.5, sway: 0.05, pop: popAt(x, z), thickness: 0.03 }));

  // pines up the slopes (taller toward the back), bushes, tufts, pebbles
  delay = 0.1;
  scatter(30, 2.2, 5, 22, (x, z) => {
    const back = Math.min(1, Math.hypot(x, z) / 80);
    // near the lens a pine is a wall: few there, none in the near corners
    if (Math.hypot(x, z) < 40 && (r() < 0.6 || Math.abs(x) > -z * 0.55)) return;
    add(pick("pine", 4), { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.6, scale: 0.7 + back * 0.6 + r() * 0.25, sway: 0.02, pop: popAt(x, z), thickness: 0.08 });
  });
  scatter(16, 1.6, 3, 16, (x, z) => add(pick("bush", 3), { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.8, scale: 0.7 + r() * 0.5, pop: popAt(x, z), thickness: 0.1 }));
  scatter(46, 0.9, 1.5, 14, (x, z) => add(pick("tuft", 3), { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 1.2, scale: 0.8 + r() * 0.6, sway: 0.04, pop: popAt(x, z), thickness: 0.03 }));
  scatter(22, 0.8, 0.6, 14, (x, z) => add(pick("pebble", 3), { position: at(x, z), yaw: r() * 3, scale: 0.6 + r() * 0.7, pop: popAt(x, z), thickness: 0.1 }));
}

function buildDiorama(a: BakedAssets) {
  const { manifest } = a;
  const { mats, depth } = cardMaterials(a, LIGHTS, ANIM, 1);
  const root = new THREE.Group();
  root.name = "river-diorama";

  a.paperN.wrapS = a.paperN.wrapT = THREE.RepeatWrapping;
  a.paperN.repeat.set(14, 14);
  const ground = new THREE.Mesh(
    quadrantGround(R_WALL, RIVER_OUTLINE),
    paperMaterial({ map: a.ground, normalMap: a.paperN, normalScale: 0.5, lights: LIGHTS, anim: ANIM }),
  );
  // the banks are the ground's own cut edge: it stands over the water and casts its shadow onto it
  ground.receiveShadow = ground.castShadow = true;
  root.add(ground);

  // the water: a sheet of printed blue under the banks, its waves running toward you
  const water = (manifest.water as boolean | undefined) === false ? null : new THREE.TextureLoader().load(BASE + "water.webp");
  if (water) {
    water.colorSpace = THREE.SRGBColorSpace;
    water.wrapS = water.wrapT = THREE.RepeatWrapping;
    water.repeat.set(WATER_W / 22, WATER_D / 22);
    water.anisotropy = 4;
  }
  // only as big as the river: a wider sheet would show through the next scene's lake. Deep blue mid-stream, the
  // shallows turquoise along the banks (vertex colours over the print)
  const waterGeo = new THREE.PlaneGeometry(WATER_W, WATER_D, 26, 48).rotateX(-Math.PI / 2).translate(-3, WATER_Y, -48);
  {
    const p = waterGeo.attributes.position, col = new Float32Array(p.count * 3);
    const deep = new THREE.Color(0.62, 0.74, 0.95), shallow = new THREE.Color(1.0, 1.28, 1.12), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const w = riverAt(p.getX(i), p.getZ(i));
      c.copy(deep).lerp(shallow, THREE.MathUtils.smoothstep(w.d / Math.max(1, w.half), 0.35, 1.0)).toArray(col, i * 3);
    }
    waterGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
  const waterMesh = new THREE.Mesh(
    waterGeo,
    paperMaterial({ map: water, color: water ? "#ffffff" : "#3f8cc4", vertexColors: true, lights: LIGHTS, anim: ANIM }),
  );
  waterMesh.receiveShadow = true;
  waterMesh.raycast = () => {};
  root.add(waterMesh);

  // the sky round the back with the far mountains on it, and the ground going on past the edges
  root.add(backdrop(a.paperN, SKY, LIGHTS), ceiling(a.paperN, SKY, LIGHTS));
  // the river where it runs into the quadrant's edge: closed with a wall of card
  root.add(edgeSkirt(R_WALL, "#2a5a7e", LIGHTS));
  const range = (manifest.range as boolean | undefined) === false ? null : new THREE.TextureLoader().load(BASE + "range.webp");
  if (range) {
    range.colorSpace = THREE.SRGBColorSpace;
    range.anisotropy = 4;
    const start = (3 * Math.PI) / 4 - 0.06, length = Math.PI / 2 + 0.12, R = R_WALL + 0.2 /* in front of the sky sheet (R_WALL + 0.5) */, h = (R * length * 320) / 2048;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(R, R, h, 64, 1, true, start, length).translate(0, 17 + h / 2, 0),
      paperMaterial({ map: range, alphaTest: 0.5, lights: LIGHTS, anim: ANIM }),
    );
    (band.material as THREE.Material).side = THREE.BackSide;
    band.raycast = () => {};
    root.add(band);
  }

  const batch = new CardBatch(manifest);
  layoutCards(batch);
  batch.build().forEach((geo, k) => {
    const m = new THREE.Mesh(geo, mats[k]);
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = depth[k];
    m.frustumCulled = false; // the hinges move vertices past the bounds while the cards rise
    root.add(m);
  });

  // Frodo in his boat, mid-river, drifting toward you
  const fr = onRiver(SPOTS.frodo);
  const frodo = new THREE.Group();
  frodo.add(partMesh(manifest, mats, depth, [["frodoBoat", { position: v3(0, 0, 0), thickness: 0.06 }]]));
  frodo.position.set(fr.x, WATER_Y - 0.55, fr.z);
  frodo.rotation.y = towardCentre(fr.x, fr.z, 0.4) - 0.35;
  frodo.scale.setScalar(1.25);
  root.add(frodo);

  // clouds hung over the gorge, birds wheeling over the river
  const clouds: THREE.Object3D[] = [];
  for (const [x, y, z, sc] of [[-26, 31, -76, 1], [6, 37, -82, 1.3], [30, 29, -70, 0.9], [-6, 26, -66, 0.7]]) {
    const c = partMesh(manifest, mats, depth, [["cloud", { position: v3(0, 0, 0), thickness: 0.3 }]]);
    c.position.set(x, y, z);
    c.scale.setScalar(sc);
    c.rotation.y = towardCentre(x, z, 0.3);
    c.traverse((o) => (o.castShadow = false));
    c.userData.x = x;
    clouds.push(c);
    root.add(c);
  }
  const birds: { g: THREE.Group; wing: THREE.Object3D; r: number; y: number; w: number; ph: number }[] = [];
  const br = rng(5);
  for (let i = 0; i < 7; i++) {
    const wing = partMesh(manifest, mats, depth, [[i % 2 ? "bird2" : "bird1", { position: v3(0, 0, 0), thickness: 0.02 }]]);
    wing.traverse((o) => (o.castShadow = false));
    const g = new THREE.Group();
    g.add(wing);
    g.scale.setScalar(1.4 + br() * 0.8);
    root.add(g);
    birds.push({ g, wing, r: 7 + br() * 9, y: 21 + br() * 10, w: (0.12 + br() * 0.1) * (br() < 0.3 ? -1 : 1), ph: br() * 6.28 });
  }

  // the falls: streaks of white running down, mist at their feet
  const fallsTex = new THREE.TextureLoader().load(BASE + "falls.webp");
  fallsTex.colorSpace = THREE.SRGBColorSpace;
  fallsTex.wrapS = fallsTex.wrapT = THREE.RepeatWrapping;
  const fallMat = new THREE.MeshBasicMaterial({ map: fallsTex, alphaMap: feather(), transparent: true, depthWrite: false, color: "#eef6ff" });
  for (const [x, top, z, w, h, yaw] of FALLS) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h).translate(0, -h / 2, 0), fallMat);
    m.position.set(x, top, z);
    m.rotation.y = yaw;
    m.raycast = () => {};
    root.add(m);
  }
  fallsTex.repeat.set(1, 1.6);
  const mist = makeMist(FALLS.map(([x, , z, w]) => [x, z + 1, w] as [number, number, number]));
  root.add(mist);
  // shafts of the low sun through the gorge
  const rays = makeRays();
  root.add(rays.group);

  // a fish leaping now and then, ducks paddling the east shallows, the wake behind Frodo's boat
  const fishes = [0.42, 0.7].map((t, i) => {
    const g = partMesh(manifest, mats, depth, [["fish", { position: v3(0, 0, 0), thickness: 0.03 }]]);
    g.traverse((o) => (o.castShadow = false));
    const p = onRiver(t);
    g.userData = { x: p.x + (i ? 2.5 : -2), z: p.z, ph: i * 3.3 };
    root.add(g);
    return g;
  });
  const ducks = [0, 1, 2].map((i) => {
    const g = partMesh(manifest, mats, depth, [["duck", { position: v3(0, 0, 0), thickness: 0.04, flip: false }]]);
    g.traverse((o) => (o.castShadow = false));
    g.scale.setScalar(i ? 1.15 : 1.4);
    root.add(g);
    return { g, lead: i * 1.5 };
  });
  // the Contact sign: on a post on the east bank, swinging on its rope (named for the click handler, as the room's)
  const sign = new THREE.Group();
  sign.position.set(SPOTS.contact[0], 0, SPOTS.contact[1]);
  sign.rotation.y = towardCentre(SPOTS.contact[0], SPOTS.contact[1], 0.7) + 0.35;
  sign.scale.setScalar(1.35);
  sign.add(partMesh(manifest, mats, depth, [["signpost", { position: v3(0, 0, 0), thickness: 0.3 }]]));
  const board = new THREE.Group();
  board.position.set(3.75, 10.6, 0.2);
  board.add(partMesh(manifest, mats, depth, [["contactBoard", { position: v3(0, -7.2, 0), thickness: 0.06 }]]));
  board.scale.setScalar(1.25);
  sign.add(board);
  const glow = signGlow(board.children[0], { color: "#ffe2a8", strength: 0.45 });
  const click = new THREE.Group();
  click.name = "CLICK_Contact";
  click.add(sign);
  root.add(click);

  const wake = partMesh(manifest, mats, depth, [["wake", { position: v3(0, 0, 0), flat: true, thickness: 0.02 }]]);
  wake.traverse((o) => (o.castShadow = false));
  root.add(wake);

  return {
    root,
    /** the cut at the quadrant's edges, on while the camera is between scenes */
    clip: seamClip(root, LIGHTS),
    putAway: makePutAway(),
    setMist: (px: number, fade: number) => {
      const m = mist.material as THREE.ShaderMaterial;
      m.uniforms.uPx.value = px;
      m.uniforms.uFade.value = fade;
    },
    /** life: the water runs, Frodo's boat bobs, clouds drift, birds wheel and beat their wings */
    animate(t: number, fade: number) {
      if (water) water.offset.set(0, t * 0.05);
      frodo.position.y = WATER_Y - 0.55 + Math.sin(t * 1.3) * 0.08;
      fallsTex.offset.y = t * 0.9;
      board.rotation.z = Math.sin(t * 1.4) * 0.05;
      glow.update(t);
      board.rotation.x = Math.sin(t * 0.9 + 1) * 0.04;
      rays.update(t, fade);
      // the wake trails the boat upstream, swelling with the bob
      wake.position.set(fr.x - 0.6, WATER_Y + 0.05, fr.z - 2.6);
      wake.rotation.y = Math.PI + 0.25;
      wake.scale.set(1.2 + Math.sin(t * 1.3) * 0.08, 1, 1.3);
      for (const f of fishes) {
        const { x, z, ph } = f.userData as { x: number; z: number; ph: number };
        const k = ((t + ph) % 7) / 1.1; // a leap takes 1.1 s of every 7
        if (k > 1) { f.visible = false; continue; }
        f.visible = true;
        f.position.set(x + (k - 0.5) * 2.6, WATER_Y + Math.sin(k * Math.PI) * 1.8 - 0.3, z);
        f.rotation.set(0, towardCentre(x, z, 0.5), -Math.cos(k * Math.PI) * 0.9);
      }
      for (const d of ducks) {
        // up and down the east shallows, turning at the ends
        const u = 0.5 - 0.5 * Math.cos(t * 0.045 + d.lead * 0.4);
        const p = onRiver(0.52 + u * 0.3), half = riverHalf(0.52 + u * 0.3);
        const dir = Math.sin(t * 0.045 + d.lead * 0.4) >= 0 ? 1 : -1;
        d.g.position.set(p.x + half - 1.6 - d.lead * 0.4, WATER_Y + 0.02 + Math.sin(t * 2 + d.lead) * 0.03, p.z + d.lead * 1.2);
        d.g.rotation.y = towardCentre(p.x, p.z, 0.5);
        d.g.scale.x = Math.abs(d.g.scale.y) * dir;
      }
      frodo.rotation.z = Math.sin(t * 1.1 + 0.5) * 0.03;
      for (const c of clouds) c.position.x = c.userData.x + Math.sin(t * 0.05 + c.userData.x) * 3;
      for (const b of birds) {
        const a = b.ph + t * b.w;
        b.g.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 0.7 + b.ph) * 0.8, -60 + Math.sin(a) * b.r * 0.6);
        b.g.rotation.y = towardCentre(b.g.position.x, b.g.position.z, 0.5);
        b.wing.scale.y = 0.55 + 0.45 * Math.abs(Math.sin(t * 5 + b.ph * 3));
      }
    },
  };
}

/** An alpha map for the falls: soft at the sides, fading in at the lip and out into the spray. */
function feather() {
  const W = 32, H = 64, d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1), v = y / (H - 1); // v 0 = the foot (uv runs bottom to top)
      const a = Math.min(1, Math.sin(Math.PI * u) * 1.6) * Math.min(1, v * 4) * Math.min(1, (1 - v) * 10);
      d.set([255, Math.round(255 * a), 255, 255], (y * W + x) * 4);
    }
  const t = new THREE.DataTexture(d, W, H);
  t.needsUpdate = true;
  return t;
}

/** Spray where the falls land: soft white motes rising and drifting off. */
function makeMist(spots: [number, number, number][]) {
  const r = rng(29), n = 90;
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const [x, z, w] = spots[i % spots.length];
    pos.set([x + (r() - 0.5) * w * 1.6, WATER_Y, z + (r() - 0.5) * 2], i * 3);
    seed.set([r(), 0.6 + r() * 0.8, r() * 6.28, 0.5 + r() * (i % spots.length ? 0.6 : 1.2)], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: ANIM.time, uPx: { value: 1 }, uFade: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; uniform float uPx; varying float vA;
      void main() {
        float life = fract( aSeed.x + uTime * 0.12 * aSeed.y );
        vec3 p = position + vec3( sin( uTime * 0.7 + aSeed.z ) * 1.2 * life, life * 7.0 * aSeed.w, life * 2.5 );
        vA = smoothstep( 0.0, 0.15, life ) * ( 1.0 - life );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * ( 1.6 + life * 3.0 ) * aSeed.w / max( 0.1, - mv.z );
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade; varying float vA;
      void main() {
        float r = length( gl_PointCoord - 0.5 );
        float a = smoothstep( 0.5, 0.0, r ) * vA * uFade * 0.5;
        gl_FragColor = vec4( vec3( 0.97, 0.99, 1.0 ), a );
      }`,
  });
  const pts = new THREE.Points(geo, m);
  pts.frustumCulled = false;
  pts.raycast = () => {};
  return pts;
}

/** Long soft shafts of the low sun slanting down through the gorge (additive, breathing slowly). */
function makeRays() {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 128;
  const g = c.getContext("2d")!;
  const gx = g.createLinearGradient(0, 0, 32, 0);
  gx.addColorStop(0, "rgba(255,255,255,0)");
  gx.addColorStop(0.5, "rgba(255,255,255,1)");
  gx.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gx;
  g.fillRect(0, 0, 32, 128);
  g.globalCompositeOperation = "destination-in";
  const gy = g.createLinearGradient(0, 0, 0, 128);
  gy.addColorStop(0, "rgba(0,0,0,1)");
  gy.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gy;
  g.fillRect(0, 0, 32, 128);
  const tex = new THREE.CanvasTexture(c);
  const group = new THREE.Group();
  const mats: THREE.MeshBasicMaterial[] = [];
  for (const [x, z, w, op] of [[-4, -70, 5, 0.16], [3, -74, 3.5, 0.12], [-9, -64, 4, 0.1]]) {
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: "#ffd9a0", opacity: op });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, 46).translate(0, -23, 0), m);
    mesh.position.set(x, 40, z);
    mesh.rotation.set(0, 0.1, 0.55); // slanting down from the west, as the sun
    mesh.raycast = () => {};
    mats.push(m);
    group.add(mesh);
  }
  return {
    group,
    update(t: number, fade: number) {
      mats.forEach((m, i) => (m.color.setRGB(1, 0.85, 0.63).multiplyScalar((0.75 + 0.25 * Math.sin(t * 0.4 + i * 2)) * fade)));
      group.visible = fade > 0.01;
    },
  };
}

// ---- lights: the sun from the west (the left), the sky from the front ---------------------------------------------
// the late afternoon: a low golden sun from the west, long shadows across the river
const KEY = { pos: new THREE.Vector3(-64, 38, 8), target: new THREE.Vector3(0, 0, -50), color: new THREE.Color("#ffd8a4"), intensity: 3.0 };
const FILL = { dir: new THREE.Vector3(0.15, 0.5, 1), color: new THREE.Color("#9cbcff"), intensity: 0.62 };

function makeRiverLights() {
  const key = new THREE.DirectionalLight("#ffffff", 0);
  key.position.copy(KEY.pos);
  key.target.position.copy(KEY.target);
  key.castShadow = false; // the one shadow-casting light in the room is Moria's until the journey passes it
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
  L.leak.value.set("#5b7bb6");
  return {
    group,
    update() {
      placeInRoom(group, RIVER_FRAME);
      group.updateMatrixWorld(true);
      key.castShadow = sceneState.shadowScene === "river";
      LIGHTS.shadowK.value = key.castShadow ? sceneState.shadowK : 0;
      key.getWorldPosition(a);
      key.target.getWorldPosition(b);
      L.keyDir.value.subVectors(a, b).normalize();
      L.keyColor.value.copy(KEY.color).multiplyScalar(KEY.intensity);
      L.fillDir.value.copy(FILL.dir).applyQuaternion(group.quaternion).normalize();
      L.fillColor.value.copy(FILL.color).multiplyScalar(FILL.intensity);
      L.sky.value.set("#c0d8f4").multiplyScalar(0.85);
      L.ground.value.set("#d8b88a").multiplyScalar(0.55);
    },
  };
}

export function RiverLights() {
  const lights = useMemo(() => makeRiverLights(), []);
  useFrame(() => lights.update());
  return <primitive object={lights.group} />;
}

export default function RiverDiorama() {
  const assets = useBakedAssets(BASE);
  const built = useMemo(() => (assets ? buildDiorama(assets) : null), [assets]);
  const group = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!built) return;
    // the room's own river makes way for the paper one (moved off the camera's and the click ray's layer)
    for (const o of sceneState.riverRoom) o.traverse((c) => c.layers.set(31));
    sceneState.riverReady = true;
    sceneState.prewarm = true;
    if (reducedMotion()) ANIM.popAll.value = 1;
    return () => {
      for (const o of sceneState.riverRoom) o.traverse((c) => c.layers.set(0));
      built.putAway(false);
      sceneState.riverReady = false;
    };
  }, [built]);

  useFrame((state) => {
    const g = group.current;
    if (!g || !built) return;
    built.putAway(sceneState.river > 0.985);
    const t = state.clock.elapsedTime;
    ANIM.time.value = t;
    placeInRoom(g, RIVER_FRAME);
    built.clip(true);
    const p = sceneState.riverP;
    if (ANIM.popStart.value < 0 && p > -0.3 && p < 1.3) ANIM.popStart.value = t + 0.1;
    if (ANIM.popStart.value > 0 && t - ANIM.popStart.value > 6) ANIM.popAll.value = 1;
    const visible = p > -1.2 && p < 2.2; // its own section and the ones either side
    g.visible = visible || sceneState.prewarm;
    if (visible && sceneState.river > 0.001) state.gl.shadowMap.needsUpdate = true;
    const cam = state.camera as THREE.PerspectiveCamera;
    built.setMist((state.gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)))) * RIVER_FRAME.scale, Math.min(1, sceneState.river * 1.5 + 0.3));
    // the sun shafts only once the river fills the view (in the room view they would hang in the air)
    built.animate(t, THREE.MathUtils.smoothstep(sceneState.river, 0.6, 0.95));
  });

  if (!built) return null;
  return (
    <group ref={group}>
      <primitive object={built.root} />
    </group>
  );
}
