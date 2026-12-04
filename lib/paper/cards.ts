// Cards at run time: every baked print becomes a die-cut card with thickness (front = the print, sides = the card's
// cut edge colour, back = plain stock), and a whole diorama's cards merge into one mesh per atlas page, each vertex
// carrying its card's hinge so the pop-up and the sway run on the GPU (see look.ts).
// The kit's makeCard / crossCard / edgeColorFor, rewritten for baked atlases and merging.
import * as THREE from "three";

export type CardDef = {
  page: number;
  rect: [number, number, number, number];
  box: [number, number, number, number];
  pts: [number, number][];
  mean: string;
  fold: "bottom" | "top" | "none";
  alpha: boolean;
  glow: boolean;
};
export type Manifest = {
  page: number;
  glowDiv: number;
  pages: number;
  cards: Record<string, CardDef>;
  [k: string]: unknown;
};

/** The card's cut edge: a darker, warmer tone of its print (the kit's edgeColorFor). */
export function edgeColor(mean: string) {
  const c = new THREE.Color(mean);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 0.9 + 0.05), Math.max(0.08, hsl.l * 0.62));
}
const BACK = new THREE.Color("#8a7868"); // the print seen through the stock
const WHITE = new THREE.Color(1, 1, 1);

export type CardPlacement = {
  /** card origin: the middle of its fold line */
  position: THREE.Vector3Like;
  /** rotation about y (0 = facing +z) */
  yaw?: number;
  /** lean back (+) or forward (-) about the card's own x, after yaw */
  tilt?: number;
  /** roll about the card's normal */
  roll?: number;
  scale?: number;
  /** mirror the print left-right */
  flip?: boolean;
  /** lie flat on the page, face up (ground pieces); the card's +y becomes -z */
  flat?: boolean;
  thickness?: number;
  /** pop-up delay (s); null = always standing (no hinge) */
  pop?: number | null;
  /** sway amplitude (rad) about the fold line */
  sway?: number;
  /** half of a slotted cross: +1 */
  slot?: number;
  /** the hinge's own yaw (a cross's halves fold with the main card) */
  hingeYaw?: number;
  /** an explicit orientation (overrides yaw / tilt / roll / flat) */
  quaternion?: THREE.Quaternion;
  /** tint the print (multiply) */
  tint?: THREE.ColorRepresentation;
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();
const _n = new THREE.Matrix3();

class PageBuilder {
  pos: number[] = [];
  nrm: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  hinge: number[] = [];
  anim: number[] = [];
  idx: number[] = [];
  get count() {
    return this.pos.length / 3;
  }
}

/** Builds merged card meshes from the manifest. add() as many cards as you like, then build(). */
export class CardBatch {
  pages: PageBuilder[];
  white: [number, number][];
  pageH: number[];
  private triCache = new Map<string, number[]>();
  constructor(public manifest: Manifest) {
    this.pages = Array.from({ length: manifest.pages }, () => new PageBuilder());
    this.white = Array.from({ length: manifest.pages }, (_, k) => manifest[`white${k}`] as [number, number]);
    this.pageH = Array.from({ length: manifest.pages }, (_, k) => manifest[`pageH${k}`] as number);
  }

  has(id: string) {
    return !!this.manifest.cards[id];
  }

  private tris(id: string, pts: [number, number][]) {
    let t = this.triCache.get(id);
    if (!t) {
      const v = pts.map(([x, y]) => new THREE.Vector2(x, y));
      t = THREE.ShapeUtils.triangulateShape(v, []).flat();
      this.triCache.set(id, t);
    }
    return t;
  }

  /** The card's local -> diorama matrix and its hinge (pivot, yaw). */
  static matrixOf(o: CardPlacement, out = new THREE.Matrix4()) {
    const s = o.scale ?? 1;
    _e.set(0, 0, 0, "YXZ");
    if (o.flat) _e.set(-Math.PI / 2, o.yaw ?? 0, o.roll ?? 0, "YXZ");
    else _e.set(-(o.tilt ?? 0), o.yaw ?? 0, o.roll ?? 0, "YXZ");
    if (o.quaternion) _q.copy(o.quaternion);
    else _q.setFromEuler(_e);
    _s.set(o.flip ? -s : s, s, s);
    return out.compose(_p.copy(o.position as THREE.Vector3), _q, _s);
  }

  /** Add one card; returns the page it went to. */
  add(id: string, o: CardPlacement) {
    const d = this.manifest.cards[id];
    if (!d) throw new Error(`paper: no card "${id}" in the bake`);
    const P = this.pages[d.page];
    const M = CardBatch.matrixOf(o, _m);
    _n.getNormalMatrix(M);
    const t = (o.thickness ?? 0.06) / (o.scale ?? 1);
    const [x0, y0, x1, y1] = d.box;
    const [rx, ry, rw, rh] = d.rect;
    const W = this.manifest.page;
    const H = this.pageH[d.page];
    const [wx, wy] = this.white[d.page];
    const wu = wx / W;
    const wv = 1 - wy / H;
    const tint = o.tint ? new THREE.Color(o.tint) : WHITE;
    const side = edgeColor(d.mean).multiply(tint);
    const back = BACK.clone().lerp(WHITE, 0.15).multiply(tint);
    const hingeYaw = o.hingeYaw ?? o.yaw ?? 0;
    const pop = o.pop === undefined || o.pop === null || o.flat ? -1000 : o.pop;
    const anim = [pop, o.sway ?? 0, Math.random() * 6.28, o.slot ?? 0];
    const pv = _p.copy(o.position as THREE.Vector3);
    const hinge = [pv.x, pv.y, pv.z, hingeYaw];
    const pts = d.pts;
    const tri = this.tris(id, pts);

    const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, c: THREE.Color) => {
      _v.set(x, y, z).applyMatrix4(M);
      P.pos.push(_v.x, _v.y, _v.z);
      _v.set(nx, ny, nz).applyMatrix3(_n).normalize();
      P.nrm.push(_v.x, _v.y, _v.z);
      P.uv.push(u, v);
      P.col.push(c.r, c.g, c.b);
      P.hinge.push(...hinge);
      P.anim.push(...anim);
    };
    const uvOf = (x: number, y: number): [number, number] => [
      (rx + ((x - x0) / (x1 - x0)) * rw) / W,
      1 - (ry + ((y1 - y) / (y1 - y0)) * rh) / H,
    ];
    // every triangle faces the way its normal says (mirrored cards, either winding of the outline)
    const tri3 = (a: number, b: number, c: number) => {
      const A = a * 3, B = b * 3, C = c * 3, q = P.pos, n = P.nrm;
      const ux = q[B] - q[A], uy = q[B + 1] - q[A + 1], uz = q[B + 2] - q[A + 2];
      const vx = q[C] - q[A], vy = q[C + 1] - q[A + 1], vz = q[C + 2] - q[A + 2];
      const d = (uy * vz - uz * vy) * n[A] + (uz * vx - ux * vz) * n[A + 1] + (ux * vy - uy * vx) * n[A + 2];
      if (d >= 0) P.idx.push(a, b, c);
      else P.idx.push(a, c, b);
    };
    const zF = t / 2;
    // front
    let base = P.count;
    for (const [x, y] of pts) {
      const [u, v] = uvOf(x, y);
      vert(x, y, zF, 0, 0, 1, u, v, tint);
    }
    for (let i = 0; i < tri.length; i += 3) tri3(base + tri[i], base + tri[i + 1], base + tri[i + 2]);
    // back: the print again, in the shade of the stock (a bare slab of kraft reads as a hole in the picture)
    base = P.count;
    for (const [x, y] of pts) {
      const [u, v] = uvOf(x, y);
      vert(x, y, -zF, 0, 0, -1, u, v, back);
    }
    for (let i = 0; i < tri.length; i += 3) tri3(base + tri[i], base + tri[i + 1], base + tri[i + 2]);
    // the cut edge all round (flat-shaded quads)
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      area += ax * by - bx * ay;
    }
    const ccw = area > 0;
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      const L = Math.hypot(bx - ax, by - ay);
      if (L < 1e-6) continue;
      let nx = (by - ay) / L, ny = -(bx - ax) / L;
      if (!ccw) { nx = -nx; ny = -ny; }
      base = P.count;
      vert(ax, ay, zF, nx, ny, 0, wu, wv, side);
      vert(bx, by, zF, nx, ny, 0, wu, wv, side);
      vert(bx, by, -zF, nx, ny, 0, wu, wv, side);
      vert(ax, ay, -zF, nx, ny, 0, wu, wv, side);
      tri3(base, base + 1, base + 2);
      tri3(base, base + 2, base + 3);
    }
    return d.page;
  }

  /** A slotted cross (pillars, crystals): the card and a second one at 90 deg, halves that open as it rises. */
  addCross(id: string, o: CardPlacement, id2 = id) {
    this.add(id, o);
    this.add(id2, { ...o, yaw: (o.yaw ?? 0) + Math.PI / 2, hingeYaw: o.yaw ?? 0, slot: 1 });
  }

  build() {
    return this.pages.map((P) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P.pos, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(P.nrm, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(P.uv, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(P.col, 3));
      g.setAttribute("aHinge", new THREE.Float32BufferAttribute(P.hinge, 4));
      g.setAttribute("aAnim", new THREE.Float32BufferAttribute(P.anim, 4));
      g.setIndex(P.count > 65535 ? new THREE.Uint32BufferAttribute(P.idx, 1) : new THREE.Uint16BufferAttribute(P.idx, 1));
      g.computeBoundingSphere();
      g.computeBoundingBox();
      return g;
    });
  }
}
