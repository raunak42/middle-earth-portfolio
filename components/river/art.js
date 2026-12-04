// The river's prints: every card's cut outline and its layered print, the printed ground and the water. BAKE TIME
// ONLY: run by app/dev/paper-bake?scene=river (scripts/bake-paper.mjs) into public/paper/river/. Visitors load the
// baked atlases, never this. The room's own drawings (the kings, the cliffs, the boats, reeds, clouds, birds) are laid
// on paper as cutouts; the rest is printed with the papercraft kit (lib/papercraft/paperkit-2d.js, MIT).
import * as P2 from "@/lib/papercraft/paperkit-2d.js";
import { cropAlpha, drawArt, finish, mound, paintArt, paintSignpost, peak, signPostShape, traceArt } from "@/components/moria/art.js";
import { BANK_EAST, BANK_WEST, R_WALL, RIVER_PTS, SHORE, SPOTS, distToLine, riverHalf } from "./layout";

export { drawArt };
const { shade, mix, rgba } = P2;

export const C = {
  sand: "#e6d8b8", sandD: "#cdbb94", sandW: "#c2ad86", grass: "#9ab65c", grassD: "#7c9a46", grassL: "#b8cf78",
  pine: "#3f6a3a", pineD: "#2b4c2c", pineL: "#5f8c4c", trunk: "#6a4a30",
  stone: "#b9b6ae", stoneD: "#8e8b84", stoneL: "#d8d5cc",
  water: "#3f8cc4", waterD: "#2c6a9e", waterL: "#8cc6e6", foam: "#e8f4fa",
};

// ---- shapes and paints --------------------------------------------------------------------------------------------
/** A pine: three or four tiers of jagged green, a stub of trunk. */
function pineShape(r, w, h, tiers = 4) {
  const pts = [[-w * 0.06, 0], [w * 0.06, 0], [w * 0.06, h * 0.12]];
  const right = [], left = [];
  for (let i = 0; i < tiers; i++) {
    const y0 = h * (0.12 + (i / tiers) * 0.8), y1 = h * (0.12 + ((i + 1) / tiers) * 0.8 + 0.06);
    const hw = (w / 2) * (1 - (i / tiers) * 0.7) * (0.92 + r() * 0.12);
    right.push([hw, y0], [hw * 0.42, y0 + (y1 - y0) * 0.35]);
    left.unshift([-hw * 0.42, y0 + (y1 - y0) * 0.35], [-hw, y0]);
  }
  return [...pts, ...right, [0, h], ...left, [-w * 0.06, h * 0.12]];
}
function paintPine() {
  return (P) => {
    const { box } = P;
    P.gradient(C.pineL, C.pineD, -0.6); P.felt(1);
    P.layer((g) => { g.fillRect(box.x0 + box.w * 0.52, box.y0 - 1, box.w, box.h + 2); }, shade(C.pineD, -0.1), { lip: 0, shadow: 0.4, shade: 0.3 });
    P.layer((g) => { g.fillRect(-box.w * 0.08, box.y0 - 1, box.w * 0.16, box.h * 0.14); }, C.trunk, { lip: 0.3, shadow: 0.4, shade: 0.2 });
    P.marks("tick", { color: shade(C.pineD, -0.3), alpha: 0.35, size: 0.05, angle: 0.3 });
    finish(P, { contact: 0.12, height: 0.4, rim: 1, width: 0.05 });
  };
}
function paintBush(base) {
  return (P) => {
    P.gradient(shade(base, 0.2), shade(base, -0.2), -0.7); P.felt(1);
    P.marks("leaf", { color: shade(base, -0.35), alpha: 0.45, size: 0.06, density: 0.8 });
    P.marks("dot", { color: shade(base, 0.45), alpha: 0.35, size: 0.03, density: 0.4 });
    P.innerShade(shade(base, -0.6), { alpha: 0.3, blurPx: 8 });
    finish(P, { contact: 0.14, height: 0.3, rim: 1, width: 0.05 });
  };
}
/** Grass tufts: a row of thin blades. */
function tuftShape(r, w, h) {
  const pts = [[w / 2, 0]], n = 7;
  for (let i = n; i >= 0; i--) {
    const x = -w / 2 + (i / n) * w;
    pts.push([x + w * 0.04, h * (0.45 + r() * 0.55)], [x - w * 0.03, h * 0.12]);
  }
  pts.push([-w / 2, 0]);
  return pts;
}
/** The stone base the kings stand on: a stepped block. */
function plinthShape(w, h) {
  return [[-w / 2, 0], [w / 2, 0], [w / 2, h * 0.3], [w * 0.42, h * 0.3], [w * 0.42, h], [-w * 0.42, h], [-w * 0.42, h * 0.3], [-w / 2, h * 0.3]];
}
function paintPlinth() {
  return (P) => {
    const { box } = P;
    P.gradient(C.stoneL, C.stoneD, -0.6); P.felt(0.9);
    P.marks("brick", { color: shade(C.stone, -0.45), alpha: 0.35, size: 0.12 });
    P.layer((g) => { g.fillRect(box.x0 + box.w * 0.62, box.y0 - 1, box.w, box.h + 2); }, shade(C.stone, -0.25), { lip: 0, shadow: 0.3, shade: 0.2 });
    finish(P, { contact: 0.18, height: 0.6, rim: 1, width: 0.06 });
  };
}
function paintPebble(base) {
  return (P) => {
    P.gradient(shade(base, 0.25), shade(base, -0.2), -0.7); P.felt(0.8);
    P.innerShade(shade(base, -0.6), { alpha: 0.35, blurPx: 6 });
    finish(P, { contact: 0.14, height: 0.25, rim: 1, width: 0.05 });
  };
}

