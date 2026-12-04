// The Doors of Durin's prints: every card's cut outline and its layered print, the printed ground round the lake
// and the lake's water. BAKE TIME ONLY: run by app/dev/paper-bake?scene=mellon (scripts/bake-paper.mjs) into
// public/paper/mellon/. Visitors load the baked atlases, never this. The room's own drawings (the door, the two old
// trees, the Watcher's arms, the mushrooms, vines, lily pads and the rider) are laid on paper as cutouts; the cliff,
// the rocks, ferns, steps and the moon are printed with the papercraft kit (lib/papercraft/paperkit-2d.js, MIT).
import * as P2 from "@/lib/papercraft/paperkit-2d.js";
import { cropAlpha, drawArt, finish, mound, paintArt, paintRock, peak, traceArt } from "@/components/moria/art.js";
import { LAKE_OUTLINE, PATH, R_WALL, SPOTS, fromShore, inLake } from "./layout";

export { drawArt };
const { shade, rgba } = P2;

export const C = {
  slate: "#3a4658", slateD: "#262f3e", slateL: "#56647a",
  moss: "#2f5a55", mossD: "#1f3f3e", mossL: "#4a7d70",
  path: "#565c6c", pathL: "#717789",
  lake: "#16284c", lakeD: "#0c1832", lakeL: "#2c4c80",
  fern: "#2c6e6a", fernD: "#1c4a4a", fernL: "#4f9a8a",
  ithil: "#9fd4ff", violet: "#8a62c4", moon: "#e8ecf6",
};

/** The art turned upside down (a vine hangs from its fold, which the card puts at the bottom). */
function rot180(img) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d"); g.translate(img.width, img.height); g.rotate(Math.PI); g.drawImage(img, 0, 0);
  return c;
}

