"use client";
// The Doors of Durin (the room's Mellon) as a pop-up paper diorama: the West-gate shining in its cliff at night, the
// Watcher's arms out of the dark lake in front of it, a Ringwraith riding the shore path. Built from the baked
// atlases (public/paper/mellon, see components/mellon/art.js) into a few merged meshes; lit by the moon and the door.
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
  placeInRoom,
  makePutAway,
  towardCentre,
  quadrantGround,
  reducedMotion,
  rng,
  seamClip,
  useBakedAssets,
  v3,
} from "@/lib/paper/diorama";
import { MELLON_FRAME, sceneState } from "@/components/sceneState";
import { LAKE_OUTLINE, PATH, R_WALL, SPOTS, WATER_Y, distToLine, fromShore, inLake, type XZ } from "./layout";

const BASE = "/paper/mellon/";
const LIGHTS = makePaperLights();
const ANIM = makePaperAnim();
const NIGHT: Backdrop = { radius: R_WALL, lo: "#1e2840", hi: "#05070f", span: 50 };
const GLOW = 1.4;
const ARM_SCALE = 1.7;

/** The cliff's top edge over x (the vines hang from it): highest over the door. */
const CLIFF = { z: -79.5, scale: 0.8, w: 70, h: 40 };
const cliffTop = (x: number) => {
  const u = Math.min(1, Math.abs(x) / ((CLIFF.w / 2) * CLIFF.scale));
  return CLIFF.h * CLIFF.scale * (1 - Math.pow(u, 1.6) * 0.42) * 0.9;
};