/** A tree with a round crown (autumn colours on the banks): a short trunk and a lumpy crown of leaves. */
function crownTreeShape(r, w, h) {
  const crown = P2.shape.radial(r, { cx: 0, cy: h * 0.64, rx: w / 2, ry: h * 0.34, lobes: 9, depth: 0.1 });
  return P2.fromDrawing((g) => {
    g.beginPath(); crown.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
    g.fillRect(-w * 0.05, 0, w * 0.1, h * 0.5);
    g.beginPath(); g.moveTo(0, h * 0.3); g.lineTo(w * 0.2, h * 0.5); g.lineTo(w * 0.16, h * 0.53); g.lineTo(0, h * 0.38); g.fill();
  }, { w: w * 1.1, h: h * 1.05, res: 60, name: "crownTree" });
}
function paintCrownTree(base) {
  return (P) => {
    const { box } = P;
    P.gradient(shade(base, 0.25), shade(base, -0.2), -0.7); P.felt(1);
    P.layer((g) => { g.fillRect(-box.w * 0.05, box.y0 - 1, box.w * 0.1, box.h * 0.42); g.beginPath(); g.moveTo(0, box.h * 0.3); g.lineTo(box.w * 0.2, box.h * 0.5); g.lineTo(box.w * 0.16, box.h * 0.53); g.lineTo(0, box.h * 0.38); g.fill(); }, C.trunk, { lip: 0.3, shadow: 0.5, shade: 0.2 });
    P.marks("leaf", { color: shade(base, -0.3), alpha: 0.5, size: 0.06, density: 0.7, region: { ...box, y0: box.y0 + box.h * 0.4 } });
    P.marks("leaf", { color: shade(base, 0.35), alpha: 0.4, size: 0.05, density: 0.5, region: { ...box, y0: box.y0 + box.h * 0.45 } });
    P.innerShade(shade(base, -0.6), { alpha: 0.3, blurPx: 10 });
    finish(P, { contact: 0.12, height: 0.5, width: 0.05 });
  };
}
/** A birch: a slim pale trunk with dark marks, a narrow airy crown. */
function birchShape(r, w, h) {
  const crown = P2.shape.radial(r, { cx: 0, cy: h * 0.62, rx: w * 0.42, ry: h * 0.36, lobes: 11, depth: 0.14 });
  return P2.fromDrawing((g) => {
    g.beginPath(); crown.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
    g.fillRect(-w * 0.04, 0, w * 0.08, h * 0.6);
  }, { w: w * 1.1, h: h * 1.05, res: 60, name: "birch" });
}
function paintBirch(base) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.25), shade(base, -0.15), -0.7); P.felt(1);
    P.layer((g) => { g.fillRect(-box.w * 0.04, box.y0 - 1, box.w * 0.08, box.h * 0.55); }, "#ece6da", { lip: 0.4, shadow: 0.6, shade: 0.3 });
    P.draw((g) => { g.fillStyle = "#3a332c"; for (let i = 0; i < 9; i++) g.fillRect(-box.w * 0.04 + (r() < 0.5 ? 0 : box.w * 0.03), box.y0 + box.h * (0.05 + r() * 0.45), box.w * (0.03 + r() * 0.03), box.h * 0.012); });
    P.marks("leaf", { color: shade(base, -0.3), alpha: 0.45, size: 0.06, density: 0.6, region: { ...box, y0: box.y0 + box.h * 0.35 } });
    P.marks("dot", { color: shade(base, 0.45), alpha: 0.4, size: 0.03, density: 0.5, region: { ...box, y0: box.y0 + box.h * 0.35 } });
    finish(P, { contact: 0.1, height: 0.4, width: 0.05 });
  };
}
/** Foxgloves: three spikes of bells on a leafy base. */
function foxgloveShape(r, w, h) {
  return P2.fromDrawing((g) => {
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * w * 0.3, top = h * (0.75 + r() * 0.25);
      g.fillRect(x - w * 0.03, 0, w * 0.06, top);
      for (let k = 0; k < 7; k++) { const y = top * (0.35 + k * 0.09); g.beginPath(); g.ellipse(x + (k % 2 ? w * 0.06 : -w * 0.06), y, w * 0.09, h * 0.05, 0, 0, Math.PI * 2); g.fill(); }
    }
    g.beginPath(); g.ellipse(0, h * 0.1, w * 0.5, h * 0.1, 0, 0, Math.PI * 2); g.fill();
  }, { w: w * 1.4, h: h * 1.2, res: 70, name: "foxglove" });
}
function paintFoxglove(base) {
  return (P) => {
    const { box } = P;
    P.gradient(shade(base, 0.2), shade(base, -0.15), -0.6); P.felt(0.9);
    P.layer((g) => { g.beginPath(); g.ellipse(0, box.h * 0.08, box.w * 0.48, box.h * 0.1, 0, 0, Math.PI * 2); g.fill(); }, C.grassD, { lip: 0.6, shadow: 0.5, shade: 0.2 });
    P.marks("dot", { color: "#fbeef6", alpha: 0.7, size: 0.04, density: 0.8, region: { ...box, y0: box.y0 + box.h * 0.3 } });
    finish(P, { contact: 0.1, height: 0.3, width: 0.04 });
  };
}
/** A grey heron standing in the shallows. */
function heronShape() {
  return P2.fromDrawing((g) => {
    g.beginPath(); g.ellipse(0, 2.1, 0.75, 0.42, -0.35, 0, Math.PI * 2); g.fill(); // body
    g.beginPath(); g.moveTo(0.4, 2.3); g.quadraticCurveTo(0.95, 2.6, 0.55, 3.0); g.quadraticCurveTo(0.25, 3.35, 0.6, 3.6); // neck
    g.lineTo(0.75, 3.62); g.quadraticCurveTo(0.45, 3.35, 0.72, 3.02); g.quadraticCurveTo(1.05, 2.55, 0.5, 2.15); g.closePath(); g.fill();
    g.beginPath(); g.ellipse(0.72, 3.66, 0.2, 0.14, 0, 0, Math.PI * 2); g.fill(); // head
    g.beginPath(); g.moveTo(0.85, 3.72); g.lineTo(1.5, 3.6); g.lineTo(0.85, 3.6); g.fill(); // beak
    g.beginPath(); g.moveTo(-0.6, 2.2); g.lineTo(-1.25, 1.85); g.lineTo(-0.55, 1.95); g.fill(); // tail
    g.fillRect(-0.1, 0, 0.07, 1.9); g.fillRect(0.12, 0, 0.07, 1.9); // legs
  }, { w: 3.2, h: 4, res: 80, name: "heron" });
}
function paintHeron() {
  return (P) => {
    P.gradient("#c8ccd2", "#8a909a", -0.6); P.felt(0.8);
    P.draw((g) => { g.fillStyle = "#2c2e34"; g.beginPath(); g.ellipse(0.66, 3.74, 0.2, 0.07, 0.3, 0, Math.PI * 2); g.fill(); g.fillRect(-0.12, 0, 0.32, 1.9); g.fillStyle = "#e4b84a"; g.beginPath(); g.moveTo(0.86, 3.7); g.lineTo(1.48, 3.6); g.lineTo(0.86, 3.62); g.fill(); });
    P.layer((g) => { g.beginPath(); g.ellipse(-0.1, 2.05, 0.6, 0.3, -0.35, 0, Math.PI * 2); g.fill(); }, "#7a808c", { lip: 0.5, shadow: 0.5, shade: 0.2 });
    finish(P, { contact: 0, width: 0.04 });
  };
}
/** A fish (it jumps), a duck (it paddles). */
function fishShape() {
  return P2.fromDrawing((g) => { g.beginPath(); g.ellipse(0, 0.3, 0.6, 0.22, 0, 0, Math.PI * 2); g.fill(); g.beginPath(); g.moveTo(-0.5, 0.3); g.lineTo(-0.95, 0.55); g.lineTo(-0.95, 0.05); g.fill(); }, { w: 2.1, h: 0.7, res: 80, name: "fish" });
}
function duckShape() {
  return P2.fromDrawing((g) => {
    g.beginPath(); g.ellipse(0, 0.35, 0.62, 0.32, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(-0.55, 0.45); g.lineTo(-0.8, 0.7); g.lineTo(-0.45, 0.6); g.fill();
    g.beginPath(); g.arc(0.45, 0.85, 0.24, 0, Math.PI * 2); g.fill(); g.fillRect(0.32, 0.4, 0.22, 0.45);
    g.beginPath(); g.moveTo(0.62, 0.86); g.lineTo(0.95, 0.8); g.lineTo(0.62, 0.74); g.fill();
  }, { w: 2, h: 1.2, res: 90, name: "duck" });
}
function paintDuck() {
  return (P) => {
    P.gradient("#b08a64", "#7a5a40", -0.6); P.felt(0.8);
    P.draw((g) => { g.fillStyle = "#2e6a4a"; g.beginPath(); g.arc(0.45, 0.85, 0.24, 0, Math.PI * 2); g.fill(); g.fillStyle = "#f2f0e8"; g.fillRect(0.3, 0.58, 0.26, 0.06); g.fillStyle = "#e8b84a"; g.beginPath(); g.moveTo(0.62, 0.86); g.lineTo(0.95, 0.8); g.lineTo(0.62, 0.74); g.fill(); });
    finish(P, { contact: 0, fold: "none", width: 0.04 });
  };
}
/** A ring of foam (round a rock in the water), and the wake's V behind a boat: laid flat on the water. */
function foamShape(r) {
  const n = 40, pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, rr = 1 + (r() - 0.5) * 0.25; pts.push([Math.cos(a) * rr * 1.4, Math.sin(a) * rr + 1]); }
  return pts;
}
function paintFoam() {
  return (P) => {
    const { r } = P;
    P.gradient("#ffffff", "#dceef8", -0.5); P.felt(0.5);
    // a ring: the middle is water (darker, the rock stands in it)
    P.layer((g) => { g.beginPath(); g.ellipse(0, 1, 0.9, 0.62, 0, 0, Math.PI * 2); g.fill(); }, "#5aa4d4", { lip: 0.4, shadow: 0.2, shade: 0 });
    P.marks("dot", { color: "#ffffff", alpha: 0.9, size: 0.05, density: 0.6 });
    void r;
    finish(P, { fold: "none", rim: 0.5, width: 0.03 });
  };
}
function wakeShape() {
  return [[0, 0], [1.6, 3.4], [1.1, 3.6], [0, 1.1], [-1.1, 3.6], [-1.6, 3.4]];
}
function paintWake() {
  return (P) => {
    P.gradient("#ffffff", "#cfe6f4", -0.5); P.felt(0.5);
    P.marks("dot", { color: "#ffffff", alpha: 0.9, size: 0.06, density: 0.6 });
    finish(P, { fold: "none", rim: 0.5, width: 0.03 });
  };
}
/** The foot of a waterfall: a heap of white water. */
function paintSplash() {
  return (P) => {
    P.gradient("#ffffff", "#d4eaf6", -0.6); P.felt(0.6);
    P.marks("scallop", { color: "#b8d8ec", alpha: 0.6, size: 0.08 });
    P.innerShade("#8cbcd8", { alpha: 0.35, blurPx: 8 });
    finish(P, { contact: 0.06, height: 0.3, width: 0.04 });
  };
}

