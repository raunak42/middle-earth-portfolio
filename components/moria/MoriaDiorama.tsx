"use client";
// Moria as a pop-up paper diorama: the printed ground split by the chasm of fire, the arched bridge, Gandalf facing
// the Balrog, pillars going back into the dark, the Experience sign on its post. Built from the baked atlases
// (public/paper/moria, see components/moria/art.js) into a few merged meshes; lit by the fire.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CardBatch, type CardPlacement } from "@/lib/paper/cards";
import { PAPER_ANIM, PAPER_LIGHTS, enableSoftShadows, paperMaterial } from "@/lib/paper/look";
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
import { MORIA_FRAME, sceneState } from "@/components/sceneState";
import {
  BRIDGE, CHASM_EAST, CHASM_OUTLINE, CHASM_PTS, CHASM_WEST, PATH_EAST, PATH_WEST, R_WALL, SPOTS, bridgeAt, bridgeY,
  chasmHalf, distToLine, type XZ,
} from "./layout";

const BASE = "/paper/moria/";
const S = MORIA_FRAME.scale;
const GANDALF_SCALE = 1.5;
const BALROG_SCALE = 1.55;
/** where the Balrog's claw holds the whip, in his frame's card units (x from the frame's centre, y from its foot) */
const WHIP_HAND: [number, number] = [-1.2, 4.2];
const WALLS: Backdrop = { radius: R_WALL, lo: "#3a3046", hi: "#0c0812" };

// ---- the shadow: the fire's key, contact-hardening (PCSS on three's basic shadow path) -------------------------
// Sizes in room units (the diorama is scaled by S): the key's shadow camera covers the quadrant.
const SHADOW_HALF = 10.5;
const SHADOW_RANGE = 40;
enableSoftShadows({
  width: SHADOW_HALF * 2,
  range: SHADOW_RANGE,
  softness: 0.26,
  maxPenumbra: 1.2 * S,
  minPenumbra: 0.02 * S,
  sheet: 0.3 * S,
});