/** The art with a wash of moonlight over it (the darkest drawings, the Watcher and the rider, would print as holes). */
function moonlit(img, col, a) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d"); g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "source-atop"; g.globalAlpha = a; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---- printed shapes and paints ----------------------------------------------------------------------------------
/** The cliff the door is cut into: a broad face of strata under a ragged top. */
function cliffShape(r, w, h) {
  const pts = [[w / 2, 0]], n = 26;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = w / 2 - t * w;
    // higher in the middle (over the door), stepping down to the sides
    const crown = 1 - Math.pow(Math.abs(t - 0.5) * 2, 1.6) * 0.42;
    pts.push([x, h * crown * (0.9 + r() * 0.1) + Math.sin(t * 19) * h * 0.02]);
  }
  pts.push([-w / 2, 0]);
  return pts;
}
function paintCliff(base) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.12), shade(base, -0.3), 0.3); P.felt(1);
    // strata: long ledges of a lighter stone, each casting a soft shadow down the face
    for (let i = 0; i < 6; i++) {
      const y = box.y0 + box.h * (0.12 + i * 0.13 + r() * 0.03);
      P.layer((g) => {
        g.beginPath(); g.moveTo(box.x0 - 1, y);
        for (let x = box.x0; x <= box.x1 + 1; x += box.w / 40) g.lineTo(x, y + Math.sin(x * 0.3 + i) * box.h * 0.012 + (r() - 0.5) * box.h * 0.01);
        g.lineTo(box.x1 + 1, y - box.h * 0.035); g.lineTo(box.x0 - 1, y - box.h * 0.035); g.closePath(); g.fill();
      }, shade(base, -0.02 - i * 0.02), { lip: 0.8, shadow: 0.8, shade: 0.3 });
    }
    // vertical joints in the rock
    P.draw((g) => {
      g.strokeStyle = rgba(shade(base, -0.6), 0.5); g.lineWidth = Math.max(box.h * 0.004, P.px * 1.4); g.lineCap = "round";
      for (let k = 0; k < 26; k++) {
        let x = box.x0 + r() * box.w, y = box.y0 + r() * box.h * 0.8;
        g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 3; s++) { x += (r() - 0.5) * box.w * 0.02; y += box.h * (0.03 + r() * 0.04); g.lineTo(x, y); }
        g.stroke();
      }
    });
    // moss along the ledges and in the cracks
    P.marks("dab", { color: C.mossL, alpha: 0.45, size: 0.012, density: 0.35, region: { ...box, y1: box.y0 + box.h * 0.7 } });
    P.marks("dot", { color: shade(base, 0.4), alpha: 0.3, size: 0.006, density: 0.5 });
    P.innerShade(shade(base, -0.75), { alpha: 0.45, blurPx: 16 });
    finish(P, { height: 2, width: 0.12 });
  };
}
/** A crag closing the scene in at one side: a jagged ridge, tallest toward the door (inner = +1: its right). */
function cragShape(r, w, h, inner) {
  const pts = [[w / 2, 0]], n = 15;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = w / 2 - t * w + (i > 0 && i < n ? (r() - 0.5) * (w / n) * 0.6 : 0), u = inner > 0 ? t : 1 - t; // u = 0 at the inner side
    const y = h * (0.3 + 0.7 * Math.pow(1 - u, 0.8)) * (r() < 0.3 ? 0.85 : 1) * (0.96 + r() * 0.06);
    pts.push([x, Math.max(h * 0.2, y)]);
  }
  pts.push([-w / 2, 0]);
  return pts;
}
/** Fern: a fan of fronds. */
function fernShape(r, w, h, n = 7) {
  // fronds fanned from right to left, a notch between each
  const sx = (w / h) * 0.9, pts = [[w * 0.05, 0]];
  for (let i = 0; i < n; i++) {
    const a = 1.2 - (i / (n - 1)) * 2.4, L = h * (0.75 + r() * 0.25) * (1 - Math.abs(a) * 0.25);
    pts.push([Math.sin(a) * L * sx, Math.cos(a) * L]);
    if (i < n - 1) { const b = a - 1.2 / (n - 1); pts.push([Math.sin(b) * L * 0.4 * sx, Math.cos(b) * L * 0.4]); }
  }
  pts.push([-w * 0.05, 0]);
  return pts;
}
function paintFern(base) {
  return (P) => {
    P.gradient(shade(base, 0.25), shade(base, -0.25), -0.7); P.felt(1);
    P.marks("tick", { color: shade(base, -0.4), alpha: 0.5, size: 0.06, angle: 0.5 });
    P.marks("leaf", { color: shade(base, 0.35), alpha: 0.35, size: 0.05, density: 0.6 });
    P.innerShade(shade(base, -0.6), { alpha: 0.3, blurPx: 8 });
    finish(P, { contact: 0.14, height: 0.3, rim: 1, width: 0.04 });
  };
}
/** The moon: a pale disc with soft seas. */
function paintMoon() {
  return (P) => {
    const { box, r } = P;
    P.gradient(C.moon, shade(C.moon, -0.15), -0.6); P.felt(0.7);
    for (let i = 0; i < 6; i++) {
      const x = box.x0 + box.w * (0.25 + r() * 0.5), y = box.y0 + box.h * (0.25 + r() * 0.5), rad = box.w * (0.06 + r() * 0.1);
      P.layer((g) => { g.beginPath(); g.ellipse(x, y, rad, rad * 0.8, r() * 3, 0, Math.PI * 2); g.fill(); }, shade(C.moon, -0.12), { lip: 0.3, shadow: 0.2, shade: 0.1 });
    }
    P.glow((g) => { g.globalAlpha = 0.8; g.beginPath(); g.arc(0, box.h / 2, box.w / 2, 0, Math.PI * 2); g.fillStyle = "#c8d4ee"; g.fill(); });
    finish(P, { fold: "none", rim: 1, width: 0.05 });
  };
}