// ---- the print list -----------------------------------------------------------------------------------------------
export function riverPrints(art) {
  const out = [];
  const add = (id, pts, paint, o = {}) => out.push({ id, pts, paint, ppu: o.ppu ?? 40, fold: o.fold ?? "bottom", alpha: !!o.alpha, mask: o.mask ?? null, effects: o.effects ?? 1, seed: o.seed ?? out.length * 37 + 11 });
  const r = P2.rng(17);
  // the room's drawings as laminated cutouts
  const part = (key, id, height, o = {}) => {
    if (!art[key]) return;
    const img = cropAlpha(art[key]);
    const { pts, w, h } = traceArt(img, height, { name: id, flip: !!o.flip, res: o.res ?? 60 });
    add(id, pts, paintArt(img, w, h, o), { ppu: o.ppu ?? 60, alpha: true, fold: o.fold ?? "bottom", mask: { img, w, h, flip: !!o.flip } });
  };
  part("elder", "elder", 24, { ppu: 34, rim: 0.1 });
  part("younger", "younger", 24, { ppu: 34, rim: 0.1 });
  part("left_1", "cliffW1", 24, { ppu: 22, rim: 0.12 });
  part("left_2", "cliffW2", 22, { ppu: 22, rim: 0.12 });
  part("left_back_1", "cliffW3", 30, { ppu: 18, rim: 0.12 });
  part("left_back_2", "cliffBack", 26, { ppu: 18, rim: 0.12 });
  part("right_1", "cliffE1", 24, { ppu: 22, rim: 0.12 });
  part("right_2", "cliffE2", 22, { ppu: 22, rim: 0.12 });
  part("left_back_1", "cliffE3", 30, { ppu: 18, rim: 0.12, flip: true });
  part("frodo_in_boat", "frodoBoat", 4.8, { ppu: 110, rim: 0.05 });
  part("boat", "boat", 3.4, { ppu: 80, rim: 0.05 });
  // the Contact sign on its post by the landing (clickable, as the room's was)
  part("contact", "contactBoard", 7.2, { fold: "none", ppu: 64, rim: 0.05 });
  { const pts = signPostShape(11, 3.6); add("signpost", pts, paintSignpost("#a8703a", pts), { ppu: 44 }); }
  part("reeds", "reeds", 4.4, { ppu: 60, rim: 0.04 });
  part("river_rock", "riverRock", 2.4, { ppu: 60, rim: 0.05 });
  part("cloud", "cloud", 13, { ppu: 16, rim: 0.12, fold: "none" });
  part("bird_1", "bird1", 1.0, { ppu: 120, rim: 0.03, fold: "none" });
  part("bird_2", "bird2", 1.1, { ppu: 120, rim: 0.03, fold: "none" });
  part("paddle", "oars", 6, { ppu: 50, rim: 0.05, fold: "none" });
  part("rope", "rope", 3, { ppu: 70, rim: 0.05, fold: "none" });
  // printed: pines, bushes, tufts, pebbles, the kings' plinths, the banks' cut edges
  for (let i = 0; i < 4; i++) { const h = 7 + r() * 4, w = h * (0.42 + r() * 0.1); add(`pine${i}`, pineShape(r, w, h, 3 + (i % 2)), paintPine(), { ppu: 30 }); }
  for (let i = 0; i < 3; i++) { const w = 3 + r() * 2.5, h = w * (0.5 + r() * 0.2); add(`bush${i}`, P2.roughen(mound(r, w, h, 5 + i, 0.2), r, { amp: 0.03 }), paintBush([C.grassD, C.pineL, C.grass][i]), { ppu: 40 }); }
  for (let i = 0; i < 3; i++) { const w = 1.6 + r(), h = 0.9 + r() * 0.6; add(`tuft${i}`, tuftShape(r, w, h), paintBush([C.grassD, C.grass, C.grassL][i]), { ppu: 60 }); }
  for (let i = 0; i < 3; i++) { const w = 1.2 + r() * 1.2, h = w * (0.45 + r() * 0.2); add(`pebble${i}`, P2.roughen(peak(w, h, 0.2 + r() * 0.3), r, { amp: 0.02 }), paintPebble([C.stone, C.stoneD, C.stoneL][i]), { ppu: 60 }); }
  add("plinth", plinthShape(9, 4.4), paintPlinth(), { ppu: 26 });
  // the banks in colour: autumn trees, birches, foxgloves; life on the water: a heron, a fish, ducks; foam
  for (let i = 0; i < 2; i++) { const h = 9 + r() * 3; add(`autumn${i}`, crownTreeShape(r, h * 0.75, h), paintCrownTree(["#e08a3a", "#e6b83e"][i]), { ppu: 30 }); }
  for (let i = 0; i < 2; i++) { const h = 10 + r() * 3; add(`birch${i}`, birchShape(r, h * 0.42, h), paintBirch(["#a8c44e", "#c8cf5a"][i]), { ppu: 30 }); }
  for (let i = 0; i < 2; i++) add(`foxglove${i}`, foxgloveShape(r, 1.4, 2.6), paintFoxglove(["#c86aa8", "#9a72d0"][i]), { ppu: 60 });
  add("heron", heronShape(), paintHeron(), { ppu: 70 });
  add("fish", fishShape(), (P) => { P.gradient("#e8eef2", "#8a9aa8", -0.6); P.felt(0.6); finish(P, { fold: "none", width: 0.03 }); }, { ppu: 90, fold: "none" });
  add("duck", duckShape(), paintDuck(), { ppu: 90, fold: "none" });
  add("foam", foamShape(r), paintFoam(), { ppu: 60, fold: "none" });
  add("wake", wakeShape(), paintWake(), { ppu: 50, fold: "none" });
  add("splash", P2.roughen(mound(r, 7, 2.4, 7, 0.3), r, { amp: 0.05 }), paintSplash(), { ppu: 40 });
  return out;
}