// ---- the ground ------------------------------------------------------------------------------------------------
// ---- where everything stands -------------------------------------------------------------------------------------
function layoutCards(batch: CardBatch) {
  const r = rng(91);
  const add = (id: string, o: CardPlacement) => {
    if (!batch.has(id)) return;
    // rocks are bedded into the floor (their rounded bottoms would stand on a point and float)
    if (/^(rock|rubble|boulder|stump)/.test(id)) {
      const b = batch.manifest.cards[id].box;
      o = { ...o, position: { ...o.position, y: o.position.y - (b[3] - b[1]) * (o.scale ?? 1) * 0.16 } };
    }
    batch.add(id, o);
  };
  const pick = (prefix: string, n: number) => `${prefix}${Math.floor(r() * n)}`;
  const avoid: { p: XZ; r: number }[] = [
    { p: SPOTS.balrog, r: 9 },
    { p: SPOTS.sign, r: 6 },
    { p: SPOTS.gate, r: 9 },
    { p: [BRIDGE.x - BRIDGE.span / 2, BRIDGE.z], r: 5 },
    { p: [BRIDGE.x + BRIDGE.span / 2, BRIDGE.z], r: 5 },
  ];
  const free = (x: number, z: number, m: number) => {
    if (Math.abs(x) > -z - m * 1.2 - 1 || Math.hypot(x, z) > R_WALL - 6 - m || Math.hypot(x, z) < 12) return false;
    if (distToLine(x, z, CHASM_PTS) < 6.5 + m) return false;
    if (distToLine(x, z, PATH_WEST) < 3.2 + m || distToLine(x, z, PATH_EAST) < 3.2 + m) return false;
    return avoid.every((a) => Math.hypot(x - a.p[0], z - a.p[1]) > a.r + m);
  };
  const scatter = (n: number, m: number, fn: (x: number, z: number, i: number) => void) => {
    let placed = 0;
    for (let tries = 0; placed < n && tries < n * 60; tries++) {
      const phi = (r() - 0.5) * (Math.PI / 2), rad = 14 + Math.sqrt(r()) * (R_WALL - 20);
      const x = Math.sin(phi) * rad, z = -Math.cos(phi) * rad;
      if (!free(x, z, m)) continue;
      avoid.push({ p: [x, z], r: m });
      fn(x, z, placed++);
    }
  };
  let delay = 0;
  const popAt = (x: number, z: number) => 0.05 + (Math.hypot(x, z + 44) / 60) * 0.9 + r() * 0.12 + delay;

  // the chasm's sides are built whole (chasmWalls, below). Hanging cards once lined its lips: flat, on a curve, they
  // cut through each other. Their draws are kept, so everything placed after stays where it was.
  const lipEvery = 6.5;
  for (const lip of [CHASM_WEST, CHASM_EAST]) {
    let acc = 99;
    for (let i = 1; i < lip.length - 1; i++) {
      acc += Math.hypot(lip[i][0] - lip[i - 1][0], lip[i][1] - lip[i - 1][1]);
      if (acc < lipEvery) continue;
      acc = 0;
      r(); r(); r();
      if (r() < 0.25) for (let k = 0; k < 4; k++) r();
    }
  }
  // the fire at the bottom, and tongues of it rising
  // (the fire's floor is the ground's own print, laid at the bottom: see chasmWalls)
  for (let i = 6; i < CHASM_PTS.length - 8; i += 8) {
    const [x, z] = CHASM_PTS[i];
    const t = i / (CHASM_PTS.length - 1);
    add(pick("flame", 6), {
      position: at(x + (r() - 0.5) * chasmHalf(t), z + (r() - 0.5) * 2, -15.8),
      yaw: towardCentre(x, z, 0.6) + (r() - 0.5) * 0.3,
      scale: 0.9 + r() * 0.6,
      sway: 0.05,
      thickness: 0.05,
    });
  }

  // the bridge: two arched sides and a deck that follows the arch
  {
    const c = Math.cos(BRIDGE.yaw), s = Math.sin(BRIDGE.yaw), w = BRIDGE.width / 2;
    const nx = s, nz = c; // the bridge's +z side (toward the camera)
    add("bridgeSide", { position: at(BRIDGE.x + nx * w, BRIDGE.z + nz * w, 0), yaw: BRIDGE.yaw, thickness: 0.22 });
    add("bridgeSide", { position: at(BRIDGE.x - nx * w, BRIDGE.z - nz * w, 0), yaw: BRIDGE.yaw + Math.PI, flip: true, thickness: 0.22 });
    const n = 10;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const [x, y, z] = bridgeAt(u);
      const slope = (bridgeY(u + 0.01) - bridgeY(u - 0.01)) / (0.02 * BRIDGE.span);
      const X = new THREE.Vector3(c, slope, -s).normalize();
      const Y = new THREE.Vector3(-s, 0, -c); // the print's up runs across the deck, away from the camera
      const Z = new THREE.Vector3().crossVectors(X, Y).normalize();
      Y.crossVectors(Z, X).normalize();
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
      add(`deck${i % 3}`, { position: at(x - Y.x * w, z - Y.z * w, y + 0.12 - Y.y * w), quaternion: q, thickness: 0.2 });
    }
  }

  // the hall: rows of pillars going back into the dark, broken ones nearer
  const pillarRows: [number, number][] = [];
  for (const side of [-1, 1]) {
    for (const [dx, z] of [[19, -56], [21, -67], [23, -78], [37, -60], [40, -72]] as [number, number][]) {
      const x = side * dx + (r() - 0.5) * 2;
      if (Math.abs(x) > -z - 4) continue;
      pillarRows.push([x, z]);
    }
  }
  for (const [x, z] of pillarRows) {
    batch.addCross(pick("pillar", 3), { position: at(x, z), yaw: towardCentre(x, z, 0.3) + 0.4, pop: popAt(x, z), thickness: 0.18 });
    avoid.push({ p: [x, z], r: 4 });
  }
  for (const [x, z] of [[-34, -48], [22, -33], [31, -44], [-10, -64], [12, -70]] as [number, number][]) {
    if (!free(x, z, 1)) continue;
    batch.addCross(pick("stump", 3), { position: at(x, z), yaw: r() * 1.5, pop: popAt(x, z), thickness: 0.15 });
    avoid.push({ p: [x, z], r: 3 });
  }
  // the back wall (three sails of rock), the side walls framing the hall
  for (const [k, phi] of [[0, -0.52], [1, 0.02], [2, 0.5]] as [number, number][]) {
    const x = Math.sin(phi) * (R_WALL - 3), z = -Math.cos(phi) * (R_WALL - 3);
    add(`backwall${k}`, { position: at(x, z), yaw: facing(-x, -z), scale: 1.05, pop: 0.9 + k * 0.1, thickness: 0.4 });
  }
  add("gate", { position: at(SPOTS.gate[0], SPOTS.gate[1]), yaw: facing(-SPOTS.gate[0], -SPOTS.gate[1]), pop: 1.0, thickness: 0.3 });

  // braziers along the roads
  for (const [x, z] of [SPOTS.brazier, [19, -51], [29, -64]] as XZ[]) {
    add("brazier", { position: at(x, z), yaw: towardCentre(x, z), scale: 1.15, pop: popAt(x, z), sway: 0.01, thickness: 0.08 });
    avoid.push({ p: [x, z], r: 3 });
  }
  // the Balrog's fire: flames round him at his sides and behind, tallest behind, his legs left clear in front
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (1.02 + (i / 8) * 0.96) + (r() - 0.5) * 0.12, d = 3.4 + r() * 1.4;
    const behind = Math.max(0, -Math.sin(a));
    const x = SPOTS.balrog[0] + Math.cos(a) * d * 1.25, z = SPOTS.balrog[1] + Math.sin(a) * d;
    add(pick("flame", 6), { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.5, scale: 0.75 + behind * 0.6 + r() * 0.3, sway: 0.07, pop: popAt(x, z), thickness: 0.05 });
  }

  // the rocky clutter: stalagmites, rocks, fallen blocks, crystals, the arms of a lost company
  delay = 0.1;
  scatter(14, 1.6, (x, z) => add(pick("stalag", 4), { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.8, scale: 0.8 + r() * 0.7, pop: popAt(x, z), thickness: 0.1 }));
  scatter(46, 1.8, (x, z, i) => {
    const id = pick("rock", 7);
    const o = { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 1.2, scale: 0.6 + r() * 0.7, pop: popAt(x, z), thickness: 0.12 };
    add(id, o);
    if (i % 3 === 0) add(id, { ...o, yaw: o.yaw + Math.PI / 2, hingeYaw: o.yaw, slot: 1 });
  });
  scatter(18, 1.2, (x, z) => add(pick("rubble", 5), { position: at(x, z), yaw: (r() - 0.5) * 2.5, scale: 0.8 + r() * 0.5, pop: popAt(x, z), thickness: 0.14 }));
  scatter(6, 1.6, (x, z) => batch.addCross(pick("crystal", 2), { position: at(x, z), yaw: r() * 1.5, scale: 0.7 + r() * 0.5, pop: popAt(x, z), thickness: 0.06 }));
  for (const [id, x, z, yaw, tilt] of [["shield", -27, -39, 0.4, 0.35], ["axe", -5, -30, -0.5, 0.25], ["shield", 16, -40, -0.6, 0.5], ["axe", 24, -55, 0.3, 0.3]] as [string, number, number, number, number][]) {
    if (!free(x, z, 0.5)) continue;
    add(id, { position: at(x, z), yaw, tilt, scale: 0.9, pop: popAt(x, z), thickness: 0.06 });
  }
  // big rocks close to the lens (the depth of field blurs them: they frame the bottom of the picture)
  for (const [k, x, z] of [[0, -22, -27], [1, 13, -25], [2, 30, -34], [2, -14, -17]] as [number, number, number][]) {
    if (distToLine(x, z, CHASM_PTS) < 6) continue;
    add(`boulder${k}`, { position: at(x, z), yaw: towardCentre(x, z, 0.8), scale: 0.95, pop: popAt(x, z), thickness: 0.3 });
  }
}

