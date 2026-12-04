// The Shire's prints: every card's cut outline and its layered print, and the printed ground. BAKE TIME ONLY: run by
// app/dev/paper-bake?scene=shire (scripts/bake-paper.mjs) into public/paper/shire/. Visitors load the baked atlases,
// never this. The room's own drawings (Bag End, the chimney and its smoke, the garden things, Frodo, the About and
// Projects boards) are laid on paper as cutouts; the hills, hedges, the signpost and the butterflies are printed with
// the papercraft kit (lib/papercraft/paperkit-2d.js, MIT).
import * as P2 from "@/lib/papercraft/paperkit-2d.js";
import { cropAlpha, drawArt, finish, mound, paintArt, paintSignpost, traceArt } from "@/components/moria/art.js";
import { FENCE, PATH, R_WALL, SPOTS, distToLine } from "./layout";

export { drawArt };
const { shade, rgba } = P2;

export const C = {
  grass: "#8fb84a", grassD: "#6e9a36", grassL: "#b2d266", downs: "#9cc05a", downsF: "#b6cf86",
  earth: "#9a7650", earthD: "#7a5a3a", wood: "#8a5a34", woodD: "#5e3c22",
  hedge: "#4e7a2e", hedgeD: "#3a5e22",
};

// ---- printed shapes and paints ----------------------------------------------------------------------------------
/** A rolling hill: a long soft crest (a few lumps along it). */
function hillShape(r, w, h, lumps = 3) {
  const pts = [[w / 2, 0]], n = 40;
  const ph = r() * 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = w / 2 - t * w;
    const env = Math.pow(Math.sin(Math.PI * t), 0.55);
    pts.push([x, Math.max(0.4, h * env * (0.86 + 0.14 * Math.sin(t * Math.PI * lumps * 2 + ph)))]);
  }
  pts.push([-w / 2, 0]);
  return pts;
}
function paintHill(base, { flowers = 0.4, rows = false, fields = 0 } = {}) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.18), shade(base, -0.16), -0.8); P.felt(1);
    // farmland: rows of fields in greens and gold up the slope (thinner as they go back), hedgerows between them
    // with round trees along them; the crest is left as down
    if (fields) {
      P.draw((g) => {
        const cols = ["#b8cf6a", "#d9c46a", "#8fb24a", "#a6c45c", "#cdb878", "#7ea444", "#c4d27a"];
        const hs = [0.17, 0.14, 0.115, 0.095, 0.08].slice(0, fields);
        let y = box.y0 + box.h * 0.03;
        const hedges = [];
        for (const hk of hs) {
          const yb = y + box.h * hk;
          for (let x = box.x0; x < box.x1;) {
            const w = box.w * (0.05 + r() * 0.09);
            g.fillStyle = rgba(cols[Math.floor(r() * cols.length)], 0.62);
            g.fillRect(x, y, w + 0.02, yb - y);
            // a ploughed or reaped field shows its furrows
            if (r() < 0.35) { g.strokeStyle = rgba(C.earthD, 0.18); g.lineWidth = 0.08; for (let fy = y + 0.25; fy < yb; fy += 0.35) { g.beginPath(); g.moveTo(x, fy); g.lineTo(x + w, fy); g.stroke(); } }
            hedges.push([x, y, x, yb]);
            x += w;
          }
          hedges.push([box.x0, yb, box.x1, yb]);
          y = yb;
        }
        g.strokeStyle = rgba(C.hedgeD, 0.8); g.lineCap = "round";
        for (const [xa, ya, xb, yb] of hedges) { g.lineWidth = box.h * 0.012; g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke(); }
        // round trees dotted along the hedgerows, darker at their feet
        for (const [xa, ya, xb, yb] of hedges) {
          const L = Math.hypot(xb - xa, yb - ya), n = Math.floor(L / (box.h * 0.12) * r());
          for (let i = 0; i < n; i++) {
            const t = r(), x = xa + (xb - xa) * t, yy = ya + (yb - ya) * t, rad = box.h * (0.018 + r() * 0.014);
            g.fillStyle = rgba(C.hedgeD, 0.9); g.beginPath(); g.arc(x, yy + rad * 0.6, rad, 0, Math.PI * 2); g.fill();
            g.fillStyle = rgba(C.hedge, 0.95); g.beginPath(); g.arc(x - rad * 0.2, yy + rad * 0.85, rad * 0.75, 0, Math.PI * 2); g.fill();
          }
        }
      });
    }
    // a second band of grass, lit along its crest
    P.layer(hillShape(r, box.w * 0.9, box.h * 0.55, 2).map(([x, y]) => [x + (r() - 0.5) * box.w * 0.08, y + box.y0]), shade(base, 0.08), { lip: 0.8, shadow: 0.6, shade: 0.3 });
    if (rows) P.marks("hatch", { color: shade(base, -0.25), alpha: 0.25, size: 0.04, angle: 0.08 });
    P.marks("tick", { color: shade(base, -0.35), alpha: 0.35, size: 0.03, angle: 0.2 });
    if (flowers) P.marks("dot", { color: "#f6efd8", alpha: 0.6, size: 0.008, density: flowers, region: { ...box, y1: box.y0 + box.h * 0.7 } });
    if (flowers) P.marks("dot", { color: "#f2cf4a", alpha: 0.55, size: 0.008, density: flowers * 0.6, region: { ...box, y1: box.y0 + box.h * 0.7 } });
    P.innerShade(shade(base, -0.5), { alpha: 0.3, blurPx: 14 });
    finish(P, { contact: 0.12, height: 1.2, width: 0.1 });
  };
}
/** A hedgerow: a long bumpy band of dark leaves. */
function paintHedge(base) {
  return (P) => {
    P.gradient(shade(base, 0.2), shade(base, -0.2), -0.7); P.felt(1);
    P.marks("leaf", { color: shade(base, -0.35), alpha: 0.5, size: 0.04, density: 0.9 });
    P.marks("dot", { color: shade(base, 0.4), alpha: 0.35, size: 0.02, density: 0.5 });
    P.innerShade(shade(base, -0.6), { alpha: 0.3, blurPx: 8 });
    finish(P, { contact: 0.14, height: 0.4, width: 0.05 });
  };
}
/** The signpost by the gate: a post with an arm either side, a little roof of a cap. */
function signpostShape(h, arm) {
  return [
    [-0.32, 0], [0.32, 0], [0.32, h - 1], [arm, h - 1], [arm, h - 0.45], [arm + 0.25, h - 0.3], [arm, h - 0.15], [0.32, h - 0.15],
    [0.32, h + 0.3], [0, h + 0.6], [-0.32, h + 0.3], [-0.32, h - 0.15], [-arm, h - 0.15], [-arm - 0.25, h - 0.3], [-arm, h - 0.45], [-arm, h - 1], [-0.32, h - 1],
  ];
}
/** A round-crowned tree: a short trunk under a lumpy crown of overlapping puffs (h tall). */
function roundTree(r, h) {
  const cy = h * 0.6, puffs = [[0, cy, h * 0.27]];
  const n = 6 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.5;
    puffs.push([Math.cos(a) * h * 0.24, cy + Math.sin(a) * h * 0.17, h * (0.15 + r() * 0.06)]);
  }
  const pts = P2.fromDrawing((g) => {
    g.fillRect(-h * 0.04, 0, h * 0.08, cy);
    g.beginPath(); g.moveTo(-h * 0.04, cy * 0.55); g.lineTo(-h * 0.16, cy * 0.95); g.lineTo(-h * 0.11, cy * 0.98); g.lineTo(0, cy * 0.7); g.fill();
    for (const [x, y, rad] of puffs) { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); }
  }, { w: h * 0.95, h: h * 1.02, res: 50, name: "roundTree" });
  return { pts, puffs, trunk: cy - h * 0.2 };
}
function paintRoundTree(base, { puffs, trunk }) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.2), shade(base, -0.22), -0.7); P.felt(1);
    P.draw((g) => { g.fillStyle = C.woodD; g.fillRect(box.x0, box.y0, box.w, trunk); });
    // the crown again over the trunk's top, then lit puffs on its upper side, as layers of card
    P.layer((g) => { for (const [x, y, rad] of puffs) { g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); } }, base, { lip: 0.5, shadow: 0.8, shade: 0.4 });
    P.layer((g) => { for (const [x, y, rad] of puffs.slice(1)) if (y > puffs[0][1] - rad * 0.3) { g.beginPath(); g.arc(x - rad * 0.15, y + rad * 0.2, rad * 0.62, 0, Math.PI * 2); g.fill(); } }, shade(base, 0.14), { lip: 0.7, shadow: 0.6, shade: 0.3 });
    P.marks("leaf", { color: shade(base, -0.35), alpha: 0.4, size: 0.05, density: 0.6, region: { ...box, y0: box.y0 + trunk } });
    P.marks("dot", { color: shade(base, 0.45), alpha: 0.3, size: 0.02, density: 0.4, region: { ...box, y0: box.y0 + trunk } });
    void r;
    P.innerShade(shade(base, -0.6), { alpha: 0.3, blurPx: 8 });
    finish(P, { contact: 0.12, height: 0.6, width: 0.06 });
  };
}
/** A haystack: a gold mound, combed. */
function paintHay(base) {
  return (P) => {
    P.gradient(shade(base, 0.2), shade(base, -0.25), -0.7); P.felt(1);
    P.marks("hatch", { color: shade(base, -0.4), alpha: 0.4, size: 0.05, angle: 1.2 });
    P.marks("hatch", { color: shade(base, 0.35), alpha: 0.3, size: 0.04, angle: 1.9 });
    P.innerShade(shade(base, -0.6), { alpha: 0.35, blurPx: 8 });
    finish(P, { contact: 0.14, height: 0.4, width: 0.05 });
  };
}
/** The far hills: a long pale ridge in the haze, no more than its tone and a little texture. */
function paintFar(base) {
  return (P) => {
    const { box } = P;
    P.gradient(shade(base, 0.12), shade(base, -0.06), -0.9); P.felt(0.6);
    P.marks("dot", { color: shade(base, -0.2), alpha: 0.35, size: 0.012, density: 0.5, region: { ...box, y1: box.y0 + box.h * 0.6 } });
    finish(P, { contact: 0.05, height: 0.6, width: 0.08 });
  };
}
/** A straw beehive (a skep): a dome of coiled straw on a little stand. */
function skepShape() {
  return P2.fromDrawing((g) => {
    g.fillRect(-0.9, 0, 0.18, 0.9); g.fillRect(0.72, 0, 0.18, 0.9); g.fillRect(-1.05, 0.8, 2.1, 0.22);
    g.beginPath(); g.moveTo(-0.95, 1.0); g.bezierCurveTo(-1.0, 2.6, 1.0, 2.6, 0.95, 1.0); g.closePath(); g.fill();
  }, { w: 2.3, h: 2.5, res: 60, name: "skep" });
}
function paintSkep() {
  return (P) => {
    const { box } = P;
    P.gradient("#e6c46a", "#a8782e", -0.7); P.felt(0.8);
    P.draw((g) => {
      g.fillStyle = C.woodD; g.fillRect(box.x0, box.y0, box.w, 1.02);
      g.strokeStyle = rgba("#7a5420", 0.6); g.lineWidth = 0.07;
      for (let y = 1.2; y < 2.3; y += 0.22) { g.beginPath(); g.moveTo(-1.1, y); g.quadraticCurveTo(0, y + 0.12, 1.1, y); g.stroke(); }
      g.fillStyle = "#3a2410"; g.beginPath(); g.ellipse(0, 1.12, 0.2, 0.12, 0, 0, Math.PI * 2); g.fill();
    });
    finish(P, { contact: 0.1, height: 0.3, width: 0.04 });
  };
}
/** A garden bench: a plank seat on two legs, a back rail. */
function benchShape() {
  return [[-2.2, 0], [-1.9, 0], [-1.9, 0.9], [1.9, 0.9], [1.9, 0], [2.2, 0], [2.2, 1.2], [2.1, 1.2], [2.1, 2.3], [-2.1, 2.3], [-2.1, 1.2], [-2.2, 1.2]];
}
function paintBench(base) {
  return (P) => {
    P.gradient(shade(base, 0.15), shade(base, -0.2), -0.6); P.felt(0.9);
    P.draw((g) => { g.fillStyle = rgba(shade(base, -0.5), 0.9); g.fillRect(-2.1, 1.25, 4.2, 0.12); g.fillRect(-2.1, 1.75, 4.2, 0.1); g.fillStyle = rgba("#000", 0.0); });
    P.marks("hatch", { color: shade(base, -0.4), alpha: 0.3, size: 0.04, angle: 0 });
    finish(P, { contact: 0.12, height: 0.3, width: 0.04 });
  };
}
/** A butterfly, wings open (the scene flaps it by squashing the card). */
function butterflyShape() {
  return P2.fromDrawing((g) => {
    for (const s of [-1, 1]) {
      g.beginPath(); g.ellipse(s * 0.42, 0.62, 0.42, 0.34, s * 0.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.ellipse(s * 0.3, 0.22, 0.26, 0.22, -s * 0.4, 0, Math.PI * 2); g.fill();
    }
    g.fillRect(-0.05, 0.05, 0.1, 0.8);
  }, { w: 1.9, h: 1.1, res: 70, name: "butterfly" });
}
function paintButterfly(base) {
  return (P) => {
    const { box } = P;
    P.gradient(shade(base, 0.25), shade(base, -0.15), -0.6); P.felt(0.6);
    P.draw((g) => { g.fillStyle = shade(base, -0.55); g.fillRect(-0.06, box.y0, 0.12, box.h * 0.8); for (const s of [-1, 1]) { g.beginPath(); g.arc(s * 0.5, 0.65, 0.09, 0, Math.PI * 2); g.fill(); } });
    finish(P, { fold: "none", width: 0.03 });
  };
}

// ---- the print list -----------------------------------------------------------------------------------------------
export function shirePrints(art) {
  const out = [];
  const add = (id, pts, paint, o = {}) => out.push({ id, pts, paint, ppu: o.ppu ?? 40, fold: o.fold ?? "bottom", alpha: !!o.alpha, mask: o.mask ?? null, effects: o.effects ?? 1, seed: o.seed ?? out.length * 37 + 11 });
  const r = P2.rng(57);
  const part = (key, id, height, o = {}) => {
    if (!art[key]) return;
    const img = cropAlpha(art[key]);
    const { pts, w, h } = traceArt(img, height, { name: id, flip: !!o.flip, res: o.res ?? 60 });
    add(id, pts, paintArt(img, w, h, o), { ppu: o.ppu ?? 60, alpha: true, fold: o.fold ?? "bottom", mask: { img, w, h, flip: !!o.flip } });
  };
  part("house", "house", 11, { ppu: 46, rim: 0.1, res: 80 });
  part("chimney", "chimney", 5.5, { ppu: 50, rim: 0.06 });
  part("smoke", "smoke", 4, { ppu: 40, rim: 0.05, fold: "none" });
  part("clothes", "clothes", 6, { ppu: 50, rim: 0.05 });
  part("fence", "fence", 3.6, { ppu: 60, rim: 0.05 });
  part("cart", "cart", 4.6, { ppu: 60, rim: 0.05 });
  part("lamp", "lamp", 7.5, { ppu: 46, rim: 0.05, glow: (gc, w, h) => { gc.fillStyle = "#ffd890"; gc.globalAlpha = 0.7; gc.beginPath(); gc.ellipse(w * 0.3, h * 0.57, w * 0.11, h * 0.1, 0, 0, Math.PI * 2); gc.fill(); } });
  part("mail", "mail", 4, { ppu: 60, rim: 0.05 });
  part("flowerR", "flowerR", 2, { ppu: 70, rim: 0.04 });
  part("flowerW", "flowerW", 2.1, { ppu: 70, rim: 0.04 });
  part("flowerY", "flowerY", 1.6, { ppu: 80, rim: 0.04 });
  part("mushR", "mushR", 1.8, { ppu: 70, rim: 0.04 });
  part("mushY", "mushY", 1.5, { ppu: 70, rim: 0.04 });
  part("stone", "stone", 2.6, { ppu: 50, rim: 0.04, fold: "none" });
  part("tree", "tree", 17, { ppu: 30, rim: 0.1 });
  part("shrubL", "shrubL", 5, { ppu: 40, rim: 0.06 });
  part("shrubXL", "shrubXL", 7, { ppu: 36, rim: 0.06 });
  part("grass", "grass", 1.6, { ppu: 60, rim: 0.03 });
  part("bird", "bird", 1.3, { ppu: 90, rim: 0.03 });
  part("frodo", "frodo", 4.3, { ppu: 110, rim: 0.05, res: 90 });
  part("about", "about", 7.2, { ppu: 64, rim: 0.05, fold: "none" });
  part("projects", "projects", 7.2, { ppu: 64, rim: 0.05, fold: "none" });
  part("cloud", "cloud", 13, { ppu: 16, rim: 0.12, fold: "none" });
  // printed: Bag End's hill, the downs, hedgerows, the signpost, butterflies
  add("hill", P2.roughen(hillShape(r, 78, 20, 2), r, { amp: 0.15 }), paintHill(C.grass, { flowers: 0.5 }), { ppu: 12, effects: 0 });
  for (let i = 0; i < 3; i++) { const w = 56 + r() * 26, h = 11 + r() * 7; add(`downs${i}`, P2.roughen(hillShape(r, w, h, 2 + i), r, { amp: 0.15 }), paintHill([C.downs, C.downsF, shade(C.downs, -0.08)][i], { flowers: 0.1, fields: 5 }), { ppu: 11, effects: 0 }); }
  // the far hills in the haze, round the back of the scene (several cards on an arc)
  for (let i = 0; i < 2; i++) { const w = 40, h = 17 + r() * 6; add(`far${i}`, P2.roughen(hillShape(r, w, h, 3 + i), r, { amp: 0.15 }), paintFar(["#a9c6a4", "#b6cdb4"][i]), { ppu: 6, effects: 0 }); }
  // round trees (three of them, in different greens), haystacks
  for (let i = 0; i < 3; i++) { const t = roundTree(r, [11, 13, 9.5][i]); add(`roundTree${i}`, t.pts, paintRoundTree(["#5e9436", "#6f9e3a", "#4f8430"][i], t), { ppu: 26 }); }
  for (let i = 0; i < 2; i++) add(`hay${i}`, P2.roughen(mound(r, 3.6 + r() * 1.2, 3.4 + r() * 0.8, 1, 0.05), r, { amp: 0.06 }), paintHay(["#d6a53a", "#cf9a30"][i]), { ppu: 40 });
  add("skep", skepShape(), paintSkep(), { ppu: 60 });
  add("bench", benchShape(), paintBench(C.wood), { ppu: 50 });
  for (let i = 0; i < 2; i++) { const w = 14 + r() * 8, h = 2.4 + r() * 1.2; add(`hedge${i}`, P2.roughen(mound(r, w, h, 9, 0.25), r, { amp: 0.04 }), paintHedge([C.hedge, C.hedgeD][i]), { ppu: 26 }); }
  { const pts = signpostShape(12, 3.7); add("signpost", pts, paintSignpost("#a8703a", pts), { ppu: 44 }); }
  add("butterfly0", butterflyShape(), paintButterfly("#f2b8d8"), { ppu: 90, fold: "none" });
  add("butterfly1", butterflyShape(), paintButterfly("#f6e07a"), { ppu: 90, fold: "none" });
  return out;
}

// ---- the ground: lawn and meadow, the garden's beds, the path's trodden earth ------------------------------------
export function printGround({ sheet }) {
  const size = 1280;
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d");
  const S = R_WALL, k = size / S, q = Math.SQRT1_2;
  // local (x, z) -> sheet px (the same mapping as the other scenes')
  g.setTransform(-k * q, k * q, -k * q, -k * q, 0, 0);
  const r = P2.rng(1111);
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
  wash(70, 6, 18, 0.4, [C.grassD, C.grassL, "#9cc456"]);
  // the lawn inside the fence: mown, in light and dark stripes
  g.save();
  g.beginPath(); g.moveTo(-24, -47); g.lineTo(22, -47.5); g.lineTo(30, -66); g.lineTo(-28, -68); g.closePath(); g.clip();
  for (let i = 0; i < 12; i++) { g.fillStyle = rgba(i % 2 ? C.grassL : C.grassD, 0.22); g.fillRect(-30 + i * 5, -70, 5, 25); }
  g.restore();
  // the garden beds by the house: dark earth, rows of green
  for (const [bx, bz, w, d] of [[-17, -52, 9, 4], [12, -60, 8, 4.5], [17, -51, 6, 3]]) {
    g.fillStyle = C.earthD; g.beginPath(); g.ellipse(bx, bz, w / 2, d / 2, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = C.earth; g.beginPath(); g.ellipse(bx, bz, w / 2 - 0.4, d / 2 - 0.4, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 26; i++) {
      const x = bx + (r() - 0.5) * (w - 1.4), z = bz + Math.round((r() - 0.5) * 3) * (d / 4.5);
      g.fillStyle = ["#5e9a32", "#78b040", "#e0743a", "#f2d24a"][r() < 0.8 ? Math.floor(r() * 2) : 2 + Math.floor(r() * 2)];
      g.beginPath(); g.arc(x, z, 0.28 + r() * 0.2, 0, Math.PI * 2); g.fill();
    }
  }
  // the path: trodden earth under the stepping stones
  g.lineCap = g.lineJoin = "round";
  const stroke = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); };
  stroke(PATH, 4.2, rgba(C.earthD, 0.35));
  stroke(PATH, 3.2, rgba(C.earth, 0.75));
  // the forecourt before the door
  { const [hx, hz] = SPOTS.house; g.fillStyle = rgba(C.earth, 0.8); g.beginPath(); g.ellipse(hx, hz + 2.5, 5, 2.4, 0, 0, Math.PI * 2); g.fill(); }
  // a line of shade along the fence
  for (const [x0, x1, z] of FENCE) { g.strokeStyle = rgba(C.grassD, 0.5); g.lineWidth = 1.4; g.beginPath(); g.moveTo(x0, z + 0.4); g.lineTo(x1, z + 0.4); g.stroke(); }
  // clover, daisies, buttercups, blades of grass
  for (let i = 0; i < 4200; i++) {
    const [x, z] = at();
    if (distToLine(x, z, PATH) < 1.8) continue;
    const kind = r();
    if (kind < 0.85) { g.strokeStyle = rgba(r() < 0.5 ? C.grassD : C.grassL, 0.6); g.lineWidth = 0.08; g.beginPath(); g.moveTo(x, z); g.lineTo(x + (r() - 0.5) * 0.3, z + 0.35 + r() * 0.35); g.stroke(); }
    else { g.fillStyle = ["#fbf6e8", "#f4d23e", "#e88aa0", "#c9a8ee"][Math.floor(r() * 4)]; g.beginPath(); g.arc(x, z, 0.12 + r() * 0.06, 0, Math.PI * 2); g.fill(); }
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