// ---- the ground: sand by the water, grass up the slopes ---------------------------------------------------------
export function printGround({ sheet }) {
  // smaller than Moria's: soft grass and sand need fewer pixels than flagstones and fissures
  const size = 1280;
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d");
  const S = R_WALL, k = size / S, q = Math.SQRT1_2;
  // local (x, z) -> sheet px: px = k (-x - z)/sqrt2, py = k (x - z)/sqrt2 (the same mapping as Moria's)
  g.setTransform(-k * q, k * q, -k * q, -k * q, 0, 0);
  const r = P2.rng(4243);
  g.fillStyle = C.grass; g.fillRect(-200, -200, 400, 400);
  const at = () => { const a0 = r() * S, b0 = r() * S; return [(b0 - a0) * q, -(a0 + b0) * q]; };
  const wash = (n, r0, r1, a, cols, near = null) => {
    for (let i = 0; i < n; i++) {
      const [x, z] = near ? near() : at(), rad = r0 + r() * (r1 - r0), col = cols[Math.floor(r() * cols.length)];
      const gr = g.createRadialGradient(x, z, 0, x, z, rad);
      gr.addColorStop(0, rgba(col, a * 0.6)); gr.addColorStop(0.8, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.fillRect(x - rad, z - rad, 2 * rad, 2 * rad);
    }
  };
  wash(60, 6, 18, 0.35, [C.grassD, C.grassL, "#8aa850"]);
  // the sand: a band along the river, wider on the inside of the bend and on the near beach
  const band = (pts, extra) => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.lineJoin = "round"; g.lineWidth = extra; g.fill(); g.stroke(); };
  g.fillStyle = C.sand; g.strokeStyle = C.sand;
  band(SHORE, 9);
  // the beach where the boat is moored
  { const [bx, bz] = SPOTS.boat; g.beginPath(); g.ellipse(bx - 2, bz + 1, 13, 9, 0.5, 0, Math.PI * 2); g.fill(); }
  // the sand's soft edge into the grass: tufts of grass over it
  for (let i = 0; i < 1400; i++) {
    const p = RIVER_PTS[Math.floor(r() * RIVER_PTS.length)], side = r() < 0.5 ? -1 : 1;
    const t = RIVER_PTS.indexOf(p) / (RIVER_PTS.length - 1), off = riverHalf(t) + 6 + r() * 7;
    const x = p[0] + side * off, z = p[1] + (r() - 0.5) * 3;
    g.fillStyle = rgba(r() < 0.5 ? C.grass : C.grassD, 0.5); g.beginPath(); g.ellipse(x, z, 0.5 + r() * 1.2, 0.3 + r() * 0.6, r() * 3, 0, Math.PI * 2); g.fill();
  }
  wash(90, 1.5, 5, 0.25, [C.sandD, "#efe4c8"], () => { const p = RIVER_PTS[Math.floor(r() * RIVER_PTS.length)]; return [p[0] + (r() - 0.5) * 30, p[1] + (r() - 0.5) * 6]; });
  // wet sand at the water's edge, a line of foam-dried pebbles
  for (const bank of [BANK_WEST, BANK_EAST]) {
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = rgba(C.sandW, 0.9); g.lineWidth = 2.6; g.beginPath(); bank.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    g.strokeStyle = rgba("#b09a74", 0.8); g.lineWidth = 0.9; g.stroke();
    for (let i = 0; i < 500; i++) {
      const [x0, z0] = bank[Math.floor(r() * bank.length)], x = x0 + (r() - 0.5) * 4, z = z0 + (r() - 0.5) * 2;
      g.fillStyle = r() < 0.5 ? rgba(C.stoneD, 0.7) : rgba(C.stoneL, 0.8); g.beginPath(); g.ellipse(x, z, 0.12 + r() * 0.2, 0.09 + r() * 0.12, r() * 3, 0, Math.PI * 2); g.fill();
    }
  }
  // a trodden path from the near edge down to the beach
  { const pts = [[-34, -26], [-29, -27.5], [-24, -28.5]]; g.lineCap = "round"; g.strokeStyle = rgba(C.sandD, 0.7); g.lineWidth = 3.2; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); }
  // grass blades and flowers on the green
  for (let i = 0; i < 3500; i++) {
    const [x, z] = at();
    if (distToLine(x, z, RIVER_PTS) < riverHalf(0.6) + 6) continue;
    const blade = r() < 0.93;
    if (blade) { g.strokeStyle = rgba(r() < 0.5 ? C.grassD : C.grassL, 0.6); g.lineWidth = 0.08; g.beginPath(); g.moveTo(x, z); g.lineTo(x + (r() - 0.5) * 0.3, z + 0.4 + r() * 0.4); g.stroke(); }
    else { g.fillStyle = ["#f4f0e0", "#f2d45a", "#e88aa0"][Math.floor(r() * 3)]; g.beginPath(); g.arc(x, z, 0.12, 0, Math.PI * 2); g.fill(); }
  }
  // drifts of wildflowers on the slopes: heather, buttercups, clover
  for (let i = 0; i < 34; i++) {
    const [cx, cz] = at();
    if (distToLine(cx, cz, RIVER_PTS) < riverHalf(0.6) + 7) continue;
    const col = ["#a86ac0", "#f2cf3a", "#f4f0e4", "#e07a9a"][i % 4], rad = 2 + r() * 4;
    for (let k = 0; k < 70; k++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * rad;
      g.fillStyle = rgba(col, 0.55 + r() * 0.4); g.beginPath(); g.arc(cx + Math.cos(a) * d, cz + Math.sin(a) * d * 0.8, 0.1 + r() * 0.1, 0, Math.PI * 2); g.fill();
    }
  }
  // grain of sand
  for (let i = 0; i < 7000; i++) {
    const p = RIVER_PTS[Math.floor(r() * RIVER_PTS.length)], x = p[0] + (r() - 0.5) * 40, z = p[1] + (r() - 0.5) * 6;
    g.fillStyle = r() < 0.5 ? rgba("#a8946c", 0.35) : rgba("#fbf4e2", 0.5); g.beginPath(); g.ellipse(x, z, 0.05 + r() * 0.06, 0.04 + r() * 0.04, r() * 3, 0, Math.PI * 2); g.fill();
  }
  // the paper shows through the print
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "multiply";
  const pat = g.createPattern(sheet, "repeat");
  pat.setTransform(new DOMMatrix().scale((5 * k) / sheet.width));
  g.fillStyle = pat; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "source-over";
  return { canvas: c, glow: null };
}

