// Moria, the Bridge of Khazad-dum, as a paper diorama: where everything stands. Shared by the bake (which prints the
// ground around this chasm and path) and the scene (which builds the cards here).
//
// PAPER SPEC
// BRIEF    The Bridge of Khazad-dum: Gandalf on the slender bridge facing the Balrog risen out of the fire of the
//          chasm. Dark, hot, heroic. The existing art of Gandalf and the Balrog (the user's own) as laminated cutouts.
// SUBJECT  A dark dwarf-hall floor split by a glowing chasm (the leading line, far to near), one arched stone bridge
//          across it, the Balrog at its west end in fire, Gandalf mid-span with his staff's cold light. Behind: rows
//          of carved pillars going into the dark. East: the way out, a cold blue glow of the gate.
// STOCK    cardstock; slate-violet ground, warm umber rock, cream for the sign and the bridge's lit faces
// PALETTE  ground #2e2a36 / #3d3846; flagstones #4a4452; pillars #6b6474; rock #5b4a46; fire #ff6a1f #ffa040 #ffd27a;
//          staff #cfe8ff; ink #1d1220; shadow leak #3a2a66 (indigo, never black); haze #1e1830
// LIGHT    key: the fire, #ff9250, from the west (the Balrog's side), ~32 deg up, a little toward the camera;
//          fill #5a5fb0 frontal at ~0.3; sky #3a3a78 over ground #7a2a10 (fire bounce); practical: chasm glow x2,
//          the staff (cool), a brazier, the gate (cool)
// LENS     fov 28 (16:10), pitch 44, sharp band ~0.3 of the frame; big blurred rocks over the bottom edge
// LIFE     embers rising from the chasm, dust motes, the Balrog's flames and whip, the sign swinging
//
// Units: the kit's (Gandalf 3.6 tall). Local frame: x to the right as seen from the room's centre, z toward the room's
// centre (the camera), y up. The diorama fills the Moria quadrant: |x| <= -z, out to the wall at r ~ 88.
export const R_WALL = 87;

export type XZ = [number, number];

/** The chasm's centre line, far (the back wall) to near (the room's centre), and its half-width along it. */
export const CHASM_LINE: XZ[] = [
  [8.5, -86],
  [7, -78],
  [3.5, -64],
  [1.5, -52],
  [0.5, -44],
  [-1, -34],
  [-4.5, -24],
  [-6, -14],
  [-5.5, -6],
];
/** half-width along the line (t 0 = far): ~5 wide, wobbling, rounded off at the wall and narrowing to a crack near */
export const chasmHalf = (t: number) =>
  (5.2 + Math.sin(t * 9.1 + 0.6) * 0.9 + Math.sin(t * 23 + 1.3) * 0.45) *
  Math.min(1, Math.sqrt(Math.max(0, t) / 0.03) * 0.6 + 0.4) *
  (t > 0.7 ? Math.max(0.08, 1 - (t - 0.7) / 0.3) : 1);

/** Catmull-Rom through control points: a smooth polyline of ~`step` spacing. */
export function smoothLine(ctrl: XZ[], step = 0.8): XZ[] {
  const out: XZ[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(ctrl[ctrl.length - 1]);
  return out;
}

/** A band around a polyline: [left side..., right side reversed...]. half(t), t in 0..1 along it. */
export function bandOf(pts: XZ[], half: (t: number) => number): XZ[] {
  const L: XZ[] = [], R: XZ[] = [];
  pts.forEach(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)], [bx, bz] = pts[Math.min(pts.length - 1, i + 1)];
    const tx = bx - ax, tz = bz - az, n = Math.hypot(tx, tz) || 1, w = half(i / Math.max(1, pts.length - 1));
    L.push([x - (tz / n) * w, z + (tx / n) * w]);
    R.push([x + (tz / n) * w, z - (tx / n) * w]);
  });
  return [...L, ...R.reverse()];
}

export const CHASM_PTS = smoothLine(CHASM_LINE, 1.2);
/** The chasm's two lips (west = -x side, east = +x side), far to near. */
export const CHASM_WEST: XZ[] = [], CHASM_EAST: XZ[] = [];
CHASM_PTS.forEach(([x, z], i) => {
  const [ax, az] = CHASM_PTS[Math.max(0, i - 1)], [bx, bz] = CHASM_PTS[Math.min(CHASM_PTS.length - 1, i + 1)];
  const tx = bx - ax, tz = bz - az, n = Math.hypot(tx, tz) || 1, w = chasmHalf(i / (CHASM_PTS.length - 1));
  // walking far -> near is +z: the left hand (-x) is (tz, -tx)/n... the west lip is the one with smaller x
  const ox = (-tz / n) * w, oz = (tx / n) * w;
  const a: XZ = [x + ox, z + oz], b: XZ = [x - ox, z - oz];
  if (a[0] < b[0]) { CHASM_WEST.push(a); CHASM_EAST.push(b); } else { CHASM_WEST.push(b); CHASM_EAST.push(a); }
});
/** The chasm as one closed outline (west lip far->near, east lip near->far). */
export const CHASM_OUTLINE: XZ[] = [...CHASM_WEST, ...CHASM_EAST.slice().reverse()];

export function distToLine(x: number, z: number, pts: XZ[]) {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2));
    d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t));
  }
  return d;
}

export function inPoly(poly: XZ[], x: number, z: number) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}

/** The bridge: its centre, its yaw (0 = along +x), span and deck width; the deck rises `rise` at the crown. */
export const BRIDGE = { x: 0.6, z: -44, yaw: -0.06, span: 21, width: 1.5, rise: 1.6 };
export const bridgeY = (u: number) => BRIDGE.rise * (1 - (2 * u - 1) ** 2); // u 0..1 along the span
export function bridgeAt(u: number): [number, number, number] {
  const c = Math.cos(BRIDGE.yaw), s = Math.sin(BRIDGE.yaw), d = (u - 0.5) * BRIDGE.span;
  return [BRIDGE.x + c * d, bridgeY(u), BRIDGE.z - s * d];
}

/** The worn path: from the near west (where you come in) through the hall to the bridge, and from it to the gate. */
export const PATH_WEST: XZ[] = smoothLine([[-31, -31.5], [-25, -35], [-18, -40.5], [-11, -44.6]], 1);
// (the last stretch comes straight at the gate, square to its face, and ends at its foot)
export const PATH_EAST: XZ[] = smoothLine([[11.4, -45.4], [18, -47], [26, -52], [31.3, -61.5], [33.9, -68.3], [35.6, -72.6]], 1);

export const SPOTS = {
  balrog: [-14.5, -45.5] as XZ,
  gandalf: 0.6, // u along the bridge
  sign: [-22.5, -31] as XZ,
  gate: [36, -74] as XZ,
  brazier: [-25, -44] as XZ,
};

/** Inside the diorama's quadrant (with a margin), and away from the chasm, the bridge's ends and the paths. */
export function inWedge(x: number, z: number, m = 0) {
  const r = Math.hypot(x, z);
  return Math.abs(x) <= -z - m * 1.4 && r < R_WALL - m;
}
