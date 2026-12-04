// The Shire (Bag End) as a paper diorama: where everything stands. Shared by the bake (which prints the ground and
// the path) and the scene (which builds the cards here). It is the first thing a visitor sees.
//
// PAPER SPEC
// BRIEF    Bag End on a summer morning: the round green door in its hill, smoke from the chimney, washing on the line,
//          Frodo on the path, and the signpost by the gate pointing to About and Projects. Warm, cosy, inviting: the
//          start of the journey.
// SUBJECT  The hill with Bag End is the hero, at the back on the centre line; the stepping-stone path winds up to its
//          door from the near edge (the leading line). The signpost stands by the path at the front (the two boards
//          are what a visitor clicks), Frodo on the path across from it. The garden round the door: fence and gate,
//          mailbox, lamp, the cart with its pumpkin, the washing line, flowers and mushrooms; the big tree east of the
//          hill. Behind: the green downs with more smials, clouds.
// STOCK    cardstock; grass #8fb84a, deep grass #6e9a36, earth #9a7650, wood #8a5a34, sky #9cc8ee
// LIGHT    key: the morning sun, warm #fff0d0, from the front left, ~45 deg; fill: the sky #b8d0ff from the front;
//          sky #c8e0ff over ground #a8b860; shadows leak blue-green, never black
// LENS     the table view's; a light warm haze toward the downs; the near flowers blur over the edge
// LIFE     chimney smoke rises, the washing and the flowers sway, butterflies, birds hop on the fence, the boards swing
//
// Units and frame: as Moria's (components/moria/layout.ts): x to the right as seen from the room's centre, z toward
// the room's centre, y up; the quadrant |x| <= -z, out to the wall at r ~ 88. East (+x) is Moria's side.
import { distToLine, smoothLine, type XZ } from "@/components/moria/layout";

export { distToLine, type XZ };
export const R_WALL = 87;

/** The stepping-stone path, near edge to Bag End's door. */
export const PATH: XZ[] = smoothLine(
  [
    [2, -13],
    [3.5, -22],
    [1, -31],
    [-3, -40],
    [-2, -49],
    [-3.5, -58],
    [-4.5, -63],
  ],
  1,
);

export const SPOTS = {
  /** Bag End: the hill card's foot (the door is at its middle) */
  house: [0, -64] as XZ,
  hill: [0, -73] as XZ,
  chimney: [10, -68] as XZ,
  tree: [25, -62] as XZ,
  /** the signpost by the path (About on its left arm, Projects on its right) */
  sign: [6.5, -33] as XZ,
  frodo: [-3.8, -35] as XZ,
  gate: [-1.5, -47] as XZ,
  mail: [5, -46.5] as XZ,
  lamp: [-8, -46] as XZ,
  cart: [14, -55] as XZ,
  clothes: [-19, -58] as XZ,
  /** the Party Tree, out on the west field */
  party: [-33, -66] as XZ,
  /** a neighbour's hobbit-hole out on the east meadow, and the bench by Bag End's door */
  neighbour: [36, -66] as XZ,
  bench: [-8.5, -59] as XZ,
};

/** the garden fence: two runs either side of the gate (x from, x to, z) */
export const FENCE: [number, number, number][] = [
  [-22, -6, -47],
  [3, 20, -47.5],
];

/** Inside the quadrant with a margin. */
export function inWedge(x: number, z: number, m = 0) {
  return Math.abs(x) <= -z - m * 1.4 && Math.hypot(x, z) < R_WALL - m;
}