/** The water: a tile of blue paper with darker depths and rows of little white wave marks (like the room's river). */
export function printExtra({ sheet }) {
  const size = 1024, c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"), r = P2.rng(99);
  g.fillStyle = C.water; g.fillRect(0, 0, size, size);
  // soft darker depths and lighter shallows, tiled (drawn 3x3 so the tile wraps)
  const blot = (x, y, rad, col, a) => {
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  };
  for (let i = 0; i < 26; i++) blot(r() * size, r() * size, 80 + r() * 160, r() < 0.6 ? C.waterD : "#5aa4d4", 0.45);
  // wave marks: short pale arcs in loose rows, the kit's 'wave'
  for (let i = 0; i < 520; i++) {
    const x = r() * size, y = r() * size, w = 10 + r() * 16;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      g.strokeStyle = rgba(r() < 0.8 ? C.waterL : C.foam, 0.75); g.lineWidth = 2.4; g.lineCap = "round";
      g.beginPath(); g.arc(x + dx, y + dy + w * 0.8, w, Math.PI * 1.25, Math.PI * 1.75); g.stroke();
    }
  }
  g.globalCompositeOperation = "multiply";
  const pat = g.createPattern(sheet, "repeat");
  g.fillStyle = pat; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "source-over";
  void mix;
  return { "water.webp": c, "range.webp": printRange(sheet), "falls.webp": printFalls() };
}

