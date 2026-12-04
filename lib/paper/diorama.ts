// What every paper scene in the room shares: loading its baked prints, the card materials, moving parts, the sheet of
// stock round its back, the floor that goes on past its edges, its place in the room, and putting the rest of the
// room away while the camera is all the way in.
import { useEffect, useState } from "react";
import * as THREE from "three";
import { CardBatch, type CardPlacement, type Manifest } from "@/lib/paper/cards";
import { paperDepthMaterial, paperMaterial, type PaperAnim, type PaperLights } from "@/lib/paper/look";
import { sceneState } from "@/components/sceneState";

/** A seeded random (layouts are the same on every load). */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A spot on the floor (plan x, z), raised y. */
export const at = (x: number, z: number, y = 0) => new THREE.Vector3(x, y, z);
/** A part's offset in its own frame. */
export const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The yaw that turns a card's face (+z) toward (dx, dz). */
export const facing = (dx: number, dz: number) => Math.atan2(dx, dz);
/** Where the room camera sees the diorama from: its face turns a little toward the room's centre. */
export const towardCentre = (x: number, z: number, k = 0.5) => facing(-x, -z) * k;

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Where a diorama sits in the room model (GLB units, before the room's centring offset). */
export type DioramaFrame = { groundY: number; yaw: number; scale: number };

/** Places the diorama in the room every frame (the room's centring offset arrives with the model). */
export function placeInRoom(g: THREE.Object3D, f: DioramaFrame) {
  const off = sceneState.roomOffset;
  g.position.set(off.x, off.y + f.groundY, off.z);
  g.rotation.y = f.yaw;
  g.scale.setScalar(f.scale);
}

/**
 * The printed ground: the quadrant from its near tip to the back wall, with a hole (Moria's chasm, the river) cut out
 * of it. Its uv maps the quadrant onto the square print (the bake's printGround uses the same mapping).
 */
export function quadrantGround(R: number, hole: [number, number][]) {
  const q = Math.SQRT1_2, r0 = 3;
  const shape = new THREE.Shape();
  // shape space (x, -z)
  shape.moveTo(-r0 * q, r0 * q);
  shape.lineTo(-R * q, R * q);
  for (let i = 1; i <= 48; i++) {
    const phi = -Math.PI / 4 + (i / 48) * (Math.PI / 2);
    shape.lineTo(Math.sin(phi) * R, Math.cos(phi) * R);
  }
  shape.lineTo(r0 * q, r0 * q);
  shape.closePath();
  // a hole that runs out past the quadrant's edge (the river at the front) would break the triangulation into smears:
  // cut it back to just inside the two edges
  const cut = clipToWedge(hole, 0.4);
  if (cut.length > 2) shape.holes.push(new THREE.Path(cut.map(([x, z]) => new THREE.Vector2(x, -z))));
  const g = new THREE.ShapeGeometry(shape, 1);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    uv.setXY(i, ((-x - z) * q) / R, 1 - ((x - z) * q) / R);
  }
  uv.needsUpdate = true;
  return g;
}

/** The part of a closed outline inside the quadrant (|x| <= -z), `m` in from both edges (Sutherland-Hodgman). */
function clipToWedge(pts: [number, number][], m: number) {
  const q = Math.SQRT1_2;
  const sides = [(x: number, z: number) => -(x + z) * q - m, (x: number, z: number) => (x - z) * q - m];
  let out = pts;
  for (const f of sides) {
    const next: [number, number][] = [];
    out.forEach((a, i) => {
      const b = out[(i + 1) % out.length], fa = f(a[0], a[1]), fb = f(b[0], b[1]);
      if (fa >= 0) next.push(a);
      if (fa >= 0 !== fb >= 0) {
        const t = fa / (fa - fb);
        next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    });
    out = next;
  }
  return out;
}

/**
 * Where a hole in the ground (a river, a lake, a chasm) meets the quadrant's edge, the cut is open: a wall of card
 * just inside each edge, from the ground down past the water, closes it. It is under the neighbour's ground
 * everywhere else.
 */
export function edgeSkirt(R: number, color: THREE.ColorRepresentation, lights: PaperLights, depth = 2.4) {
  const g = new THREE.Group();
  const m = paperMaterial({ color, lights });
  m.side = THREE.DoubleSide;
  for (const s of [1, -1]) {
    const geo = new THREE.PlaneGeometry(R - 3, depth).translate((R + 3) / 2, -depth / 2 - 0.02, 0);
    const mesh = new THREE.Mesh(geo, m);
    // along the edge ray (x = -z on the east, x = z on the west), a hair inside
    mesh.rotation.y = s > 0 ? Math.PI / 4 : (3 * Math.PI) / 4;
    mesh.position.set(-s * 0.03, 0, -0.03);
    mesh.receiveShadow = true;
    mesh.raycast = () => {};
    g.add(mesh);
  }
  return g;
}

/**
 * The lid over the scene: a disc of card at the back sheet's top edge in the sky's top colour, so a look upward in the
 * room view sees the scene's own sky going on (not the room's old painted ceiling). It casts no shadow.
 */
export function ceiling(paperN: THREE.Texture, b: Backdrop, lights: PaperLights) {
  const R = b.radius + 0.5 + (b.inset ?? 0);
  // just the quadrant (|x| <= -z): the shader's seam cut does not reach this unlit card
  const geo = new THREE.CircleGeometry(R + 0.5, 48, (-3 * Math.PI) / 4, Math.PI / 2).rotateX(Math.PI / 2).translate(0, 64 - 3 - 0.05, 0);
  // unlit: it faces down, away from every light, and would go dark; the sky's top colour as the back sheet shows it
  void paperN;
  void lights;
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(b.hi), side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, m);
  mesh.raycast = () => {};
  return mesh;
}