function buildDiorama(a: BakedAssets) {
  const { manifest } = a;
  const { mats, depth } = cardMaterials(a, PAPER_LIGHTS, PAPER_ANIM);
  const root = new THREE.Group();
  root.name = "moria-diorama";

  // the printed ground
  a.paperN.wrapS = a.paperN.wrapT = THREE.RepeatWrapping;
  a.paperN.repeat.set(14, 14);
  const ground = new THREE.Mesh(
    quadrantGround(R_WALL, CHASM_OUTLINE),
    paperMaterial({ map: a.ground, emissiveMap: a.groundGlow, emissive: "#ffffff", emissiveIntensity: 1.2, normalMap: a.paperN, normalScale: 0.5, flicker: true, lights: PAPER_LIGHTS, anim: PAPER_ANIM }),
  );
  ground.receiveShadow = true;
  root.add(ground);

  // the hall's far wall going up into the dark (the room's own wall is put away): a curved sheet of dark stock
  root.add(backdrop(a.paperN, WALLS, PAPER_LIGHTS), ceiling(a.paperN, WALLS, PAPER_LIGHTS));
  // the chasm where it runs into the quadrant's edge: closed with a wall of card
  root.add(edgeSkirt(R_WALL, "#1a1218", PAPER_LIGHTS, 16.6)); // as deep as the chasm: its near end is cut at the edge
  // and its two sides: one sheet each from the lip down to the fire, behind the hanging cards (no gap shows through)
  root.add(chasmWalls(a.paperN, ground.material));

  const batch = new CardBatch(manifest);
  layoutCards(batch);
  batch.build().forEach((geo, k) => {
    const m = new THREE.Mesh(geo, mats[k]);
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = depth[k];
    m.frustumCulled = false; // the hinges move vertices past the bounds while the cards rise
    root.add(m);
  });

  // Gandalf on the bridge, facing the Balrog (mirrored print), his staff's light
  const [gx, gy, gz] = bridgeAt(SPOTS.gandalf);
  const gandalf = partMesh(manifest, mats, depth, [["gandalf", { position: v3(0, 0, 0), flip: true, thickness: 0.05, sway: 0.015 }]]);
  gandalf.scale.setScalar(GANDALF_SCALE);
  gandalf.position.set(gx, gy + 0.14, gz + 0.1);
  gandalf.rotation.y = BRIDGE.yaw + 0.12;
  root.add(gandalf);

  // the Balrog: a puppet of the room's own art, risen at the west end of the bridge
  const puppet = new THREE.Group();
  puppet.position.set(SPOTS.balrog[0], 0, SPOTS.balrog[1]);
  puppet.rotation.y = 0.25;
  puppet.scale.setScalar(BALROG_SCALE);
  const pivot = (x: number, y: number, z: number, child: THREE.Object3D) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    p.add(child);
    return p;
  };
  // the room's own Balrog, put together as the room has it: three layers in one frame (back, whip, front), stood
  // on his feet (the back layer's lowest point is the soles)
  const layer = (id: string, z: number) => partMesh(manifest, mats, depth, [[id, { position: v3(0, 0, z), thickness: 0.05 }]]);
  const feet = manifest.cards.balrogBack?.box[1] ?? 0;
  const back = layer("balrogBack", 0);
  const front = layer("balrogFront", 0.24);
  // the whip lashes from the claw that holds it
  const whip = pivot(WHIP_HAND[0], WHIP_HAND[1], 0.12, layer("balrogWhip", 0));
  whip.children[0].position.set(-WHIP_HAND[0], -WHIP_HAND[1], 0);
  const body = new THREE.Group();
  body.position.y = -feet;
  body.add(back, whip, front);
  puppet.add(body);
  root.add(puppet);

  // the Experience sign: on a post by the road in, the sign swinging on its rope (clickable, like the room's)
  const sign = new THREE.Group();
  sign.position.set(SPOTS.sign[0], 0, SPOTS.sign[1]);
  sign.rotation.y = towardCentre(SPOTS.sign[0], SPOTS.sign[1], 0.7);
  sign.add(partMesh(manifest, mats, depth, [["signpost", { position: v3(0, 0, 0), thickness: 0.3 }]]));
  const board = pivot(3.75, 10.6, 0.2, partMesh(manifest, mats, depth, [["signBoard", { position: v3(0, -7.2, 0), thickness: 0.06 }]]));
  board.scale.setScalar(1.45); // the board a size up (a phone shows it small); the post stays clear of the Balrog
  board.position.y = 10.6;
  board.children[0].position.y = 0;
  sign.add(board);
  const glow = signGlow(board.children[0], { color: "#ffb070", strength: 0.42 });
  const signGroup = new THREE.Group();
  signGroup.name = "CLICK_Experience";
  signGroup.add(sign);
  root.add(signGroup);

  // (Gandalf is mirrored to face the Balrog, so his staff is on his left)
  const staffLocal = new THREE.Vector3(-1.95, 4.35, 0.4);
  return {
    root,
    /** the cut at the quadrant's edges, on while the camera is between scenes */
    clip: seamClip(root, PAPER_LIGHTS),
    mats,
    /** all the way in: the rest of the room is put away and the floor goes on past the quadrant's edges */
    putAway: makePutAway(),
    /** life: the Balrog breathes, the whip lashes, the sign swings */
    animate(t: number) {
      whip.rotation.z = Math.sin(t * 2.3) * 0.035 + Math.sin(t * 5.1) * 0.012;
      puppet.scale.y = BALROG_SCALE * (1 + Math.sin(t * 1.3) * 0.008);
      board.rotation.z = Math.sin(t * 1.4) * 0.035;
      glow.update(t);
      gandalf.updateWorldMatrix(true, false);
      sceneState.gandalfStaff.copy(staffLocal).applyMatrix4(gandalf.matrixWorld);
    },
  };
}

