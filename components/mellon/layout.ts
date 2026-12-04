// The Doors of Durin (the room's Mellon) as a paper diorama: where everything stands. Shared by the bake (which prints
// the ground round the lake) and the scene (which builds the cards here).
//
// PAPER SPEC
// BRIEF    The West-gate of Moria at night: the door shines in the cliff, its lines of moonlit silver, while the
//          Watcher's arms rise out of the dark lake in front of it and a Ringwraith rides the shore. Hushed, cold,
//          magical; the one warm note is the mushrooms' violet under the trees.
// SUBJECT  The door is the hero: on the centre line at the back, set in the cliff, raised on its steps. The lake fills
//          the middle and the east; its still water leads the eye up to the door, which it reflects. West, where you
//          arrive from the river: the shore path, the rider on it. Two old trees hung with vines either side of the
//          door, mushrooms and ferns at their feet, the Watcher's tentacles in the water east of the door.
// STOCK    cardstock; slate #3a4658, moss #2f5a55, path stone #565c6c, lake #0f1c38, ithildin #9fd4ff, violet #8a62c4
// LIGHT    key: the moon, cold #b8c8ff, from the front right, high; fill: the night sky #3a4a8a; points: the door's
//          blue-white, the mushrooms' violet; sky #28365e over ground #121826; shadows leak deep blue, never black
// LENS     the table view's; a cold blue haze off the water, a heavier vignette; the glows kept bright
// LIFE     the door's lines breathe, the tentacles sway, lily pads ride the ripples, fireflies drift, the vines swing,
//          the rider gallops the shore path and back
//
// Units and frame: as Moria's (components/moria/layout.ts): x to the right as seen from the room's centre, z toward
// the room's centre, y up; the quadrant |x| <= -z, out to the wall at r ~ 88. West (-x) is the river's side.
import { distToLine, inPoly, smoothLine, type XZ } from "@/components/moria/layout";

export { distToLine, inPoly, type XZ };
export const R_WALL = 87;

/** The lake's shore, a closed loop (clockwise seen from above, starting under the door). */
const LAKE_CTRL: XZ[] = [
  [-5, -63],
  [6, -65],
  [17, -62],
  [27, -53],
  [30, -42],
  [25, -30],
  [15, -21],
  [4, -17],
  [-5, -21],
  [-9, -31],
  [-11, -43],
  [-11, -54],
];
/** A smooth closed loop through the control points (Catmull-Rom all the way round), without a repeated point. */
function smoothLoop(ctrl: XZ[], step: number): XZ[] {
  const n = ctrl.length, out: XZ[] = [];
  for (let i = 0; i < n; i++) {
    const seg = smoothLine([ctrl[(i - 1 + n) % n], ctrl[i], ctrl[(i + 1) % n], ctrl[(i + 2) % n]], step);
    // the middle segment of the four (from ctrl[i] to ctrl[i + 1]), without its end
    const L0 = Math.ceil(Math.hypot(ctrl[i][0] - ctrl[(i - 1 + n) % n][0], ctrl[i][1] - ctrl[(i - 1 + n) % n][1]) / step);
    const L1 = Math.ceil(Math.hypot(ctrl[(i + 1) % n][0] - ctrl[i][0], ctrl[(i + 1) % n][1] - ctrl[i][1]) / step);
    out.push(...seg.slice(L0, L0 + L1));
  }
  return out;
}
export const LAKE_OUTLINE: XZ[] = smoothLoop(LAKE_CTRL, 1.2);
export const inLake = (x: number, z: number) => inPoly(LAKE_OUTLINE, x, z);
/** how far a point is from the shore line */
export const fromShore = (x: number, z: number) => distToLine(x, z, [...LAKE_OUTLINE, LAKE_OUTLINE[0]]);

/** The shore path, from the near edge (where you arrive from the river) round the lake's west side to the steps. */
export const PATH: XZ[] = smoothLine(
  [
    [-11, -15],
    [-15, -25],
    [-17, -38],
    [-17, -52],
    [-13, -63],
    [-5, -69],
    [0, -71],
  ],
  1,
);

/** The water's surface, below the shore's cut edge */
export const WATER_Y = -1.1;

export const SPOTS = {
  door: [0, -76] as XZ,
  // forward of the side crags, so neither tree's crown runs into the rock behind it
  treeW: [-19.5, -67.5] as XZ,
  treeE: [20, -67] as XZ,
  /** the Watcher: its arms out of the water east of the door, one reaching for the steps */
  arms: [
    [12, -46, 1.15, 0],
    [17, -37, 0.95, 1],
    [7.5, -55, 1.0, 1],
    [21, -50, 0.8, 0],
    [7.5, -30, 0.75, 0],
    [3, -60, 0.85, 0],
  ] as [number, number, number, number][],
};

/** Inside the quadrant with a margin. */
export function inWedge(x: number, z: number, m = 0) {
  return Math.abs(x) <= -z - m * 1.4 && Math.hypot(x, z) < R_WALL - m;
}