// ---- where everything stands -------------------------------------------------------------------------------------
function layoutCards(batch: CardBatch) {
  const r = rng(41);
  const add = (id: string, o: CardPlacement) => {
    if (!batch.has(id)) return;
    // rounded things are bedded into the ground
    if (/^(rock|mush)/.test(id)) {
      const b = batch.manifest.cards[id].box;
      o = { ...o, position: { ...o.position, y: o.position.y - (b[3] - b[1]) * (o.scale ?? 1) * 0.1 } };
    }
    batch.add(id, o);
  };
  const pick = (prefix: string, n: number) => `${prefix}${Math.floor(r() * n)}`;
  const avoid: { p: XZ; r: number }[] = [
    { p: SPOTS.door, r: 10 },
    { p: SPOTS.treeW, r: 6 },
    { p: SPOTS.treeE, r: 6 },
  ];
  const free = (x: number, z: number, m: number, fromPath = 2.6) => {
    if (Math.abs(x) > -z - m * 1.2 - 1 || Math.hypot(x, z) > R_WALL - 8 - m || Math.hypot(x, z) < 12) return false;
    if (inLake(x, z) || fromShore(x, z) < 1.2 + m) return false;
    if (distToLine(x, z, PATH) < fromPath + m) return false;
    if (z < CLIFF.z + 3) return false;
    return avoid.every((a) => Math.hypot(x - a.p[0], z - a.p[1]) > a.r + m);
  };
  const scatter = (n: number, m: number, fromPath: number, fn: (x: number, z: number, i: number) => void) => {
    let placed = 0;
    for (let tries = 0; placed < n && tries < n * 80; tries++) {
      const phi = (r() - 0.5) * (Math.PI / 2), rad = 14 + Math.sqrt(r()) * (R_WALL - 22);
      const x = Math.sin(phi) * rad, z = -Math.cos(phi) * rad;
      if (!free(x, z, m, fromPath)) continue;
      avoid.push({ p: [x, z], r: m });
      fn(x, z, placed++);
    }
  };
  let delay = 0;
  const popAt = (x: number, z: number) => 0.05 + (Math.hypot(x, z + 60) / 60) * 0.9 + r() * 0.12 + delay;

  // the cliff the door is cut into, crags closing in either side
  add("cliff", { position: at(0, CLIFF.z), scale: CLIFF.scale, pop: 0.1, thickness: 0.6 });
  add("crag0", { position: at(-39, -74), yaw: 0.55, scale: 1.05, pop: 0.2, thickness: 0.5 });
  add("crag1", { position: at(40, -72.5), yaw: -0.55, scale: 1.1, pop: 0.2, thickness: 0.5 });
  // the door, in front of the cliff face on the centre line
  add("door", { position: at(SPOTS.door[0], SPOTS.door[1]), pop: 0.4, thickness: 0.3 });
  // the two old trees either side of it
  add("treeW", { position: at(SPOTS.treeW[0], SPOTS.treeW[1]), yaw: 0.12, pop: 0.5, thickness: 0.2 });
  add("treeE", { position: at(SPOTS.treeE[0], SPOTS.treeE[1]), yaw: -0.12, pop: 0.55, thickness: 0.2 });
  // vines hung from the cliff's top, either side of the door
  for (const x of [-25, -20.5, -15, -11.5, 11, 14.5, 19.5, 24]) {
    const xx = x + (r() - 0.5) * 1.5;
    add("vine", { position: at(xx, CLIFF.z + 0.8, cliffTop(xx) - 0.6), roll: Math.PI, scale: 0.85 + r() * 0.35, sway: 0.05, pop: 0.6 + r() * 0.2, thickness: 0.03 });
  }

  // mushrooms under the trees and along the path, ferns, rocks
  for (const [x, z, sc] of [[-12, -70, 1.1], [12.5, -67, 1], [-24, -63, 0.9], [26, -60, 0.85], [-21, -30, 0.8]]) {
    add("mushBush", { position: at(x, z), yaw: towardCentre(x, z), scale: sc, pop: popAt(x, z), thickness: 0.08 });
    avoid.push({ p: [x, z], r: 3 });
  }
  delay = 0.1;
  scatter(14, 0.9, 1.6, (x, z) => add("mush", { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.6, scale: 0.6 + r() * 0.6, pop: popAt(x, z), thickness: 0.05 }));
  scatter(26, 1.6, 2, (x, z) => add(pick("fern", 3), { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5) * 0.8, scale: 0.8 + r() * 0.6, sway: 0.03, pop: popAt(x, z), thickness: 0.04 }));
  scatter(14, 1.8, 2, (x, z) => add(pick("rock", 4), { position: at(x, z), yaw: towardCentre(x, z) + (r() - 0.5), scale: 0.7 + r() * 0.8, pop: popAt(x, z), thickness: 0.15 }));
  // rocks at the water's edge
  for (let i = 0; i < 10; i++) {
    const [x0, z0] = LAKE_OUTLINE[Math.floor(r() * LAKE_OUTLINE.length)];
    const x = x0 * 1.02, z = z0 + (r() - 0.5) * 1.5;
    if (distToLine(x, z, PATH) < 3 || Math.hypot(x - SPOTS.door[0], z - SPOTS.door[1]) < 12) continue;
    add(pick("rock", 4), { position: at(x, z, -0.3), yaw: towardCentre(x, z) + (r() - 0.5), scale: 0.5 + r() * 0.5, pop: popAt(x, z), thickness: 0.15 });
  }

  // lily pads on the still water, clear of the Watcher's arms and the door's reflection
  const pads: XZ[] = [];
  for (let i = 0, n = 0; i < 200 && n < 16; i++) {
    const x = -10 + r() * 40, z = -64 + r() * 46;
    if (!inLake(x, z) || fromShore(x, z) < 2) continue;
    if (Math.abs(x) < 4 && z < -36) continue;
    if (SPOTS.arms.some(([ax, az]) => Math.hypot(x - ax, z - az) < 3.5)) continue;
    // apart from each other, each at its own height (two flat pads that touch must not fight over the top)
    if (pads.some(([px, pz]) => Math.hypot(x - px, z - pz) < 3.4)) continue;
    pads.push([x, z]);
    add("lily", { position: at(x, z, WATER_Y + 0.06 + pads.length * 0.012), flat: true, yaw: r() * 6.28, scale: 0.6 + r() * 0.6, thickness: 0.03, tint: "#7f9c94" });
    n++;
  }
}

/** The door's light lying on the water: rows of short glints, brighter toward the door (a runtime canvas, 32 KB). */
function makeReflection() {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(9);
  g.fillStyle = "#000";
  g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 140; i++) {
    const y = r() * 256, near = 1 - y / 256; // 0 = the door's end
    const w = (8 + r() * 26) * (0.5 + near * 0.6), x = 32 + (r() - 0.5) * (14 + near * 30);
    g.strokeStyle = `rgba(160,205,255,${(0.25 + r() * 0.5) * (1 - near * 0.7)})`;
    g.lineWidth = 1.5 + r() * 1.5;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.lineTo(x + w / 2, y);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: "#8ab8ff" });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12, 28).rotateX(-Math.PI / 2).translate(0, WATER_Y + 0.08, -49.5), m);
  mesh.raycast = () => {};
  return { mesh, tex, mat: m };
}