// ---- the print list -----------------------------------------------------------------------------------------------
export function mellonPrints(art) {
  const out = [];
  const add = (id, pts, paint, o = {}) => out.push({ id, pts, paint, ppu: o.ppu ?? 40, fold: o.fold ?? "bottom", alpha: !!o.alpha, mask: o.mask ?? null, effects: o.effects ?? 1, seed: o.seed ?? out.length * 37 + 11 });
  const r = P2.rng(31);
  const part = (key, id, height, o = {}) => {
    if (!art[key]) return;
    let img = o.turn ? rot180(cropAlpha(art[key])) : cropAlpha(art[key]);
    if (o.lit) img = moonlit(img, o.lit[0], o.lit[1]);
    const { pts, w, h } = traceArt(img, height, { name: id, flip: !!o.flip, res: o.res ?? 60 });
    add(id, pts, paintArt(img, w, h, o), { ppu: o.ppu ?? 60, alpha: true, fold: o.fold ?? "bottom", mask: { img, w, h, flip: !!o.flip } });
  };
  // the door: its lines of ithildin glow (the art multiplied by itself: the bright lines stay, the stone falls away)
  const doorGlow = (img) => (gc, w, h) => {
    drawArt(gc, img, w, h);
    gc.globalCompositeOperation = "multiply";
    drawArt(gc, img, w, h); drawArt(gc, img, w, h);
    gc.globalCompositeOperation = "source-over";
  };
  if (art.door) {
    const img = cropAlpha(art.door);
    const { pts, w, h } = traceArt(img, 19, { name: "door", res: 70 });
    add("door", pts, paintArt(img, w, h, { rim: 0.1, glow: doorGlow(img) }), { ppu: 46, alpha: true, mask: { img, w, h, flip: false } });
  }
  part("treeW", "treeW", 30, { ppu: 30, rim: 0.12 });
  part("treeE", "treeE", 30, { ppu: 30, rim: 0.12 });
  part("tentA", "tentA", 9, { ppu: 50, rim: 0.06, lit: ["#8a86c8", 0.3] });
  part("tentB", "tentB", 9, { ppu: 50, rim: 0.06, lit: ["#8a86c8", 0.3] });
  // mushrooms: a faint violet glow of their own
  for (const [key, id, hgt] of [["mush", "mush", 3.6], ["mushBush", "mushBush", 4.4]]) {
    if (!art[key]) continue;
    const img = cropAlpha(art[key]);
    const { pts, w, h } = traceArt(img, hgt, { name: id, res: 60 });
    add(id, pts, paintArt(img, w, h, { rim: 0.05, glow: (gc) => { gc.globalAlpha = 0.28; drawArt(gc, img, w, h); } }), { ppu: 70, alpha: true, mask: { img, w, h, flip: false } });
  }
  part("vine", "vine", 11, { ppu: 50, rim: 0.03, turn: true, fold: "bottom" });
  part("lily", "lily", 3.2, { ppu: 60, rim: 0.04, fold: "none" });
  part("rider", "rider", 7.5, { ppu: 70, rim: 0.06, lit: ["#9aa6d0", 0.18] });
  // printed: the cliff, the side crags, rocks, ferns, the steps, the moon
  add("cliff", P2.roughen(cliffShape(r, 70, 40), r, { amp: 0.25 }), paintCliff(C.slate), { ppu: 11, effects: 0 });
  for (let i = 0; i < 2; i++) { const w = 24 + r() * 6, h = 30 + r() * 6; add(`crag${i}`, P2.roughen(cragShape(r, w, h, i ? -1 : 1), r, { amp: 0.2 }), paintCliff(shade(C.slate, -0.22)), { ppu: 11, effects: 0 }); }
  for (let i = 0; i < 4; i++) { const w = 2.4 + r() * 3, h = w * (0.5 + r() * 0.3); add(`rock${i}`, P2.roughen(i % 2 ? mound(r, w, h, 5, 0.15) : peak(w, h, 0.2 + r() * 0.3), r, { amp: 0.04 }), paintRock([C.slate, C.slateL, C.slateD, C.slate][i], { facets: 1 + (i % 2), moss: true }), { ppu: 44 }); }
  for (let i = 0; i < 3; i++) { const w = 3 + r() * 1.5, h = 2.4 + r() * 1.2; add(`fern${i}`, fernShape(r, w, h, 6 + i), paintFern([C.fern, C.fernD, C.fernL][i]), { ppu: 50 }); }
  add("moon", P2.fromDrawing((g) => { g.beginPath(); g.arc(0, 3, 3, 0, Math.PI * 2); g.fill(); }, { w: 6.4, h: 6.4, res: 50, name: "moon" }), paintMoon(), { ppu: 30, fold: "none" });
  return out;
}