/** The far mountains on the sky sheet: pale blue ridges with snow, two layers, transparent above (a 2048 x 256 band
 * that wraps the back sheet). */
function printRange(sheet) {
  const W = 2048, H = 320, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), r = P2.rng(808);
  const ridge = (base, amp, col, snow, seed) => {
    const rr = P2.rng(seed), pts = [];
    for (let x = 0; x <= W; x += 16) {
      const t = x / W;
      pts.push([x, H - base - amp * (0.5 + 0.5 * Math.sin(t * 9 + seed)) * (0.6 + 0.4 * Math.sin(t * 23 + seed * 2)) - rr() * amp * 0.15]);
    }
    g.fillStyle = col; g.beginPath(); g.moveTo(0, H); pts.forEach(([x, y]) => g.lineTo(x, y)); g.lineTo(W, H); g.closePath(); g.fill();
    if (snow) {
      // caps: a band below each peak's crest
      g.fillStyle = "#f4f8fc";
      for (let i = 1; i < pts.length - 1; i++) {
        const [x, y] = pts[i];
        if (y < pts[i - 1][1] && y < pts[i + 1][1] && y < H - base - amp * 0.6) { g.beginPath(); g.moveTo(x - 30, y + 26); g.lineTo(x, y); g.lineTo(x + 30, y + 26); g.lineTo(x + 14, y + 20); g.lineTo(x, y + 30); g.lineTo(x - 12, y + 22); g.closePath(); g.fill(); }
      }
    }
  };
  ridge(40, 210, "#a8bfd8", true, 3);
  ridge(10, 130, "#93adc8", false, 7);
  void r;
  g.globalCompositeOperation = "source-atop";
  g.fillStyle = g.createPattern(sheet, "repeat"); g.globalAlpha = 0.25; g.fillRect(0, 0, W, H);
  return c;
}

/** The falling water: pale streaks on transparent, a tile that scrolls down (128 x 512). */
function printFalls() {
  const W = 128, H = 512, c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), r = P2.rng(41);
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = r() * H, L = 60 + r() * 160, w = 3 + r() * 7;
    for (const dy of [-H, 0, H]) {
      const gr = g.createLinearGradient(0, y + dy, 0, y + dy + L);
      const col = r() < 0.7 ? "255,255,255" : "190,225,245";
      gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.3, `rgba(${col},0.85)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(x - w / 2, y + dy, w, L);
    }
  }
  return c;
}