/** Fireflies over the lake and under the trees, and stars in the night over the cliff. */
function makeLights(n: number, stars: number) {
  const r = rng(13);
  const pos = new Float32Array((n + stars) * 3), seed = new Float32Array((n + stars) * 4);
  for (let i = 0; i < n; i++) {
    const x = -28 + r() * 60, z = -72 + r() * 52;
    pos.set([x, 1 + r() * 7, z], i * 3);
    seed.set([r(), r(), r() * 6.28, 0.6 + r() * 0.4], i * 4);
  }
  for (let i = n; i < n + stars; i++) {
    const phi = (r() - 0.5) * (Math.PI / 2 + 0.3), rad = R_WALL - 1;
    pos.set([Math.sin(phi) * rad, 30 + r() * 28, -Math.cos(phi) * rad], i * 3);
    seed.set([r(), r(), r() * 6.28, -(0.3 + r() * 0.7)], i * 4); // w < 0: a star (still, twinkling)
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 4));
  const m = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: ANIM.time, uPx: { value: 1 }, uFade: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; uniform float uPx; varying float vA; varying float vStar;
      void main() {
        vStar = step( aSeed.w, 0.0 );
        float s = abs( aSeed.w );
        vec3 p = position;
        if ( vStar < 0.5 ) p += vec3( sin( uTime * 0.31 + aSeed.z ) * 2.4, sin( uTime * 0.53 + aSeed.z * 2.0 ) * 1.0, cos( uTime * 0.27 + aSeed.z ) * 2.4 );
        // fireflies blink slowly on and off; stars twinkle
        vA = vStar > 0.5
          ? 0.55 + 0.45 * sin( uTime * ( 1.5 + aSeed.y * 2.0 ) + aSeed.z )
          : smoothstep( 0.2, 0.9, sin( uTime * ( 0.5 + aSeed.y * 0.6 ) + aSeed.z ) * 0.5 + 0.5 );
        vec4 mv = modelViewMatrix * vec4( p, 1.0 );
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * s * ( vStar > 0.5 ? 0.35 : 0.3 ) / max( 0.1, - mv.z );
      }`,
    fragmentShader: /* glsl */ `
      uniform float uFade; varying float vA; varying float vStar;
      void main() {
        float r = length( gl_PointCoord - 0.5 );
        float a = smoothstep( 0.5, 0.05, r ) * vA * uFade;
        vec3 col = vStar > 0.5 ? vec3( 0.85, 0.9, 1.0 ) : vec3( 0.65, 1.0, 0.8 );
        gl_FragColor = vec4( col * a * 1.6, a );
      }`,
  });
  const pts = new THREE.Points(geo, m);
  pts.frustumCulled = false;
  pts.raycast = () => {};
  return pts;
}

function buildDiorama(a: BakedAssets) {
  const { manifest } = a;
  const { mats, depth } = cardMaterials(a, LIGHTS, ANIM, GLOW);
  const root = new THREE.Group();
  root.name = "mellon-diorama";

  a.paperN.wrapS = a.paperN.wrapT = THREE.RepeatWrapping;
  a.paperN.repeat.set(14, 14);
  const ground = new THREE.Mesh(
    quadrantGround(R_WALL, LAKE_OUTLINE),
    paperMaterial({ map: a.ground, emissiveMap: a.groundGlow, emissive: "#ffffff", emissiveIntensity: 1.3, normalMap: a.paperN, normalScale: 0.5, lights: LIGHTS, anim: ANIM }),
  );
  ground.receiveShadow = ground.castShadow = true;
  root.add(ground);

  // the lake: night-blue paper under the shore's cut edge, its ripples drifting
  const water = new THREE.TextureLoader().load(BASE + "water.webp");
  water.colorSpace = THREE.SRGBColorSpace;
  water.wrapS = water.wrapT = THREE.RepeatWrapping;
  water.repeat.set(2.4, 2.6);
  water.anisotropy = 4;
  const lake = new THREE.Mesh(
    // only as big as the lake (a wider sheet would show through the scenes next door)
    new THREE.PlaneGeometry(46, 52).rotateX(-Math.PI / 2).translate(9.5, WATER_Y, -41),
    paperMaterial({ map: water, lights: LIGHTS, anim: ANIM }),
  );
  lake.receiveShadow = true;
  lake.raycast = () => {};
  root.add(lake);
  const glint = makeReflection();
  root.add(glint.mesh);

  // the night round the back, and the ground going on past the edges
  root.add(backdrop(a.paperN, NIGHT, LIGHTS), ceiling(a.paperN, NIGHT, LIGHTS));
  // the lake where it runs into the quadrant's edge: closed with a wall of card
  root.add(edgeSkirt(R_WALL, "#0e1628", LIGHTS));

  const batch = new CardBatch(manifest);
  layoutCards(batch);
  batch.build().forEach((geo, k) => {
    const m = new THREE.Mesh(geo, mats[k]);
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = depth[k];
    m.frustumCulled = false; // the hinges move vertices past the bounds while the cards rise
    root.add(m);
  });

  // the moon, high over the east crag
  const moon = partMesh(manifest, mats, depth, [["moon", { position: v3(0, 0, 0), thickness: 0.1 }]]);
  moon.position.set(27, 44, -82);
  moon.scale.setScalar(1.5);
  moon.rotation.y = towardCentre(27, -82, 0.6);
  moon.traverse((o) => (o.castShadow = false));
  root.add(moon);

  // the Watcher: each arm its own mesh, swaying from the water
  const arms = SPOTS.arms.map(([x, z, sc, kind], i) => {
    const g = partMesh(manifest, mats, depth, [[kind ? "tentB" : "tentA", { position: v3(0, 0, 0), thickness: 0.12, flip: i % 2 === 1 }]]);
    g.position.set(x, WATER_Y - 0.4, z);
    g.rotation.y = towardCentre(x, z, 0.5) + (i % 3 - 1) * 0.3;
    g.scale.setScalar(sc * ARM_SCALE);
    root.add(g);
    return { g, ph: i * 1.7, sc: sc * ARM_SCALE };
  });

  // the rider on the shore path
  const rider = new THREE.Group();
  const horse = partMesh(manifest, mats, depth, [["rider", { position: v3(0, 0, 0), thickness: 0.08 }]]);
  rider.add(horse);
  root.add(rider);
  const pathLen: number[] = [0];
  for (let i = 1; i < PATH.length; i++) pathLen.push(pathLen[i - 1] + Math.hypot(PATH[i][0] - PATH[i - 1][0], PATH[i][1] - PATH[i - 1][1]));
  const along = (d: number): XZ => {
    let i = 1;
    while (i < PATH.length - 1 && pathLen[i] < d) i++;
    const t = (d - pathLen[i - 1]) / Math.max(1e-6, pathLen[i] - pathLen[i - 1]);
    return [PATH[i - 1][0] + (PATH[i][0] - PATH[i - 1][0]) * t, PATH[i - 1][1] + (PATH[i][1] - PATH[i - 1][1]) * t];
  };
  const ride = { from: pathLen[PATH.length - 1] * 0.22, to: pathLen[PATH.length - 1] * 0.66 };

  const air = makeLights(70, 90);
  root.add(air);

  return {
    root,
    /** the cut at the quadrant's edges, on while the camera is between scenes */
    clip: seamClip(root, LIGHTS),
    /** the fireflies' and stars' size (pixels per unit at distance 1) and how far they are faded in */
    setAir(px: number, fade: number) {
      const m = air.material as THREE.ShaderMaterial;
      m.uniforms.uPx.value = px;
      m.uniforms.uFade.value = fade;
    },
    putAway: makePutAway(),
    /** life: ripples drift, the door breathes, the arms sway, the rider gallops the shore and back */
    animate(t: number) {
      water.offset.set(Math.sin(t * 0.05) * 0.05, t * 0.008);
      glint.tex.offset.x = Math.sin(t * 0.7) * 0.03;
      glint.mat.opacity = 0.75 + 0.25 * Math.sin(t * 0.9);
      for (const m of mats) m.emissiveIntensity = GLOW * (1 + 0.14 * Math.sin(t * 0.9));
      for (const { g, ph, sc } of arms) {
        g.rotation.z = Math.sin(t * 0.8 + ph) * 0.12 + Math.sin(t * 1.9 + ph * 2) * 0.04;
        g.rotation.x = Math.sin(t * 0.6 + ph * 1.3) * 0.06;
        g.position.y = WATER_Y - 0.4 + Math.sin(t * 0.5 + ph) * 0.3 * sc;
      }
      // a slow ping-pong along the path (eased at the ends, where he turns)
      const span = ride.to - ride.from, period = (span / 5.5) * 2;
      const ph = ((t % period) + period) % period / period;
      const s = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
      const [x, z] = along(ride.from + s * span);
      const [x2, z2] = along(ride.from + Math.min(1, s + 0.01) * span);
      const yaw = towardCentre(x, z, 0.5);
      // which way he rides across the picture: the horse in the print faces right
      const right = (x2 - x) * Math.cos(yaw) - (z2 - z) * Math.sin(yaw);
      const dir = ph < 0.5 ? 1 : -1;
      rider.position.set(x, Math.abs(Math.sin(t * 7)) * 0.25, z);
      rider.rotation.set(0, yaw, Math.sin(t * 7) * 0.03);
      rider.scale.set(right * dir >= 0 ? 1 : -1, 1, 1);
    },
  };
}

// ---- lights: the moon from the front right, the door's light, the mushrooms' violet -------------------------------
const KEY = { pos: new THREE.Vector3(48, 62, 16), target: new THREE.Vector3(0, 0, -50), color: new THREE.Color("#b8c8ff"), intensity: 2.4 };
const FILL = { dir: new THREE.Vector3(-0.1, 0.5, 1), color: new THREE.Color("#4a5aa0"), intensity: 1.0 };
const GLOWS = [
  { pos: new THREE.Vector3(0, 7, -72), color: new THREE.Color("#6aa8ff"), intensity: 5, range: 42 }, // the door
  { pos: new THREE.Vector3(-17, 2.5, -68), color: new THREE.Color("#a070ff"), intensity: 2.2, range: 16 }, // mushrooms, west
  { pos: new THREE.Vector3(18, 2.5, -65), color: new THREE.Color("#9060ff"), intensity: 2, range: 16 }, // mushrooms, east
  { pos: new THREE.Vector3(12, 9, -42), color: new THREE.Color("#6a80e0"), intensity: 2.6, range: 30 }, // over the lake: the Watcher's arms
];

function makeMellonLights() {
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
  L.leak.value.set("#26306a");
  return {
    group,
    update() {
      placeInRoom(group, MELLON_FRAME);
      group.updateMatrixWorld(true);
      key.castShadow = sceneState.shadowScene === "mellon";
      LIGHTS.shadowK.value = key.castShadow ? sceneState.shadowK : 0;
      key.getWorldPosition(a);
      key.target.getWorldPosition(b);
      L.keyDir.value.subVectors(a, b).normalize();
      L.keyColor.value.copy(KEY.color).multiplyScalar(KEY.intensity);
      L.fillDir.value.copy(FILL.dir).applyQuaternion(group.quaternion).normalize();
      L.fillColor.value.copy(FILL.color).multiplyScalar(FILL.intensity);
      L.sky.value.set("#28365e").multiplyScalar(0.9);
      L.ground.value.set("#121826");
      const t = ANIM.time.value, breathe = 1 + 0.12 * Math.sin(t * 0.9);
      GLOWS.forEach((g, i) => {
        L.pointPos.value[i].copy(g.pos).applyMatrix4(group.matrixWorld);
        L.pointColor.value[i].copy(g.color).multiplyScalar(g.intensity * (i === 0 ? breathe : 1));
        L.pointRange.value[i] = g.range * MELLON_FRAME.scale;
      });
    },
  };
}

export function MellonLights() {
  const lights = useMemo(() => makeMellonLights(), []);
  useFrame(() => lights.update());
  return <primitive object={lights.group} />;
}

export default function MellonDiorama() {
  const assets = useBakedAssets(BASE);
  const built = useMemo(() => (assets ? buildDiorama(assets) : null), [assets]);
  const group = useRef<THREE.Group>(null);

  useEffect(() => {
    if (!built) return;
    // the room's own Mellon makes way for the paper one (moved off the camera's and the click ray's layer)
    for (const o of sceneState.mellonRoom) o.traverse((c) => c.layers.set(31));
    sceneState.mellonReady = true;
    sceneState.prewarm = true;
    ANIM.flicker.value = 0.3; // the glows breathe slowly, they don't burn
    if (reducedMotion()) ANIM.popAll.value = 1;
    return () => {
      for (const o of sceneState.mellonRoom) o.traverse((c) => c.layers.set(0));
      built.putAway(false);
      sceneState.mellonReady = false;
    };
  }, [built]);

  useFrame((state) => {
    const g = group.current;
    if (!g || !built) return;
    built.putAway(sceneState.mellon > 0.985);
    const t = state.clock.elapsedTime;
    ANIM.time.value = t;
    placeInRoom(g, MELLON_FRAME);
    built.clip(true);
    const p = sceneState.mellonP;
    if (ANIM.popStart.value < 0 && p > -0.3 && p < 1.3) ANIM.popStart.value = t + 0.1;
    if (ANIM.popStart.value > 0 && t - ANIM.popStart.value > 6) ANIM.popAll.value = 1;
    const visible = p > -1.2 && p < 2.2; // its own section and the ones either side
    g.visible = visible || sceneState.prewarm;
    if (visible && sceneState.mellon > 0.001) state.gl.shadowMap.needsUpdate = true;
    const cam = state.camera as THREE.PerspectiveCamera;
    built.setAir((state.gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)))) * MELLON_FRAME.scale, Math.min(1, sceneState.mellon * 1.5));
    built.animate(t);
  });

  if (!built) return null;
  return (
    <group ref={group}>
      <primitive object={built.root} />
    </group>
  );
}