// ---- the ground: slate and moss round the lake, the path of worn stone to the door ---------------------------------
export function printGround({ sheet }) {
  const size = 1280, gsize = 512;
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d");
  const gc = document.createElement("canvas"); gc.width = gc.height = gsize;
  const gg = gc.getContext("2d");
  const S = R_WALL, k = size / S, q = Math.SQRT1_2, kg = gsize / S;
  // local (x, z) -> sheet px: px = k (-x - z)/sqrt2, py = k (x - z)/sqrt2 (the same mapping as the other scenes')
  g.setTransform(-k * q, k * q, -k * q, -k * q, 0, 0);
  gg.fillStyle = "#000"; gg.fillRect(0, 0, gsize, gsize);
  gg.setTransform(-kg * q, kg * q, -kg * q, -kg * q, 0, 0);
  const r = P2.rng(5150);
  g.fillStyle = C.slate; g.fillRect(-200, -200, 400, 400);
  const at = () => { const a0 = r() * S, b0 = r() * S; return [(b0 - a0) * q, -(a0 + b0) * q]; };
  const wash = (n, r0, r1, a, cols, near = null) => {
    for (let i = 0; i < n; i++) {
      const [x, z] = near ? near() : at(), rad = r0 + r() * (r1 - r0), col = cols[Math.floor(r() * cols.length)];
      const gr = g.createRadialGradient(x, z, 0, x, z, rad);
      gr.addColorStop(0, rgba(col, a * 0.6)); gr.addColorStop(0.8, rgba(col, a)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.fillRect(x - rad, z - rad, 2 * rad, 2 * rad);
    }
  };
  // moss over most of it, bare slate toward the cliff
  wash(70, 7, 18, 0.55, [C.moss, C.mossD, C.mossL]);
  wash(30, 6, 14, 0.4, [C.slateD, C.slateL], () => [at()[0] * 0.6, -60 - r() * 26]);
  // the wet stone round the water, a line of pale pebbles
  const ring = [...LAKE_OUTLINE, LAKE_OUTLINE[0]];
  g.lineCap = g.lineJoin = "round";
  const stroke = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke(); };
  stroke(ring, 6, rgba(C.slateD, 0.8));
  stroke(ring, 2.6, rgba("#1a2232", 0.9));
  for (let i = 0; i < 700; i++) {
    const [x0, z0] = ring[Math.floor(r() * ring.length)], x = x0 + (r() - 0.5) * 5, z = z0 + (r() - 0.5) * 5;
    g.fillStyle = r() < 0.5 ? rgba(C.slateL, 0.7) : rgba("#8a96aa", 0.6); g.beginPath(); g.ellipse(x, z, 0.12 + r() * 0.22, 0.09 + r() * 0.14, r() * 3, 0, Math.PI * 2); g.fill();
  }
  // the path: worn flagstones from the near edge round the lake to the steps
  stroke(PATH, 5, rgba(C.slateD, 0.6));
  stroke(PATH, 4, C.path);
  for (let i = 0; i < PATH.length; i += 1) {
    const [x, z] = PATH[i];
    for (let j = 0; j < 2; j++) {
      const ox = (r() - 0.5) * 2.4, oz = (r() - 0.5) * 1.2;
      g.fillStyle = r() < 0.5 ? C.pathL : shade(C.path, 0.05); g.strokeStyle = rgba(C.slateD, 0.8); g.lineWidth = 0.12;
      g.beginPath(); g.ellipse(x + ox, z + oz, 0.7 + r() * 0.5, 0.5 + r() * 0.3, r() * 3, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }
  // the forecourt before the door: a half-round of flags
  {
    const [dx, dz] = SPOTS.door;
    g.fillStyle = C.path; g.beginPath(); g.ellipse(dx, dz + 6, 13, 6, 0, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 60; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      const x = dx + Math.cos(a) * 12 * d, z = dz + 6 + Math.sin(a) * 5.5 * d;
      g.fillStyle = r() < 0.5 ? C.pathL : shade(C.path, -0.05); g.strokeStyle = rgba(C.slateD, 0.8); g.lineWidth = 0.12;
      g.beginPath(); g.rect(x - 0.9, z - 0.6, 1.6 + r() * 0.6, 1.1 + r() * 0.3); g.fill(); g.stroke();
    }
    // the door's light on the flags (the ground's glow)
    const gr = gg.createRadialGradient(dx, dz + 3, 0, dx, dz + 3, 16);
    gr.addColorStop(0, "rgba(110,170,255,0.55)"); gr.addColorStop(0.5, "rgba(70,120,220,0.2)"); gr.addColorStop(1, "rgba(40,80,180,0)");
    gg.fillStyle = gr; gg.fillRect(dx - 16, dz - 13, 32, 32);
  }
  // roots and leaf litter under the trees, glowing specks of fungus in the moss
  for (const [tx, tz] of [SPOTS.treeW, SPOTS.treeE]) {
    for (let i = 0; i < 9; i++) {
      const a = r() * Math.PI * 2, L = 4 + r() * 6;
      g.strokeStyle = rgba("#1c2026", 0.75); g.lineWidth = 0.5 + r() * 0.4; g.beginPath(); g.moveTo(tx, tz);
      g.quadraticCurveTo(tx + Math.cos(a) * L * 0.5 + (r() - 0.5) * 2, tz + Math.sin(a) * L * 0.5, tx + Math.cos(a) * L, tz + Math.sin(a) * L); g.stroke();
    }
    for (let i = 0; i < 40; i++) {
      const x = tx + (r() - 0.5) * 18, z = tz + (r() - 0.3) * 12;
      if (inLake(x, z)) continue;
      const col = r() < 0.6 ? "#a07ce8" : "#5ad0c0";
      gg.fillStyle = col; gg.globalAlpha = 0.5 + r() * 0.5; gg.beginPath(); gg.arc(x, z, 0.15 + r() * 0.2, 0, Math.PI * 2); gg.fill();
      g.fillStyle = col; g.beginPath(); g.arc(x, z, 0.12 + r() * 0.15, 0, Math.PI * 2); g.fill();
    }
    gg.globalAlpha = 1;
  }
  // grass and moss tufts, small stones
  for (let i = 0; i < 3000; i++) {
    const [x, z] = at();
    if (fromShore(x, z) < 2 || inLake(x, z)) continue;
    if (r() < 0.9) { g.strokeStyle = rgba(r() < 0.5 ? C.mossL : C.mossD, 0.55); g.lineWidth = 0.08; g.beginPath(); g.moveTo(x, z); g.lineTo(x + (r() - 0.5) * 0.3, z + 0.35 + r() * 0.35); g.stroke(); }
    else { g.fillStyle = rgba(r() < 0.5 ? C.slateL : C.slateD, 0.8); g.beginPath(); g.ellipse(x, z, 0.15 + r() * 0.2, 0.1 + r() * 0.12, r() * 3, 0, Math.PI * 2); g.fill(); }
  }
  // the paper shows through the print
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "multiply";
  const pat = g.createPattern(sheet, "repeat");
  pat.setTransform(new DOMMatrix().scale((5 * k) / sheet.width));
  g.fillStyle = pat; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "source-over";
  return { canvas: c, glow: gc };
}

/** The lake: a tile of night-blue paper with faint ripple rings and a scatter of reflected stars. */
export function printExtra({ sheet }) {
  const size = 512, c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"), r = P2.rng(77);
  g.fillStyle = C.lake; g.fillRect(0, 0, size, size);
  const wrap = (fn) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) fn(dx, dy); };
  for (let i = 0; i < 14; i++) {
    const x = r() * size, y = r() * size, rad = 50 + r() * 110, col = r() < 0.6 ? C.lakeD : C.lakeL, a = 0.4;
    wrap((dx, dy) => { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2); });
  }
  // long low ripples
  for (let i = 0; i < 150; i++) {
    const x = r() * size, y = r() * size, w = 14 + r() * 26;
    wrap((dx, dy) => { g.strokeStyle = rgba("#4a6aa0", 0.6); g.lineWidth = 1.6; g.lineCap = "round"; g.beginPath(); g.moveTo(x + dx - w / 2, y + dy); g.quadraticCurveTo(x + dx, y + dy - 3, x + dx + w / 2, y + dy); g.stroke(); });
  }
  // stars in the water
  for (let i = 0; i < 40; i++) {
    const x = r() * size, y = r() * size;
    wrap((dx, dy) => { g.fillStyle = rgba("#cfe0ff", 0.4 + r() * 0.4); g.beginPath(); g.arc(x + dx, y + dy, 0.8 + r() * 1.1, 0, Math.PI * 2); g.fill(); });
  }
  g.globalCompositeOperation = "multiply";
  g.fillStyle = g.createPattern(sheet, "repeat"); g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "source-over";
  return { "water.webp": c };
}
