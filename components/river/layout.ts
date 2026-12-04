// The river (the Argonath) as a paper diorama: where everything stands. Shared by the bake (which prints the ground
// round the river) and the scene (which builds the cards here).
//
// PAPER SPEC
// BRIEF    The Pillars of the Kings: the Anduin comes out of a gorge between two great stone kings with their hands
//          raised, and Frodo drifts toward you in his boat. Bright, open, a held breath after Moria.
// SUBJECT  The river is the leading line, from the gorge at the back (narrow, between cliffs) to the near edge (wide,
//          shallow, sand). The Argonath stand on either bank, at the gorge's mouth. West, where you arrive from
//          Moria: a beach with a moored boat, its rope and oars. Reeds and rocks along both banks, pines on the
//          slopes, clouds and birds over the gorge.
// STOCK    cardstock; sand #e6d8b8, grass #9ab65c, stone #b9b6ae, water #3f8cc4
// LIGHT    key: the sun, warm #fff0d6, from the west (the left), ~40 deg up; fill: the sky, #a8c8ff from the front;
//          sky #bcd8f2 over ground #d6c49a (sun on sand); shadows leak blue, never black
// LENS     the table view's; haze pale blue-grey, distant cliffs fade into it; the near bank's reeds blur over the edge
// LIFE     the water flows, Frodo's boat bobs, reeds sway, birds wheel over the gorge, clouds drift
//
// Units and frame: as Moria's (components/moria/layout.ts): x to the right as seen from the room's centre, z toward
// the room's centre, y up; the quadrant |x| <= -z, out to the wall at r ~ 88. West (-x) is the Moria side.
import { bandOf, distToLine, smoothLine, type XZ } from "@/components/moria/layout";

export { distToLine, type XZ };
export const R_WALL = 87;

/** The river's centre line, far (the gorge) to near, and its half-width along it. */
export const RIVER_LINE: XZ[] = [
  [-1, -90],
  [0.5, -78],
  [1.5, -66],
  [0.5, -56],
  [-2.5, -46],
  [-6, -36],
  [-7.5, -26],
  [-6, -16],
  [-3.5, -6],
];
/** t 0 = far: narrow in the gorge, a little wider between the kings, opening out toward you */
export const riverHalf = (t: number) =>
  (3.8 + 9 * Math.pow(Math.max(0, t - 0.22) / 0.78, 1.25) + Math.sin(t * 17 + 0.4) * 0.5 + Math.sin(t * 41) * 0.25) *
  (t > 0.92 ? Math.max(0.4, 1 - (t - 0.92) / 0.14) : 1);

export const RIVER_PTS = smoothLine(RIVER_LINE, 1.2);
/** The two banks (west = -x side, east = +x side), far to near. */
export const BANK_WEST: XZ[] = [], BANK_EAST: XZ[] = [];
RIVER_PTS.forEach(([x, z], i) => {
  const [ax, az] = RIVER_PTS[Math.max(0, i - 1)], [bx, bz] = RIVER_PTS[Math.min(RIVER_PTS.length - 1, i + 1)];
  const tx = bx - ax, tz = bz - az, n = Math.hypot(tx, tz) || 1, w = riverHalf(i / (RIVER_PTS.length - 1));
  const ox = (-tz / n) * w, oz = (tx / n) * w;
  const a: XZ = [x + ox, z + oz], b: XZ = [x - ox, z - oz];
  if (a[0] < b[0]) { BANK_WEST.push(a); BANK_EAST.push(b); } else { BANK_WEST.push(b); BANK_EAST.push(a); }
});
/** The river as one closed outline (west bank far->near, east bank near->far). */
export const RIVER_OUTLINE: XZ[] = [...BANK_WEST, ...BANK_EAST.slice().reverse()];
/** the wet sand along the water (for the print) */
export const SHORE = bandOf(RIVER_PTS, (t) => riverHalf(t) + 2.2);
/** the river at plan point (x, z): its half-width there and how far from its centre line */
export function riverAt(x: number, z: number) {
  let best = Infinity, bi = 0;
  RIVER_PTS.forEach(([px, pz], i) => {
    const d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bi = i; }
  });
  return { d: distToLine(x, z, RIVER_PTS), half: riverHalf(bi / (RIVER_PTS.length - 1)), i: bi };
}

/** The water's surface, below the banks' cut edge */
export const WATER_Y = -1.1;

export const SPOTS = {
  elder: [-14, -52] as XZ, // the west king (the Moria side)
  younger: [13.5, -54] as XZ,
  /** Frodo's boat: on the river, mid-way */
  frodo: 0.62, // t along the river
  /** the beach where you arrive: the moored boat, its rope and oars */
  boat: [-20, -30] as XZ,
  rope: [-25, -26] as XZ,
  oars: [-26, -33] as XZ,
  /** the Contact signpost on the east bank, across from the landing */
  contact: [5.5, -30] as XZ,
};

/** Inside the quadrant with a margin. */
export function inWedge(x: number, z: number, m = 0) {
  return Math.abs(x) <= -z - m * 1.4 && Math.hypot(x, z) < R_WALL - m;
}