/**
 * The chasm's sides as cut card in three steps, each a sheet following the lip, stepping in toward the fire with a
 * ledge at each step (a terrace of strata; nothing crosses anything), and a floor of fire along the bottom. The fire's
 * glow climbs the lowest step. Lit from below by the chasm's own fire light.
 */
function chasmWalls(paperN: THREE.Texture, groundMat: THREE.Material) {
  const g = new THREE.Group();
  // the glow up the sides: a tiny gradient made here (top dark, the foot glowing), v = depth / the floor's depth
  const c = document.createElement("canvas");
  c.width = 1;
  c.height = 64;
  const cg = c.getContext("2d")!;
  const grad = cg.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, "#000000");
  grad.addColorStop(0.55, "#000000");
  grad.addColorStop(0.8, "#4a1404");
  grad.addColorStop(1, "#ff6a1a");
  cg.fillStyle = grad;
  cg.fillRect(0, 0, 1, 64);
  const glow = new THREE.CanvasTexture(c);
  glow.colorSpace = THREE.SRGBColorSpace;
  glow.flipY = false; // (v = 0 at the lip, dark; v = 1 at the floor, glowing: the canvas's top row is v = 0)
  const wall = paperMaterial({ color: "#3a2018", emissiveMap: glow, emissive: "#ffffff", emissiveIntensity: 1, flicker: true, normalMap: paperN, normalScale: 0.5, lights: PAPER_LIGHTS, anim: PAPER_ANIM });
  wall.side = THREE.DoubleSide;
  const FLOOR = -16.2;
  // the steps: [top, bottom, how far in from the lip (of the half-width)]
  const STEPS: [number, number, number][] = [
    [0.05, -5.2, -0.02],
    [-5.2, -10.6, 0.13],
    [-10.6, FLOOR, 0.26],
  ];
  const pos: number[] = [], uv: number[] = [], col: number[] = [], idx: number[] = [];
  const tones = [new THREE.Color("#5a3424"), new THREE.Color("#46281c"), new THREE.Color("#3a2018")];
  // one strip between two lines along the chasm (each a function of the lip point index), as quads
  const strip = (n: number, a: (i: number) => [number, number, number], b: (i: number) => [number, number, number], tone: THREE.Color, run: number[]) => {
    const base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      for (const p of [a(i), b(i)]) {
        pos.push(...p);
        uv.push(run[i] / 6, -p[1] / -FLOOR);
        col.push(tone.r, tone.g, tone.b);
      }
      if (i > 0) {
        const k = base + i * 2;
        idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
      }
    }
  };
  for (const lip of [CHASM_WEST, CHASM_EAST]) {
    const n = lip.length;
    const run: number[] = [0];
    for (let i = 1; i < n; i++) run.push(run[i - 1] + Math.hypot(lip[i][0] - lip[i - 1][0], lip[i][1] - lip[i - 1][1]));
    const at = (i: number, k: number, y: number): [number, number, number] => {
      const [x, z] = lip[i], [cx, cz] = CHASM_PTS[i];
      return [x + (cx - x) * k, y, z + (cz - z) * k];
    };
    STEPS.forEach(([top, bot, k], s) => {
      strip(n, (i) => at(i, k, top), (i) => at(i, k, bot), tones[s], run);
      // the ledge at the step's foot, out to the next step in
      const next = STEPS[s + 1];
      if (next) strip(n, (i) => at(i, k, bot), (i) => at(i, next[2], bot), tones[s].clone().multiplyScalar(1.15), run);
    });
  }
  // the far end closed: the chasm's cross-section (both sides' steps) as one wall across it, where it begins
  {
    const i = 0, [wx, wz] = CHASM_WEST[i], [ex, ez] = CHASM_EAST[i], [cx, cz] = CHASM_PTS[i];
    const L = Math.hypot(ex - wx, ez - wz), ux = (ex - wx) / L, uz = (ez - wz) / L;
    // the profile in the plane across: s along west -> east, y up
    const prof: [number, number][] = [];
    const side = (fromWest: boolean) => {
      const pts: [number, number][] = [];
      for (const [top, bot, kk] of STEPS) {
        const [lx, lz] = fromWest ? [wx, wz] : [ex, ez];
        const px = lx + (cx - lx) * kk, pz = lz + (cz - lz) * kk;
        const sv = (px - wx) * ux + (pz - wz) * uz;
        pts.push([sv, top], [sv, bot]);
      }
      return pts;
    };
    prof.push(...side(true), ...side(false).reverse());
    const shape = new THREE.Shape(prof.map(([a, b]) => new THREE.Vector2(a, b)));
    const cap = new THREE.ShapeGeometry(shape);
    const cp = cap.attributes.position;
    const base = pos.length / 3, tone = tones[2];
    for (let v = 0; v < cp.count; v++) {
      const sv = cp.getX(v), y = cp.getY(v);
      // a hair beyond the first point, so the sides overlap it rather than leave a crack
      pos.push(wx + ux * sv - uz * 0.05, y, wz + uz * sv + ux * 0.05);
      uv.push(sv / 6, -y / -FLOOR);
      col.push(tone.r, tone.g, tone.b);
    }
    const ci = cap.index!;
    for (let v = 0; v < ci.count; v++) idx.push(base + ci.getX(v));
    cap.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  wall.vertexColors = true;
  const mesh = new THREE.Mesh(geo, wall);
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  g.add(mesh);

  // the floor of fire between the lowest steps: the ground's own print (the bake paints the fire where the ground
  // has its hole), mapped as the ground maps it
  const fpos: number[] = [], fuv: number[] = [], fidx: number[] = [];
  const k = STEPS[2][2], q = Math.SQRT1_2;
  CHASM_PTS.forEach(([cx, cz], i) => {
    const [wx, wz] = CHASM_WEST[i], [ex, ez] = CHASM_EAST[i];
    for (const [x, z] of [[wx + (cx - wx) * k, wz + (cz - wz) * k], [ex + (cx - ex) * k, ez + (cz - ez) * k]]) {
      fpos.push(x, FLOOR - 0.05, z);
      fuv.push(((-x - z) * q) / R_WALL, 1 - ((x - z) * q) / R_WALL);
    }
    if (i > 0) fidx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const fgeo = new THREE.BufferGeometry();
  fgeo.setAttribute("position", new THREE.Float32BufferAttribute(fpos, 3));
  fgeo.setAttribute("uv", new THREE.Float32BufferAttribute(fuv, 2));
  fgeo.setIndex(fidx);
  fgeo.computeVertexNormals();
  if (fgeo.attributes.normal.getY(0) < 0) fgeo.index!.array.reverse(); // facing up
  fgeo.computeVertexNormals();
  const fire = groundMat;
  const floor = new THREE.Mesh(fgeo, fire);
  floor.raycast = () => {};
  g.add(floor);
  return g;
}

// ---- air: embers out of the chasm, dust in the light ---------------------------------------------------------
function makeEmbers(n: number) {
  const r = rng(5);
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const k = Math.floor(r() * CHASM_PTS.length);
    const [x, z] = CHASM_PTS[k];
    const t = k / (CHASM_PTS.length - 1);
    pos.set([x + (r() - 0.5) * chasmHalf(t) * 1.6, -6, z + (r() - 0.5) * 3], i * 3);
    seed.set([r(), 0.5 + r(), r() * 6.28, r()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 10, -45), 80);
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: PAPER_ANIM.time, uPx: { value: 1 }, uFade: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; uniform float uPx; varying float vA; varying float vHot;
      void main() {
        float life = fract( aSeed.x + uTime * 0.07 * aSeed.y );
        vec3 p = position;
        p.y += life * 30.0;
        p.x += sin( uTime * 0.9 + aSeed.z ) * 1.6 * life + life * life * 6.0 * ( aSeed.w - 0.4 );
        p.z += cos( uTime * 0.7 + aSeed.z * 1.3 ) * 1.2 * life;
        vA = smoothstep( 0.0, 0.08, life ) * ( 1.0 - smoothstep( 0.55, 1.0, life ) ) * ( 0.6 + 0.4 * sin( uTime * 9.0 + aSeed.z * 5.0 ) );
        vHot = 1.0 - life;
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * ( 0.6 + aSeed.w ) * 0.32 / max( 0.1, - mv.z );
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade; varying float vA; varying float vHot;
      void main() {
        vec2 d = gl_PointCoord - 0.5; float r = length( d );
        float a = smoothstep( 0.5, 0.1, r ) * vA * uFade;
        gl_FragColor = vec4( mix( vec3( 1.0, 0.35, 0.08 ), vec3( 1.0, 0.85, 0.45 ), vHot ) * a * 2.5, a );
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.raycast = () => {}; // never in the way of a click
  return pts;
}
function makeDust(n: number) {
  const r = rng(17);
  const pos = new Float32Array(n * 3), seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const phi = (r() - 0.5) * (Math.PI / 2) * 0.9, rad = 18 + r() * 55;
    pos.set([Math.sin(phi) * rad, 1 + r() * 22, -Math.cos(phi) * rad], i * 3);
    seed.set([r(), r(), r() * 6.28, r()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: PAPER_ANIM.time, uPx: { value: 1 }, uFade: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; uniform float uPx; varying float vA;
      void main() {
        vec3 p = position + vec3( sin( uTime * 0.13 + aSeed.z ) * 2.0, sin( uTime * 0.21 + aSeed.z * 2.0 ) * 1.2, cos( uTime * 0.11 + aSeed.z ) * 2.0 );
        vA = 0.35 + 0.65 * ( 0.5 + 0.5 * sin( uTime * ( 0.6 + aSeed.y ) + aSeed.z ) );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * ( 0.5 + aSeed.w * 0.8 ) * 0.22 / max( 0.1, - mv.z );
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade; varying float vA;
      void main() {
        float r = length( gl_PointCoord - 0.5 );
        float a = smoothstep( 0.5, 0.0, r ) * vA * uFade * 0.55;
        gl_FragColor = vec4( vec3( 1.0, 0.78, 0.55 ) * a, a );
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.raycast = () => {}; // never in the way of a click
  return pts;
}

// ---- lights ----------------------------------------------------------------------------------------------------------
// The paper's lights (lib/paper/look.ts PAPER_LIGHTS) in diorama units, set in world space every frame. Only the
// key exists as a three light: intensity 0, for its shadow map alone (the room never sees it).
const KEY = { pos: new THREE.Vector3(-60, 40, 10), target: new THREE.Vector3(0, 0, -44), color: new THREE.Color("#ffb070"), intensity: 3.4 };
const FILL = { dir: new THREE.Vector3(0.1, 0.55, 1), color: new THREE.Color("#7480d8"), intensity: 0.9 };
const SKY = new THREE.Color("#4c4c92").multiplyScalar(0.85);
const GROUND = new THREE.Color("#6a2a14").multiplyScalar(0.85);
const GLOWS = [
  { pos: new THREE.Vector3(-3, -3, -42), color: new THREE.Color("#ff6a20"), intensity: 5, range: 60, flicker: 1 }, // the chasm under the bridge
  { pos: new THREE.Vector3(-15, 8, -42), color: new THREE.Color("#ff7a30"), intensity: 3, range: 34, flicker: 1 }, // the Balrog's fire
  { pos: new THREE.Vector3(), color: new THREE.Color("#bfe0ff"), intensity: 2.6, range: 22, flicker: 0 }, // Gandalf's staff (follows him)
  { pos: new THREE.Vector3(SPOTS.gate[0] * 0.92, 8, SPOTS.gate[1] * 0.92), color: new THREE.Color("#9fc0ff"), intensity: 4, range: 40, flicker: 0 }, // the gate
];

function makeMoriaLights() {
  const key = new THREE.DirectionalLight("#ffffff", 0);
  key.position.copy(KEY.pos);
  key.target.position.copy(KEY.target);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  // the shadow camera's box is in room units (it is not scaled with the diorama): it sees the whole quadrant
  const cam = key.shadow.camera;
  cam.left = cam.bottom = -SHADOW_HALF;
  cam.right = cam.top = SHADOW_HALF;
  cam.near = 0.5;
  cam.far = SHADOW_RANGE + 0.5;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  const group = new THREE.Group();
  group.add(key, key.target);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  const L = PAPER_LIGHTS;
  return {
    group,
    update() {
      placeInRoom(group, MORIA_FRAME);
      group.updateMatrixWorld(true);
      // one shadow-casting light in the room at a time (the count is in every shader): the river's takes over past it
      key.castShadow = sceneState.shadowScene === "moria";
      PAPER_LIGHTS.shadowK.value = key.castShadow ? sceneState.shadowK : 0;
      const t = PAPER_ANIM.time.value;
      const flick = 1 + 0.12 * Math.sin(t * 7.1) + 0.07 * Math.sin(t * 12.7 + 1.3);
      key.getWorldPosition(a);
      key.target.getWorldPosition(b);
      L.keyDir.value.subVectors(a, b).normalize();
      L.keyColor.value.copy(KEY.color).multiplyScalar(KEY.intensity * (1 + 0.04 * Math.sin(t * 5.3)));
      L.fillDir.value.copy(FILL.dir).applyQuaternion(group.quaternion).normalize();
      L.fillColor.value.copy(FILL.color).multiplyScalar(FILL.intensity);
      L.sky.value.copy(SKY);
      L.ground.value.copy(GROUND);
      GLOWS[2].pos.copy(sceneState.gandalfStaff);
      group.worldToLocal(GLOWS[2].pos);
      GLOWS.forEach((g, i) => {
        L.pointPos.value[i].copy(g.pos).applyMatrix4(group.matrixWorld);
        L.pointColor.value[i].copy(g.color).multiplyScalar(g.intensity * (g.flicker ? flick : 1));
        L.pointRange.value[i] = g.range * S;
      });
    },
  };
}

export function MoriaLights() {
  const lights = useMemo(() => makeMoriaLights(), []);
  useFrame(() => lights.update());
  return <primitive object={lights.group} />;
}

function makeAir() {
  const embers = makeEmbers(170);
  const dust = makeDust(160);
  return {
    embers,
    dust,
    update(px: number, fade: number) {
      for (const pts of [embers, dust]) {
        const m = pts.material as THREE.ShaderMaterial;
        m.uniforms.uPx.value = px;
        m.uniforms.uFade.value = fade;
      }
    },
  };
}

function startPop(t: number) {
  // the cards pop up as the journey comes near; after a while they simply stand
  if (PAPER_ANIM.popStart.value < 0 && sceneState.moriaP > -0.3 && sceneState.moriaP < 1.3) PAPER_ANIM.popStart.value = t + 0.1;
  if (PAPER_ANIM.popStart.value > 0 && t - PAPER_ANIM.popStart.value > 6) PAPER_ANIM.popAll.value = 1;
}

export default function MoriaDiorama() {
  const assets = useBakedAssets(BASE);
  const built = useMemo(() => (assets ? buildDiorama(assets) : null), [assets]);
  const air = useMemo(() => makeAir(), []);
  const group = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!built) return;
    // the room's own Moria makes way for the paper one (moved off the camera's and the click ray's layer)
    for (const o of sceneState.moriaRoom) o.traverse((c) => c.layers.set(31));
    sceneState.moriaReady = true;
    sceneState.prewarm = true;
    if (reducedMotion()) PAPER_ANIM.popAll.value = 1;
    return () => {
      for (const o of sceneState.moriaRoom) o.traverse((c) => c.layers.set(0));
      for (const o of sceneState.roomOthers) o.layers.set(0);
      sceneState.moriaReady = false;
    };
  }, [built]);

  useFrame((state) => {
    const g = group.current;
    if (!g || !built) return;
    // all the way in: the rest of the room is put away, so nothing of the other scenes shows round the edges
    built.putAway(sceneState.moria > 0.985);
    const t = state.clock.elapsedTime;
    PAPER_ANIM.time.value = t;
    placeInRoom(g, MORIA_FRAME);
    built.clip(true);
    startPop(t);
    // only the diorama's quadrant in view needs drawing, and its shadow map redrawn
    const visible = sceneState.moriaP > -1.2 && sceneState.moriaP < 2.2; // its own section and the ones either side
    g.visible = visible || sceneState.prewarm;
    const sm = state.gl.shadowMap;
    sm.autoUpdate = false;
    if (visible && sceneState.moria > 0.001) sm.needsUpdate = true;
    built.animate(t);
    const cam = state.camera as THREE.PerspectiveCamera;
    air.update((state.gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)))) * S, Math.min(1, sceneState.moria * 1.5));
  });

  if (!built) return null;
  return (
    <group ref={group}>
      <primitive object={built.root} />
      <primitive object={air.embers} />
      <primitive object={air.dust} />
    </group>
  );
}