/**
 * The seams between scenes: each scene is cut exactly at its quadrant's two edges, so a card leaning over the edge, a
 * back sheet's overlap or a water sheet reaching under the neighbour never shows: two scenes meet in one straight
 * line. The paper shader does the cut (uniforms on the scene's lights), so it costs no shader of its own.
 */
export function seamClip(root: THREE.Object3D, lights: PaperLights) {
  const q = Math.SQRT1_2;
  const local = [new THREE.Plane(new THREE.Vector3(-q, 0, -q), 0), new THREE.Plane(new THREE.Vector3(q, 0, -q), 0)];
  const plane = new THREE.Plane();
  return (cut: boolean) => {
    root.updateWorldMatrix(true, false);
    lights.seam.value.forEach((v, i) => {
      if (!cut) v.set(0, 0, 0, 1);
      else {
        plane.copy(local[i]).applyMatrix4(root.matrixWorld);
        v.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      }
    });
  };
}

export type BakedAssets = {
  manifest: Manifest;
  cards: THREE.Texture[];
  glows: (THREE.Texture | null)[];
  ground: THREE.Texture;
  groundGlow: THREE.Texture | null;
  paperN: THREE.Texture;
};

/** The paper's grain (a normal map), the same for every scene: baked with Moria, loaded once. */
const PAPER_GRAIN = "/paper/moria/paper-n.webp";

/** Loads a scene's bake (public/paper/<name>/). Its own loading manager: it must not hold up the loading screen. */
export function useBakedAssets(base: string) {
  const [assets, setAssets] = useState<BakedAssets | null>(null);
  useEffect(() => {
    let dead = false;
    const tl = new THREE.TextureLoader(new THREE.LoadingManager());
    const tex = (name: string, srgb = true) =>
      tl.loadAsync(name.startsWith("/") ? name : base + name).then((t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = 4;
        return t;
      });
    (async () => {
      const manifest = (await (await fetch(base + "manifest.json")).json()) as Manifest;
      const pages = Array.from({ length: manifest.pages }, (_, k) => k);
      const [cards, glows, ground, groundGlow, paperN] = await Promise.all([
        Promise.all(pages.map((k) => tex(`cards${k}.webp`))),
        Promise.all(pages.map((k) => (manifest[`glow${k}`] ? tex(`glow${k}.webp`) : Promise.resolve(null)))),
        tex("ground.webp"),
        manifest.groundGlow === false ? Promise.resolve(null) : tex("ground-glow.webp"),
        tex(PAPER_GRAIN, false),
      ]);
      if (!dead) setAssets({ manifest, cards, glows, ground, groundGlow, paperN });
    })().catch((e) => console.warn(`paper: ${base} failed to load, keeping the room's own scene`, e));
    return () => {
      dead = true;
    };
  }, [base]);
  return assets;
}

/** The card materials, one per atlas page, and their shadow casters. */
export function cardMaterials(a: BakedAssets, lights: PaperLights, anim: PaperAnim, emissiveIntensity = 1.5) {
  const mats = a.cards.map((map, k) =>
    paperMaterial({
      map,
      emissiveMap: a.glows[k],
      emissive: a.glows[k] ? "#ffffff" : undefined,
      emissiveIntensity,
      vertexColors: true,
      alphaTest: 0.5,
      hinged: true,
      flicker: !!a.glows[k],
      lights,
      anim,
    }),
  );
  const depth = a.cards.map((map) => paperDepthMaterial({ map, alphaTest: 0.5, anim }));
  return { mats, depth };
}

/** One or more cards as their own mesh (moving parts): geometry per page with the shared materials. */
export function partMesh(manifest: Manifest, mats: THREE.Material[], depth: THREE.Material[], cards: [string, CardPlacement][]) {
  const b = new CardBatch(manifest);
  for (const [id, o] of cards) if (b.has(id)) b.add(id, o);
  const g = new THREE.Group();
  b.build().forEach((geo, k) => {
    if (!geo.attributes.position.count) return;
    const m = new THREE.Mesh(geo, mats[k]);
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = depth[k];
    g.add(m);
  });
  return g;
}

export type Backdrop = {
  radius: number;
  /** colour at the foot of the sheet and at its top */
  lo: THREE.ColorRepresentation;
  hi: THREE.ColorRepresentation;
  /** height (diorama units) over which lo turns into hi */
  span?: number;
  /** pushed this much further out: two scenes' sheets overlap a little past their seam, and must not z-fight there */
  inset?: number;
};

/** A curved sheet of stock round the back of the quadrant (cylinder angles run from +z toward +x). */
export function backdrop(paperN: THREE.Texture, b: Backdrop, lights: PaperLights, start = (3 * Math.PI) / 4 - 0.06, length = Math.PI / 2 + 0.12) {
  const h = 64, R = b.radius + 0.5 + (b.inset ?? 0), span = b.span ?? 34;
  const g = new THREE.CylinderGeometry(R, R, h, Math.ceil(length * 40), 8, true, start, length);
  g.translate(0, h / 2 - 3, 0);
  const lo = new THREE.Color(b.lo), hi = new THREE.Color(b.hi), c = new THREE.Color();
  const p = g.attributes.position;
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) + 3) / span));
    c.copy(lo).lerp(hi, Math.pow(t, 0.7)).toArray(col, i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const m = paperMaterial({ vertexColors: true, normalMap: paperN, normalScale: 0.6, lights });
  m.side = THREE.BackSide;
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.raycast = () => {};
  return mesh;
}

/**
 * All the way into a scene: the room's own pieces are put away (the scenes next door stay: the camera glides on into
 * them). Each scene keeps one of these.
 */
export function makePutAway() {
  let away = false;
  return (on: boolean) => {
    if (on === away) return;
    away = on;
    for (const o of sceneState.roomOthers) o.layers.set(on ? 31 : 0);
  };
}

// ---- the signs a visitor clicks: a glow behind each board, and motes drifting round it ---------------------------
let glowTex: THREE.Texture | null = null;
/** A soft round glow (a small gradient made once, here: no download). */
function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.35, "rgba(255,255,255,0.55)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

/**
 * Makes a clickable board stand out from the scene round it: a warm glow on the card behind it, breathing slowly,
 * and a few motes of light drifting about it. Added to the board itself (it swings with it); call update(t) each
 * frame. The board's own extent (its local box) places and sizes both.
 */
export function signGlow(board: THREE.Object3D, { color = "#ffd890", strength = 0.55, motes = 7 } = {}) {
  board.updateMatrixWorld(true);
  const inv = board.matrixWorld.clone().invert();
  const box = new THREE.Box3();
  board.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.computeBoundingBox();
    box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld).applyMatrix4(inv));
  });
  const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  // (the board's art hangs from its ropes: the plank is the lower part of the box)
  mid.y = box.min.y + size.y * 0.32;
  const tex = glowTexture();
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(size.x * 1.3, size.y * 0.62),
    new THREE.MeshBasicMaterial({ map: tex, color, transparent: true, opacity: strength, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  halo.position.set(mid.x, mid.y, box.min.z - 0.12);
  halo.renderOrder = 1;
  halo.raycast = () => {};
  board.add(halo);
  // motes: points drifting on slow loops about the plank
  const n = motes, pos = new Float32Array(n * 3), seed = Array.from({ length: n }, (_, i) => [Math.sin(i * 12.9898) * 43758.5453 % 1, Math.sin(i * 78.233) * 12345.678 % 1].map(Math.abs));
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const dots = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ map: tex, color, size: Math.max(size.x, size.y) * 0.07, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  );
  dots.frustumCulled = false;
  dots.raycast = () => {};
  board.add(dots);
  return {
    update(t: number) {
      (halo.material as THREE.MeshBasicMaterial).opacity = strength * (0.75 + 0.25 * Math.sin(t * 1.7));
      for (let i = 0; i < n; i++) {
        const [a, b] = seed[i], ph = t * (0.25 + a * 0.3) + b * 6.28;
        pos[i * 3] = mid.x + Math.cos(ph) * size.x * (0.45 + a * 0.2);
        pos[i * 3 + 1] = mid.y + Math.sin(ph * 1.3 + a * 4) * size.y * 0.3 + Math.sin(t * 0.7 + i) * 0.3;
        pos[i * 3 + 2] = mid.z + 0.4 + Math.sin(ph) * 0.6;
      }
      geo.attributes.position.needsUpdate = true;
      // twinkle
      (dots.material as THREE.PointsMaterial).opacity = 0.65 + 0.35 * Math.sin(t * 3.1);
    },
  };
}
