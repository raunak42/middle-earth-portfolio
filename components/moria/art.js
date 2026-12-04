// Moria's prints: every card's cut outline and its layered print, and the printed ground. BAKE TIME ONLY: run by
// app/dev/paper-bake (scripts/bake-paper.mjs) into public/paper/moria/. Visitors load the baked atlases, never this.
// Built with the papercraft kit's 2D printer (lib/papercraft/paperkit-2d.js, MIT): P.layer is a cut-paper layer
// (a short soft shadow under it, a pale lip on its lit edges), P.rim the printed cut edge.
import * as P2 from "@/lib/papercraft/paperkit-2d.js";
import {
  BRIDGE, CHASM_EAST, CHASM_PTS, CHASM_WEST, PATH_EAST, PATH_WEST, R_WALL, SPOTS, bandOf, bridgeY, chasmHalf, distToLine,
} from "./layout";

const { shade, mix, rgba } = P2;

export const C = {
  ink: "#1d1220",
  slate: "#3d3846", slateD: "#2b2733", flag: "#4a4452", flagL: "#5a5262", grout: "#1e1a24",
  stone: "#6f6878", stoneL: "#938a9c", stoneD: "#4b4456",
  rock: "#5e4c48", rockL: "#80685e", rockD: "#3c2e2e", rockV: "#4c4458",
  fire: "#ff5a14", fireM: "#ff9a2e", fireL: "#ffd66e", fireW: "#fff2c0", ember: "#ff3a0c", lava: "#3a1410",
  cream: "#efe0c2", wood: "#7a4a2c", woodD: "#4e2e1a", woodL: "#a06a40",
  crystal: "#7fa8f0", crystalL: "#d6ecff", crystalD: "#3e5aa0",
  bronze: "#a8743a", iron: "#5a6070", ironL: "#8a92a2",
  gate: "#cfe2ff",
};
// the key in print space: the fire is to the west (left) and a little up
const LIGHT = [-0.72, 0.69];

// ---- shapes -----------------------------------------------------------------------------------------------------
export const peak = (w, h, lean = 0.15, n = 28) => {
  const p = [[w / 2, 0]];
  for (let i = 1; i < n; i++) {
    const t = i / n, x = w / 2 - t * w, k = Math.min(1, Math.abs(x / (w / 2) - lean));
    p.push([x, h * (1 - Math.pow(k, 1.7)) * (0.95 + 0.05 * Math.sin(t * 11))]);
  }
  p.push([-w / 2, 0]);
  return p;
};
export const mound = (r, w, h, lobes = 6, depth = 0.18) => P2.shape.mound(r, { w, h, lobes, depth });
export const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const foldBottom = (box) => (x0, y0, x1, y1) => Math.abs(y0 - box.y0) < 1e-4 * box.h && Math.abs(y1 - box.y0) < 1e-4 * box.h;
const foldTop = (box) => (x0, y0, x1, y1) => Math.abs(y0 - box.y1) < 1e-4 * box.h && Math.abs(y1 - box.y1) < 1e-4 * box.h;

/** The kit's makeCard finish: contact darkening at the fold, then the printed cut edge (none along the fold). */
export function finish(P, { contact = 0.14, height = 0.5, fold = "bottom", rim = 1, width = 0.07 } = {}) {
  const { box, g } = P;
  if (contact > 0 && fold === "bottom") {
    const gr = g.createLinearGradient(0, box.y0, 0, box.y0 + height);
    gr.addColorStop(0, `rgba(30,14,24,${contact})`); gr.addColorStop(1, "rgba(30,14,24,0)");
    g.fillStyle = gr; g.fillRect(box.x0 - 1, box.y0 - 1, box.w + 2, height + 1);
  }
  if (rim) P.rim({ width: width * rim, light: LIGHT, skip: fold === "bottom" ? foldBottom(box) : fold === "top" ? foldTop(box) : null });
}

// ---- paints -----------------------------------------------------------------------------------------------------
export function paintRock(base, { facets = 2, cracks = 3, moss = false } = {}) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.2), shade(base, -0.14), -0.7); P.felt(1.1);
    // a lit top facet and one or two faces turned from the fire (the darker diagonal bands of a folded card)
    const cut = (x) => [[x, box.y1 + 1], [x + box.w * 0.1, box.y0 + box.h * 0.6], [x + box.w * 0.22, box.y0 + box.h * 0.3], [x + box.w * 0.3, box.y0 - 1]];
    for (let f = 0; f < facets; f++) {
      const a0 = box.x0 + box.w * (0.36 + f * 0.24 + r() * 0.08), b0 = a0 + box.w * (0.12 + r() * 0.05);
      P.layer([...cut(a0), ...cut(b0).reverse()], shade(base, -0.3 - f * 0.08), { lip: 0, shadow: 0.5, shade: 0.3, felt: 1 });
      P.layer([...cut(b0), [box.x1 + 1, box.y0 - 1], [box.x1 + 1, box.y1 + 1]], shade(base, -0.12 - f * 0.06), { lip: 0, shadow: 0, shade: 0.25, felt: 1 });
    }
    P.layer(P2.shape.mound(r, { w: box.w * 0.55, h: box.h * 0.24, lobes: 4, depth: 0.2 }).map(([x, y]) => [x + box.x0 + box.w * 0.34, box.y1 - box.h * 0.36 + y]), shade(base, 0.22), { lip: 1, shadow: 0.6, shade: 0 });
    P.draw((g) => {
      g.strokeStyle = rgba(shade(base, -0.6), 0.55); g.lineWidth = Math.max(box.h * 0.018, P.px * 1.4); g.lineCap = "round";
      for (let k = 0; k < cracks; k++) {
        let x = box.x0 + box.w * (0.2 + r() * 0.6), y = box.y0 + box.h * (0.2 + r() * 0.5);
        g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 4; s++) { x += (r() - 0.5) * box.w * 0.14; y += (r() - 0.3) * box.h * 0.14; g.lineTo(x, y); }
        g.stroke();
      }
    });
    if (moss) P.marks("dab", { color: "#5a6a4a", alpha: 0.6, size: 0.06, density: 0.25, region: { ...box, y0: box.y0 + box.h * 0.55 } });
    P.marks("dot", { color: shade(base, -0.5), alpha: 0.45, size: 0.03, density: 0.5 });
    P.marks("dot", { color: shade(base, 0.45), alpha: 0.4, size: 0.022, density: 0.3 });
    P.innerShade(shade(base, -0.7), { alpha: 0.38, blurPx: 10, dx: 0.03, dy: -0.04 });
    finish(P);
  };
}

/** Masonry: dressed blocks with chisel lines, a pale lit lip on each block. */
function paintBlocks(base, { rows = 3, rune = false } = {}) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.12), shade(base, -0.18), 0.4); P.felt(0.8);
    const rh = box.h / rows;
    for (let k = 0; k < rows; k++) {
      const n = 1 + Math.floor(r() * 2), off = r() * 0.3;
      P.layer((g) => {
        for (let i = 0; i < n + 1; i++) {
          const x0 = box.x0 + box.w * ((i - off) / n) + 0.04, x1 = box.x0 + box.w * ((i + 1 - off) / n) - 0.04;
          g.fillStyle = shade(base, (r() - 0.5) * 0.16);
          g.fillRect(x0, box.y0 + k * rh + 0.04, x1 - x0, rh - 0.08);
        }
      }, base, { lip: 0.9, shadow: 0.7, shade: 0.5 });
    }
    P.marks("hatch", { color: shade(base, -0.45), alpha: 0.18, size: 0.05, angle: 0.4 });
    if (rune) P.draw((g) => runeMark(g, box.x0 + box.w * 0.5, box.y0 + box.h * 0.5, Math.min(box.w, box.h) * 0.22, shade(base, 0.35), r));
    P.innerShade(shade(base, -0.7), { alpha: 0.4, blurPx: 9 });
    finish(P);
  };
}

/** An angular dwarf rune: a few straight strokes, Cirth-like (never real letters). */
function runeMark(g, x, y, s, color, r) {
  g.strokeStyle = color; g.lineWidth = s * 0.16; g.lineCap = "square";
  g.beginPath(); g.moveTo(x, y - s); g.lineTo(x, y + s);
  const kind = Math.floor(r() * 4);
  if (kind === 0) { g.moveTo(x, y + s * 0.4); g.lineTo(x + s * 0.6, y + s); g.moveTo(x, y - s * 0.1); g.lineTo(x + s * 0.6, y + s * 0.5); }
  else if (kind === 1) { g.moveTo(x - s * 0.6, y + s * 0.6); g.lineTo(x, y); g.lineTo(x + s * 0.6, y + s * 0.6); }
  else if (kind === 2) { g.moveTo(x, y + s * 0.7); g.lineTo(x - s * 0.55, y + s * 0.2); g.lineTo(x, y - s * 0.3); }
  else { g.moveTo(x - s * 0.5, y + s); g.lineTo(x + s * 0.5, y - s); }
  g.stroke();
}

/** A carved pillar of Dwarrowdelf: plinth, fluted shaft, a rune band, a flaring capital that the dark swallows. */
function pillarShape(h, w) {
  const b = w * 1.5, c = w * 1.55;
  return [[-b / 2, 0], [b / 2, 0], [b / 2, 0.9], [b * 0.42, 0.9], [b * 0.42, 1.6], [w / 2, 1.8], [w / 2, h * 0.36], [w * 0.56, h * 0.37], [w * 0.56, h * 0.42], [w / 2, h * 0.43],
    [w / 2, h * 0.86], [c / 2, h * 0.94], [c / 2, h], [-c / 2, h], [-c / 2, h * 0.94], [-w / 2, h * 0.86], [-w / 2, h * 0.43], [-w * 0.56, h * 0.42], [-w * 0.56, h * 0.37], [-w / 2, h * 0.36],
    [-w / 2, 1.8], [-b * 0.42, 1.6], [-b * 0.42, 0.9], [-b / 2, 0.9]];
}
function paintPillar(base, h, w) {
  return (P) => {
    const { r } = P;
    P.gradient(shade(base, 0.08), shade(base, -0.3), 0); P.felt(0.9);
    // the shaft's flutes: alternating lit and turned strips
    const n = 5;
    P.layer((g) => {
      for (let i = 0; i < n; i++) {
        const x0 = -w / 2 + (i / n) * w, x1 = x0 + w / n * 0.55;
        g.fillStyle = i < n / 2 ? shade(base, 0.14 - i * 0.03) : shade(base, -0.06 - (i - n / 2) * 0.05);
        g.fillRect(x0, 1.9, x1 - x0, h * 0.84 - 1.9);
      }
    }, base, { lip: 0.7, shadow: 0.6, shade: 0.4 });
    // plinth steps and the capital, laid as their own layers
    P.layer((g) => { g.fillStyle = shade(base, 0.1); g.fillRect(-w * 0.75, 0, w * 1.5, 0.9); g.fillStyle = shade(base, 0.02); g.fillRect(-w * 0.63, 0.9, w * 1.26, 0.7); }, base, { lip: 1, shadow: 0.9, shade: 0.5 });
    P.layer((g) => { g.fillStyle = shade(base, -0.05); poly(g, [[-w / 2, h * 0.86], [w / 2, h * 0.86], [w * 0.78, h * 0.94], [w * 0.78, h], [-w * 0.78, h], [-w * 0.78, h * 0.94]]); }, base, { lip: 0.8, shadow: 0.8, shade: 0.5 });
    // the rune band: a pale collar with angular marks
    P.layer((g) => { g.fillStyle = shade(base, 0.18); g.fillRect(-w * 0.56, h * 0.37, w * 1.12, h * 0.05); }, base, { lip: 1, shadow: 1, shade: 0.5, rim: 0.6 });
    P.draw((g) => { for (let i = 0; i < 4; i++) runeMark(g, -w * 0.38 + i * w * 0.25, h * 0.395, h * 0.012, shade(base, -0.45), r); });
    // knotwork zigzag on the capital
    P.draw((g) => {
      g.strokeStyle = rgba(shade(base, 0.3), 0.75); g.lineWidth = w * 0.05; g.beginPath();
      for (let i = 0; i <= 8; i++) { const x = -w * 0.7 + i * w * 0.175, y = h * 0.955 + (i % 2 ? 0.25 : -0.25); if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    });
    P.marks("tick", { color: shade(base, -0.5), alpha: 0.22, size: 0.08, angle: 0.2 });
    P.innerShade(shade(base, -0.75), { alpha: 0.45, blurPx: 12, dx: 0.06, dy: -0.01 });
    finish(P, { height: 1.2 });
  };
}

/** A broken pillar: the lower part of one, snapped at a jagged angle. */
function brokenPillarShape(r, h, w) {
  const b = w * 1.5, pts = [[-b / 2, 0], [b / 2, 0], [b / 2, 0.9], [b * 0.42, 0.9], [b * 0.42, 1.6], [w / 2, 1.8]];
  const top = h * (0.75 + r() * 0.2), k = 7;
  pts.push([w / 2, top]);
  for (let i = 1; i < k; i++) pts.push([w / 2 - (i / k) * w, top + (i % 2 ? 0.6 + r() * 0.5 : -0.2 - r() * 0.3) * w * 0.4 + (i / k - 0.5) * w * 0.6]);
  pts.push([-w / 2, top + w * 0.35], [-w / 2, 1.8], [-b * 0.42, 1.6], [-b * 0.42, 0.9], [-b / 2, 0.9]);
  return pts;
}

/** Fire: three nested tongues (red, orange, gold), every one a cut layer; the glow map lights them. */
function flameShape(r, w, h, tongues = 3) {
  return P2.fromDrawing((g) => {
    for (let i = 0; i < tongues; i++) {
      const cx = (i - (tongues - 1) / 2) * w * 0.26 + (r() - 0.5) * w * 0.1, th = h * (i === Math.floor(tongues / 2) ? 1 : 0.62 + r() * 0.25), tw = w * 0.42;
      g.beginPath(); g.moveTo(cx - tw / 2, 0.02);
      g.bezierCurveTo(cx - tw * 0.7, th * 0.35, cx - tw * 0.1, th * 0.55, cx + (r() - 0.5) * tw * 0.4, th);
      g.bezierCurveTo(cx + tw * 0.3, th * 0.6, cx + tw * 0.75, th * 0.35, cx + tw / 2, 0.02);
      g.closePath(); g.fill();
    }
    g.beginPath(); g.ellipse(0, h * 0.14, w * 0.5, h * 0.13, 0, 0, Math.PI * 2); g.fill();
  }, { w: w * 1.7, h: h * 1.15, res: 60, name: "flame" });
}
function paintFlame(seedTint = 0) {
  return (P) => {
    const { box, pts } = P;
    P.fill(mix(C.fire, C.ember, seedTint));
    const inner = (k, dy) => pts.map(([x, y]) => [x * k, box.y0 + (y - box.y0) * k * 0.94 + dy]);
    P.layer(inner(0.78, 0), C.fireM, { lip: 0.6, shadow: 0.7, shade: 0, lipColor: "#ffe9b0" });
    P.layer(inner(0.5, 0), C.fireL, { lip: 0.6, shadow: 0.6, shade: 0, lipColor: "#fff6d8" });
    P.layer(inner(0.26, 0), C.fireW, { lip: 0, shadow: 0.4, shade: 0 });
    P.glow((g) => {
      g.globalAlpha = 0.75; g.fillStyle = C.fire; poly(g, pts);
      g.globalAlpha = 0.95; g.fillStyle = C.fireM; poly(g, inner(0.78, 0));
      g.globalAlpha = 1; g.fillStyle = C.fireL; poly(g, inner(0.5, 0));
      g.fillStyle = "#fff4d0"; poly(g, inner(0.26, 0));
    });
    finish(P, { contact: 0, rim: 0.8, width: 0.05 });
  };
}

function stalagmiteShape(r, w, h) {
  const pts = [[w / 2, 0]];
  const n = 14;
  for (let i = 1; i < n; i++) { const t = i / n, y = t * h, half = (w / 2) * Math.pow(1 - t, 1.25) * (1 + 0.08 * Math.sin(t * 17 + r() * 6)); pts.push([half + (r() - 0.5) * 0.08, y]); }
  pts.push([0.04, h]);
  for (let i = n - 1; i > 0; i--) { const t = i / n, y = t * h, half = (w / 2) * Math.pow(1 - t, 1.25) * (1 + 0.08 * Math.sin(t * 13 + 2)); pts.push([-half + (r() - 0.5) * 0.08, y]); }
  pts.push([-w / 2, 0]);
  return pts;
}
function paintStalagmite(base) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.16), shade(base, -0.2), -0.5); P.felt(1);
    // drip rings: pale bands, each a layer with a lip
    const k = 4 + Math.floor(r() * 3);
    for (let i = 0; i < k; i++) {
      const y = box.y0 + box.h * (0.12 + (i / k) * 0.72);
      P.layer((g) => { g.beginPath(); g.ellipse(0, y, box.w * 0.7, box.h * 0.022, 0, 0, Math.PI * 2); g.fill(); }, shade(base, 0.14 - i * 0.02), { lip: 0.9, shadow: 0.7, shade: 0.3 });
    }
    P.layer([[box.x0 + box.w * 0.55, box.y0 - 1], [box.x1 + 1, box.y0 - 1], [box.x0 + box.w * 0.5, box.y1 + 1]], shade(base, -0.25), { lip: 0, shadow: 0.3, shade: 0.2 });
    P.marks("dot", { color: shade(base, 0.4), alpha: 0.35, size: 0.04, density: 0.4 });
    P.innerShade(shade(base, -0.7), { alpha: 0.35, blurPx: 8 });
    finish(P);
  };
}

function crystalShape() {
  return P2.fromDrawing((g) => {
    const shards = [[0, 2.2, 0.55, 0], [-0.6, 1.4, 0.42, -0.35], [0.62, 1.6, 0.42, 0.3], [-1.05, 0.8, 0.32, -0.6], [1.0, 0.9, 0.3, 0.55]];
    for (const [x, h, w, a] of shards) {
      g.save(); g.translate(x * 0.9, 0); g.rotate(-a * 0.6);
      g.beginPath(); g.moveTo(-w / 2, 0.2); g.lineTo(-w / 2, h * 0.78); g.lineTo(0, h); g.lineTo(w / 2, h * 0.78); g.lineTo(w / 2, 0.2); g.closePath(); g.fill(); g.restore();
    }
    g.beginPath(); g.ellipse(0, 0.3, 1.3, 0.28, 0, 0, Math.PI * 2); g.fill();
  }, { w: 3.8, h: 2.8, res: 70, name: "crystal" });
}
function paintCrystal() {
  return (P) => {
    const { box } = P;
    P.gradient(C.crystalL, C.crystal, -0.4); P.felt(0.5);
    P.layer([[box.x0 + box.w * 0.5, box.y0 - 1], [box.x1 + 1, box.y0 - 1], [box.x1 + 1, box.y1 + 1], [box.x0 + box.w * 0.55, box.y1 + 1]], C.crystalD, { lip: 0, shadow: 0.4, shade: 0.3, alpha: 0.75 });
    P.marks("hatch", { color: "#ffffff", alpha: 0.25, size: 0.08, angle: 1.2 });
    P.layer((g) => { g.fillStyle = C.rockD; g.beginPath(); g.ellipse(0, 0.3, 1.35, 0.3, 0, 0, Math.PI * 2); g.fill(); }, C.rockD, { lip: 0.8, shadow: 0.8 });
    P.glow((g) => { g.globalAlpha = 0.55; g.fillStyle = "#7fb0ff"; g.fillRect(box.x0, box.y0 + box.h * 0.25, box.w, box.h * 0.75); g.globalAlpha = 0.9; g.fillStyle = "#cfe6ff"; g.fillRect(-0.12, box.y0 + box.h * 0.4, 0.24, box.h * 0.5); });
    finish(P, { width: 0.05 });
  };
}

export function paintWood(base, { planks = 1, vertical = true } = {}) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.15), shade(base, -0.2), -0.6); P.felt(0.9);
    P.marks("hatch", { color: shade(base, -0.4), alpha: 0.35, size: 0.04, angle: vertical ? 1.5708 : 0.02 });
    if (planks > 1) P.draw((g) => { g.fillStyle = shade(base, -0.5); for (let i = 1; i < planks; i++) { const t = i / planks; if (vertical) g.fillRect(box.x0 + box.w * t - 0.02, box.y0, 0.04, box.h); else g.fillRect(box.x0, box.y0 + box.h * t - 0.02, box.w, 0.04); } });
    P.innerShade(shade(base, -0.7), { alpha: 0.35, blurPx: 6 });
    finish(P, { width: 0.05 });
    void r;
  };
}

/**
 * The signposts (the things a visitor clicks hang from them): warm honey wood, lit down one edge, with grain, iron
 * bands and an ink outline like the room's own drawn pieces, so they read as part of that art and catch the eye.
 * pts: the post's outline (the ink follows it).
 */
export function paintSignpost(base, pts) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.28), shade(base, -0.12), -0.4); P.felt(0.6);
    P.draw((g) => {
      // grain: long wavering strokes, darker
      g.strokeStyle = rgba(shade(base, -0.45), 0.55); g.lineCap = "round";
      for (let i = 0; i < 26; i++) {
        let x = box.x0 + r() * box.w, y = box.y0 + r() * box.h;
        const vert = r() < 0.75; g.lineWidth = 0.035 + r() * 0.03; g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 6; k++) { if (vert) { y += 0.7; x += (r() - 0.5) * 0.06; } else { x += 0.7; y += (r() - 0.5) * 0.06; } g.lineTo(x, y); }
        g.stroke();
      }
      // the lit edge down the post's left side and along the arm's top
      g.fillStyle = rgba(shade(base, 0.55), 0.55); g.fillRect(-0.32, 0, 0.16, box.y1);
      // iron bands round the post where the arm joins and near the foot
      g.fillStyle = "#3a2a22";
      for (const y of [box.y1 - 1.35, 1.2]) g.fillRect(-0.4, y, 0.8, 0.22);
      g.fillStyle = rgba("#c8b8a0", 0.7);
      for (const y of [box.y1 - 1.35, 1.2]) for (const x of [-0.2, 0.2]) { g.beginPath(); g.arc(x, y + 0.11, 0.045, 0, Math.PI * 2); g.fill(); }
      // the ink outline
      g.strokeStyle = "#2a160c"; g.lineWidth = 0.18; g.lineJoin = "round";
      g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke();
    });
    finish(P, { width: 0.04 });
  };
}
/** The signpost: a post with an arm; the sign hangs from the arm's end on its own rope. */
export function signPostShape(h, arm) {
  return [[-0.32, 0], [0.32, 0], [0.32, h - 1.0], [arm, h - 1.0], [arm, h - 0.45], [arm + 0.25, h - 0.3], [arm, h - 0.15], [-0.32, h - 0.15], [-0.45, h], [-0.55, h - 0.1], [-0.32, h - 0.45]];
}

function shieldShape() { return P2.fromDrawing((g) => { g.beginPath(); g.arc(0, 1.05, 1.0, 0, Math.PI * 2); g.fill(); g.fillRect(-0.15, 0, 0.3, 0.2); }, { w: 2.2, h: 2.2, res: 70, name: "shield" }); }
function paintShield() {
  return (P) => {
    const { r } = P;
    P.fill(C.bronze); P.felt(0.8);
    P.layer((g) => { g.beginPath(); g.arc(0, 1.05, 0.82, 0, Math.PI * 2); g.fill(); }, "#7a3a2a", { lip: 0.9, shadow: 0.8, shade: 0.4 });
    P.layer((g) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.beginPath(); g.moveTo(0, 1.05); g.arc(0, 1.05, 0.82, a, a + 0.22); g.closePath(); g.fill(); } }, shade(C.bronze, 0.1), { lip: 0.7, shadow: 0.5 });
    P.layer((g) => { g.beginPath(); g.arc(0, 1.05, 0.28, 0, Math.PI * 2); g.fill(); }, C.ironL, { lip: 1, shadow: 1, shade: 0.5, rim: 0.8 });
    P.draw((g) => runeMark(g, 0, 1.05, 0.13, C.ink, r));
    P.innerShade("#2a1408", { alpha: 0.35, blurPx: 8 });
    finish(P, { width: 0.05 });
  };
}
function axeShape() {
  return P2.fromDrawing((g) => {
    g.save(); g.rotate(-0.25);
    g.fillRect(-0.09, 0, 0.18, 2.6);
    g.beginPath(); g.moveTo(0.05, 2.55); g.quadraticCurveTo(0.9, 2.9, 1.05, 2.2); g.quadraticCurveTo(0.7, 2.0, 0.05, 1.95); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(-0.05, 2.5); g.quadraticCurveTo(-0.55, 2.6, -0.6, 2.2); g.quadraticCurveTo(-0.4, 2.05, -0.05, 2.05); g.closePath(); g.fill();
    g.restore();
  }, { w: 4.2, h: 3.2, res: 70, name: "axe" });
}
function paintAxe() {
  return (P) => {
    const { box } = P;
    P.fill(C.wood);
    P.layer((g) => { g.save(); g.rotate(-0.25); g.beginPath(); g.moveTo(0.05, 2.55); g.quadraticCurveTo(0.9, 2.9, 1.05, 2.2); g.quadraticCurveTo(0.7, 2.0, 0.05, 1.95); g.closePath(); g.fill(); g.beginPath(); g.moveTo(-0.05, 2.5); g.quadraticCurveTo(-0.55, 2.6, -0.6, 2.2); g.quadraticCurveTo(-0.4, 2.05, -0.05, 2.05); g.closePath(); g.fill(); g.restore(); }, C.ironL, { lip: 1, shadow: 0.9, shade: 0.5, rim: 0.7 });
    P.marks("hatch", { color: C.woodD, alpha: 0.4, size: 0.05, angle: 1.3, region: { ...box, y1: box.y0 + box.h * 0.65 } });
    finish(P, { width: 0.045 });
  };
}

function brazierShape() {
  return P2.fromDrawing((g) => {
    g.beginPath(); g.moveTo(-0.9, 0); g.lineTo(-0.7, 0); g.lineTo(-0.15, 1.5); g.lineTo(-0.4, 1.5); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(0.9, 0); g.lineTo(0.7, 0); g.lineTo(0.15, 1.5); g.lineTo(0.4, 1.5); g.closePath(); g.fill();
    g.fillRect(-0.12, 0, 0.24, 1.5);
    g.fillRect(-0.75, 1.35, 1.5, 0.3); g.fillRect(-0.3, 1.5, 0.6, 0.7);
    g.beginPath(); g.moveTo(-1.15, 2.2); g.quadraticCurveTo(0, 1.0, 1.15, 2.2); g.closePath(); g.fill();
    g.fillRect(-1.2, 2.1, 2.4, 0.22);
    for (const [x, hh] of [[-0.6, 1.4], [-0.1, 2.2], [0.5, 1.6], [0.05, 1.1]]) { g.beginPath(); g.moveTo(x - 0.42, 2.2); g.quadraticCurveTo(x - 0.4, 2.2 + hh * 0.6, x + 0.05, 2.2 + hh); g.quadraticCurveTo(x + 0.35, 2.2 + hh * 0.45, x + 0.42, 2.2); g.closePath(); g.fill(); }
  }, { w: 2.6, h: 4.6, res: 70, name: "brazier" });
}
function paintBrazier() {
  return (P) => {
    const { box } = P;
    P.fill(C.iron); P.felt(0.6);
    const fireY = 2.2;
    P.layer((g) => { g.beginPath(); g.moveTo(-1.15, 2.2); g.quadraticCurveTo(0, 1.0, 1.15, 2.2); g.closePath(); g.fill(); g.fillRect(-1.2, 2.1, 2.4, 0.22); }, C.bronze, { lip: 1, shadow: 1, shade: 0.5, rim: 0.6 });
    P.draw((g) => { g.fillStyle = rgba(C.ink, 0.5); for (let i = 0; i < 5; i++) g.fillRect(-0.9 + i * 0.42, 1.65, 0.08, 0.45); });
    const flames = (g) => { for (const [x, hh] of [[-0.6, 1.4], [-0.1, 2.2], [0.5, 1.6], [0.05, 1.1]]) { g.beginPath(); g.moveTo(x - 0.42, fireY); g.quadraticCurveTo(x - 0.4, fireY + hh * 0.6, x + 0.05, fireY + hh); g.quadraticCurveTo(x + 0.35, fireY + hh * 0.45, x + 0.42, fireY); g.closePath(); g.fill(); } };
    P.layer(flames, C.fire, { lip: 0.6, shadow: 0.5, shade: 0, lipColor: "#ffe2a0" });
    P.layer((g) => { g.save(); g.translate(0, fireY); g.scale(0.62, 0.6); g.translate(0, -fireY); flames(g); g.restore(); }, C.fireL, { lip: 0.4, shadow: 0.4, shade: 0 });
    P.glow((g) => { g.fillStyle = C.fireM; g.globalAlpha = 0.95; flames(g); g.fillStyle = C.fireW; g.save(); g.translate(0, fireY); g.scale(0.5, 0.5); g.translate(0, -fireY); flames(g); g.restore(); });
    finish(P, { width: 0.045 });
    void box;
  };
}

/** A hanging lip of the chasm: rock strata, darker and hotter downward; the fold is its TOP edge (y = 0). */
function lipShape(r, w, h) {
  const pts = [[-w / 2, 0], [w / 2, 0]];
  const n = 18;
  for (let i = 0; i <= n; i++) { const t = i / n, x = w / 2 - t * w; pts.push([x, -h * (0.62 + 0.38 * Math.abs(Math.sin(t * 9.3 + r() * 2))) * (0.85 + r() * 0.15)]); }
  return pts;
}
function paintLip(base) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.05), mix(base, "#3a1208", 0.5), 0); P.felt(1);
    const bands = 5;
    for (let i = 0; i < bands; i++) {
      const y = box.y1 - (i + 0.6) * (box.h / bands);
      P.layer((g) => { g.beginPath(); g.moveTo(box.x0 - 1, y); for (let x = box.x0; x <= box.x1 + 1; x += box.w / 12) g.lineTo(x, y + Math.sin(x * 0.9 + i) * box.h * 0.03 + (r() - 0.5) * box.h * 0.02); g.lineTo(box.x1 + 1, y - box.h * 0.08); g.lineTo(box.x0 - 1, y - box.h * 0.08); g.closePath(); g.fill(); }, mix(shade(base, -0.1 - i * 0.05), "#5a1a0c", i * 0.12), { lip: 0.8, shadow: 0.8, shade: 0.3 });
    }
    P.marks("tick", { color: shade(base, -0.5), alpha: 0.3, size: 0.04, angle: 0.15 });
    P.glow((g) => {
      const gr = g.createLinearGradient(0, box.y0, 0, box.y0 + box.h * 0.75);
      gr.addColorStop(0, "rgba(255,90,20,0.6)"); gr.addColorStop(0.35, "rgba(255,70,16,0.12)"); gr.addColorStop(1, "rgba(255,60,10,0)");
      g.fillStyle = gr; g.fillRect(box.x0 - 1, box.y0 - 1, box.w + 2, box.h + 2);
    });
    P.rim({ width: 0.08, light: [0, -1], skip: foldTop(box) });
  };
}

/** A ledge far down inside the chasm: a torn scrap of dark rock lying flat, lit at its rim by the fire. */
function ledgeShape(r, w, d) { return P2.roughen(P2.shape.cloud ? P2.shape.cloud(r, { w, h: d, puffs: 6 }) : mound(r, w, d, 6, 0.3), r, { amp: Math.min(w, d) * 0.05 }); }
function paintLedge(base) {
  return (P) => {
    const { box, pts } = P;
    P.gradient(shade(base, 0.1), shade(base, -0.3), 0.5); P.felt(1.2);
    P.marks("dab", { color: shade(base, -0.4), alpha: 0.5, size: 0.08, density: 0.5 });
    P.glow((g) => { g.strokeStyle = "rgba(255,90,20,0.8)"; g.lineWidth = Math.min(box.w, box.h) * 0.12; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); });
    P.rim({ width: 0.12, light: LIGHT });
  };
}

/** The bridge's side: a slender arch, deck line on top, voussoirs radiating; the fire lights it from below. */
function bridgeSideShape() {
  const n = 40, S = BRIDGE.span, top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = (u - 0.5) * S, y = bridgeY(u);
    top.push([x, y + 0.08]);
    const thick = 0.55 + 2.6 * Math.pow(Math.abs(2 * u - 1), 3.2);
    bot.push([x, y - thick]);
  }
  // the ends sink into the rock of each lip: square them off a little below the floor
  return [[-S / 2, -2.4], ...bot.slice(1, -1), [S / 2, -2.4], ...top.reverse()];
}
function paintBridgeSide() {
  return (P) => {
    const { box, r } = P;
    const base = C.stone;
    P.gradient(shade(base, 0.05), shade(base, -0.25), 0); P.felt(0.9);
    // voussoirs: radial joints along the arch
    P.layer((g) => {
      const n = 26, S = BRIDGE.span;
      for (let i = 0; i < n; i++) {
        const u0 = i / n, u1 = (i + 1) / n, x0 = (u0 - 0.5) * S + 0.04, x1 = (u1 - 0.5) * S - 0.04;
        g.fillStyle = shade(base, (r() - 0.5) * 0.14 + (i % 2 ? 0.04 : -0.02));
        g.beginPath(); g.moveTo(x0, bridgeY(u0) + 0.1); g.lineTo(x1, bridgeY(u1) + 0.1); g.lineTo(x1, bridgeY(u1) - 3.5); g.lineTo(x0, bridgeY(u0) - 3.5); g.closePath(); g.fill();
      }
    }, base, { lip: 0.8, shadow: 0.6, shade: 0.4 });
    // a pale coping along the deck line
    P.layer((g) => { g.beginPath(); const S = BRIDGE.span; for (let i = 0; i <= 40; i++) { const u = i / 40; g.lineTo((u - 0.5) * S, bridgeY(u) + 0.08); } for (let i = 40; i >= 0; i--) { const u = i / 40; g.lineTo((u - 0.5) * S, bridgeY(u) - 0.28); } g.closePath(); g.fill(); }, shade(base, 0.22), { lip: 1, shadow: 0.9, shade: 0.4 });
    P.glow((g) => {
      const gr = g.createLinearGradient(0, box.y0, 0, box.y0 + box.h * 0.8);
      gr.addColorStop(0, "rgba(255,96,24,0.55)"); gr.addColorStop(0.5, "rgba(255,80,20,0.12)"); gr.addColorStop(1, "rgba(255,80,20,0)");
      g.fillStyle = gr; g.fillRect(box.x0 - 1, box.y0 - 1, box.w + 2, box.h + 2);
    });
    P.innerShade(shade(base, -0.7), { alpha: 0.35, blurPx: 8 });
    P.rim({ width: 0.07, light: LIGHT });
  };
}
function paintDeck() {
  return (P) => {
    const { box, r } = P;
    const base = shade(C.stone, 0.06);
    P.gradient(shade(base, 0.1), shade(base, -0.12), 1.2); P.felt(0.9);
    P.layer((g) => { const n = 3; for (let i = 0; i < n; i++) { g.fillStyle = shade(base, (r() - 0.5) * 0.14); g.fillRect(box.x0 + (i / n) * box.w + 0.03, box.y0 + 0.06, box.w / n - 0.06, box.h - 0.12); } }, base, { lip: 0.8, shadow: 0.6, shade: 0.4 });
    P.marks("dot", { color: shade(base, -0.4), alpha: 0.35, size: 0.04, density: 0.5 });
    P.rim({ width: 0.05, light: LIGHT });
  };
}

/** Far rock: long jagged silhouettes for the back wall and the side walls of the hall, printed coarse (blurred). */
function ridgeShape(r, w, h, jag = 0.35) {
  const pts = [[w / 2, 0]];
  const n = Math.round(w / 1.6);
  for (let i = 1; i < n; i++) { const t = i / n, x = w / 2 - t * w; pts.push([x, h * (0.55 + 0.45 * Math.abs(Math.sin(t * 7.1 + r() * 0.8)) - jag * r() * 0.4) + Math.sin(t * 23) * h * 0.04]); }
  pts.push([-w / 2, 0]);
  return pts;
}
function paintRidge(base, { strata = 4 } = {}) {
  return (P) => {
    const { box, r } = P;
    P.gradient(shade(base, 0.12), shade(base, -0.25), 0.2); P.felt(1);
    for (let i = 0; i < strata; i++) {
      const y = box.y0 + box.h * (0.12 + (i / strata) * 0.7);
      P.layer((g) => { g.beginPath(); g.moveTo(box.x0 - 1, y); for (let x = box.x0; x <= box.x1 + 1; x += box.w / 30) g.lineTo(x, y + Math.sin(x * 0.4 + i * 2) * box.h * 0.03 + (r() - 0.5) * box.h * 0.02); g.lineTo(box.x1 + 1, y - box.h * 0.05); g.lineTo(box.x0 - 1, y - box.h * 0.05); g.closePath(); g.fill(); }, shade(base, -0.08 - i * 0.03), { lip: 0.7, shadow: 0.7, shade: 0.3 });
    }
    P.marks("tick", { color: shade(base, -0.5), alpha: 0.25, size: 0.03, angle: 0.25 });
    P.innerShade(shade(base, -0.7), { alpha: 0.4, blurPx: 14 });
    finish(P, { height: 2, width: 0.12 });
  };
}

/** The way out: a carved doorway in the east wall with the cold light of the morning beyond. */
function gateShape() {
  return [[-9, 0], [9, 0], [9, 13], [6.8, 15.6], [3, 17.2], [-3, 17.4], [-7, 15.8], [-9, 13.5]];
}
function paintGate() {
  return (P) => {
    const { box, r } = P;
    const base = C.stoneD;
    P.gradient(shade(base, 0.1), shade(base, -0.3), 0.3); P.felt(1);
    // the carved frame: posts and a lintel of big blocks
    P.layer((g) => { g.fillRect(-5.2, 0, 10.4, 12.4); }, shade(base, 0.12), { lip: 1, shadow: 1, shade: 0.5, rim: 0.6 });
    // the opening: daylight
    const door = (g) => { g.beginPath(); g.moveTo(-3.6, 0); g.lineTo(-3.6, 8); g.lineTo(0, 11); g.lineTo(3.6, 8); g.lineTo(3.6, 0); g.closePath(); g.fill(); };
    P.layer(door, "#4e6898", { lip: 0, shadow: 1.2, shade: 0.6 });
    P.layer((g) => { g.save(); g.translate(0, 0); g.scale(0.7, 0.62); door(g); g.restore(); }, "#8eaad6", { lip: 0, shadow: 0.6, shade: 0 });
    P.draw((g) => { for (let i = 0; i < 6; i++) runeMark(g, -4.2 + i * 1.7, 13.2, 0.45, shade(base, 0.35), r); });
    P.marks("brick", { color: shade(base, -0.5), alpha: 0.35, size: 0.05, region: { x0: box.x0, x1: box.x1, y0: 12.5, y1: box.y1 } });
    P.glow((g) => { g.fillStyle = "#2c4a8a"; g.globalAlpha = 0.7; door(g); g.globalAlpha = 1; g.fillStyle = "#6f94d4"; g.save(); g.scale(0.7, 0.62); door(g); g.restore(); });
    P.innerShade(shade(base, -0.7), { alpha: 0.4, blurPx: 12 });
    finish(P, { height: 1.5, width: 0.09 });
  };
}

// ---- laminated cutouts of the existing art (Gandalf, the Balrog, the Experience sign) ----------------------------
/** Trace an image's alpha into a cut outline `height` units tall (base on y = 0), centred on x = 0. */
export function traceArt(img, height, { res = 60, grow = 1.5, name = "", flip = false } = {}) {
  const k = height / img.height, w = img.width * k;
  const pts = P2.fromDrawing((g) => {
    g.save(); g.scale(flip ? -1 : 1, -1);
    if (grow > 0) { g.shadowColor = "#000"; g.shadowBlur = grow; }
    g.drawImage(img, -w / 2, -height, w, height);
    g.restore();
  }, { w: w * 1.04 + 0.1, h: height * 1.02 + 0.05, res, simplify: 0.9, name });
  return { pts, w, h: height };
}
/** Draw the art in shape units (y up, base on 0). */
export function drawArt(g, img, w, h, flip = false) { g.save(); g.scale(flip ? -1 : 1, -1); g.drawImage(img, -w / 2, -h, w, h); g.restore(); }
/** The art laid on paper: fibre and tooth through it, the cut edge printed round it. The bake keeps its holes. */
export function paintArt(img, w, h, { rim = 0.06, glow = null, flip = false } = {}) {
  return (P) => {
    P.draw((g) => drawArt(g, img, w, h, flip));
    finish(P, { contact: 0.1, height: 0.35, rim: 1, width: rim });
    if (glow === "self") P.glow((gc) => { gc.globalAlpha = 0.9; drawArt(gc, img, w, h, flip); });
    else if (glow) P.glow((gc) => glow(gc, w, h));
  };
}

/**
 * The room's Balrog: each piece's picture as the room lays it (its top-left corner O, its right edge A and its down
 * edge B, in room units on the Balrog's own plane: x to the viewer's right, y up, the body's centre at 0), and how
 * far in front of the body it stands. Read off the room model.
 */
const BALROG_PARTS = [
  { key: "left_hand", O: [-0.879, 0.594], A: [1.884, 1.762], B: [1.757, -1.889], layer: "back", d: -0.227 },
  { key: "balrog_wing", O: [-2.438, 4.186], A: [3.311, -0.625], B: [-0.82, -4.448], layer: "back", d: -0.011 },
  { key: "balrog_body", O: [-2.413, 2.413], A: [4.827, 0], B: [0, -4.827], layer: "back", d: 0 },
  { key: "whip", O: [-2.39, 3.839], A: [7.36, 0.339], B: [0.339, -7.364], layer: "whip", d: 0.186 },
  { key: "right_hand", O: [-0.936, 2.304], A: [2.432, -1.064], B: [-1.064, -2.432], layer: "front", d: 0.2 },
  { key: "balrog_head", O: [-0.016, 2.842], A: [2.409, -0.296], B: [-0.296, -2.409], layer: "front", d: 0.258 },
];
/** the Balrog's frame (all three layers) is this many card units tall */
export const BALROG_HEIGHT = 12;
/** The three layers drawn into canvases of one size, cropped together to what any of them covers. */
function composeBalrog(art) {
  const PX = 220; // px per room unit
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of BALROG_PARTS) for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const x = q.O[0] + q.A[0] * u + q.B[0] * v, y = q.O[1] + q.A[1] * u + q.B[1] * v;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const W = Math.ceil((x1 - x0) * PX), H = Math.ceil((y1 - y0) * PX);
  const out = {};
  for (const layer of ["back", "whip", "front"]) {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    for (const q of BALROG_PARTS.filter((p) => p.layer === layer).sort((a, b) => a.d - b.d)) {
      // image unit square -> room plane -> canvas px (y down)
      g.setTransform(q.A[0] * PX, -q.A[1] * PX, q.B[0] * PX, -q.B[1] * PX, (q.O[0] - x0) * PX, (y1 - q.O[1]) * PX);
      g.drawImage(art[q.key], 0, 0, 1, 1);
    }
    out[layer] = c;
  }
  // one crop for all three, so they stay in register
  let cx0 = W, cy0 = H, cx1 = 0, cy1 = 0;
  for (const c of Object.values(out)) {
    const d = c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 24) { if (x < cx0) cx0 = x; if (x > cx1) cx1 = x; if (y < cy0) cy0 = y; if (y > cy1) cy1 = y; }
  }
  const m = 4; cx0 = Math.max(0, cx0 - m); cy0 = Math.max(0, cy0 - m); cx1 = Math.min(W - 1, cx1 + m); cy1 = Math.min(H - 1, cy1 + m);
  for (const k of Object.keys(out)) {
    const o = document.createElement("canvas"); o.width = cx1 - cx0 + 1; o.height = cy1 - cy0 + 1;
    o.getContext("2d").drawImage(out[k], cx0, cy0, o.width, o.height, 0, 0, o.width, o.height);
    out[k] = o;
  }
  return out;
}

/** Crop an image to its alpha's bounding box (a few px of margin). */
export function cropAlpha(img) {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const m = 4; x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(c.width - 1, x1 + m); y1 = Math.min(c.height - 1, y1 + m);
  const o = document.createElement("canvas"); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext("2d").drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

// ---- the print list -----------------------------------------------------------------------------------------------
/**
 * Every print the scene uses: { id, pts, paint, ppu, fold, alpha, effects }. `art` = images by name from the GLB.
 * Variants of a kind share a prefix (rock0, rock1, ...); the layout picks among them.
 */
export function moriaPrints(art) {
  const out = [];
  const add = (id, pts, paint, o = {}) => out.push({ id, pts, paint, ppu: o.ppu ?? 40, fold: o.fold ?? "bottom", alpha: !!o.alpha, mask: o.mask ?? null, effects: o.effects ?? 1, seed: o.seed ?? out.length * 37 + 11 });
  let r = P2.rng(7);
  // rocks: low cards, chunky, six variants in two tones
  for (let i = 0; i < 7; i++) {
    const w = 3 + r() * 3, h = w * (0.5 + r() * 0.3), base = [C.rock, C.rockV, mix(C.rock, C.rockV, 0.5)][i % 3];
    add(`rock${i}`, P2.roughen(i % 2 ? mound(r, w, h, 4 + (i % 3), 0.12) : peak(w, h, 0.2 + r() * 0.3), r, { amp: Math.min(w, h) * 0.02 }), paintRock(base, { facets: 1 + (i % 2), moss: false }), { ppu: 44 });
  }
  // big foreground boulders (blurred near the lens: printed coarser)
  for (let i = 0; i < 3; i++) { const w = 9 + r() * 5, h = w * (0.55 + r() * 0.2); add(`boulder${i}`, P2.roughen(peak(w, h, 0.1 + r() * 0.3), r, { amp: w * 0.012 }), paintRock(C.rockD, { facets: 2, cracks: 5 }), { ppu: 16, effects: 0 }); }
  // rubble: dressed blocks, some with a rune
  for (let i = 0; i < 5; i++) {
    const w = 1.6 + r() * 1.8, h = 0.9 + r() * 1.1;
    const pts = [[-w / 2, 0], [w / 2, 0], [w / 2, h * (0.75 + r() * 0.25)], [w * (0.2 + r() * 0.2), h], [-w / 2 + r() * 0.3, h * (0.85 + r() * 0.15)]];
    add(`rubble${i}`, P2.roughen(pts, r, { amp: 0.03 }), paintBlocks(i % 2 ? C.stone : C.stoneD, { rows: 1 + (i % 2), rune: i % 2 === 0 }), { ppu: 48 });
  }
  // pillars: tall crosses
  for (let i = 0; i < 3; i++) { const h = 30 + i * 3, w = 2.6 + (i % 2) * 0.4; add(`pillar${i}`, pillarShape(h, w), paintPillar([C.stone, shade(C.stone, -0.08), C.stoneL][i], h, w), { ppu: 22 }); }
  for (let i = 0; i < 3; i++) { const w = 2.6 + r() * 0.3, h = 5 + r() * 5; add(`stump${i}`, brokenPillarShape(r, h, w), paintPillar(C.stone, h / 0.8, w), { ppu: 36 }); }
  // stalagmites
  for (let i = 0; i < 4; i++) { const w = 1.4 + r() * 1.2, h = 3.5 + r() * 4.5; add(`stalag${i}`, stalagmiteShape(r, w, h), paintStalagmite([C.rockV, C.rock][i % 2]), { ppu: 40 }); }
  // fire
  for (let i = 0; i < 6; i++) { const w = 1.6 + r() * 1.4, h = 3 + r() * 3.5; add(`flame${i}`, flameShape(r, w, h, 3 + (i % 2)), paintFlame(r() * 0.6), { ppu: 36 }); }
  for (let i = 0; i < 2; i++) add(`crystal${i}`, crystalShape(), paintCrystal(), { ppu: 48 });
  add("shield", shieldShape(), paintShield(), { ppu: 56 });
  add("axe", axeShape(), paintAxe(), { ppu: 56 });
  add("brazier", brazierShape(), paintBrazier(), { ppu: 56 });
  { const pts = signPostShape(11, 3.6); add("signpost", pts, paintSignpost("#a8703a", pts), { ppu: 44 }); }
  // the chasm's lips and ledges, the fire far below
  for (let i = 0; i < 4; i++) add(`lip${i}`, lipShape(r, 9, 7 + r() * 3), paintLip([C.rock, C.rockV, C.rockD, C.rock][i]), { ppu: 26, fold: "top" });
  for (let i = 0; i < 3; i++) add(`ledge${i}`, ledgeShape(r, 7 + r() * 4, 3 + r() * 2), paintLedge(C.rockD), { ppu: 20, fold: "none" });
  add("lava", P2.shape.rect(16, 24).map(([x, y]) => [x, y]), (P) => {
    const { box, r: rr } = P;
    P.fill("#ff5a14");
    // crust floating on the flow: elongated, uneven rafts drifting along the card's length (the chasm's), with wide
    // bright runs between them, no grid
    const plates = [];
    for (let k = 0; k < 70; k++) {
      const cx = box.x0 + rr() * box.w, cy = box.y0 + rr() * box.h;
      const rx = 0.35 + Math.pow(rr(), 1.6) * 1.9, ry = rx * (1.4 + rr() * 1.8), ang = (rr() - 0.5) * 0.5;
      const pts = [];
      for (let q = 0; q < 11; q++) {
        const t = (q / 11) * Math.PI * 2, f = 0.78 + rr() * 0.3;
        const x = Math.cos(t) * rx * f, y = Math.sin(t) * ry * f;
        pts.push([cx + x * Math.cos(ang) - y * Math.sin(ang), cy + x * Math.sin(ang) + y * Math.cos(ang)]);
      }
      plates.push(pts);
    }
    // the hottest runs: thin bright threads along the flow
    P.layer((g) => {
      g.strokeStyle = "#ffc060"; g.lineCap = "round";
      for (let k = 0; k < 9; k++) {
        let x = box.x0 + rr() * box.w; g.lineWidth = 0.12 + rr() * 0.25; g.beginPath(); g.moveTo(x, box.y0 - 1);
        for (let y = box.y0; y <= box.y1 + 1; y += 1.2) { x += (rr() - 0.5) * 0.9; g.lineTo(x, y); }
        g.stroke();
      }
    }, "#ffc060", { lip: 0, shadow: 0, shade: 0 });
    P.layer((g) => { for (const p of plates) { g.fillStyle = mix("#2a0e0a", "#4e1a10", rr()); poly(g, p); } }, "#2a0e0a", { lip: 0.8, shadow: 0.5, shade: 0.3, lipColor: "#ff9a40" });
    P.glow((g) => { g.fillStyle = "#c84a14"; g.fillRect(box.x0 - 1, box.y0 - 1, box.w + 2, box.h + 2); g.fillStyle = "#000"; for (const p of plates) poly(g, p.map(([x, y]) => [x, y])); });
  }, { ppu: 10, fold: "none", effects: 1 });
  // the bridge
  add("bridgeSide", bridgeSideShape(), paintBridgeSide(), { ppu: 32, fold: "none" });
  for (let i = 0; i < 3; i++) add(`deck${i}`, P2.shape.rect(BRIDGE.span / 10 + 0.06, BRIDGE.width), paintDeck(), { ppu: 40, fold: "none" });
  // walls of rock: the back wall's three sails and the side walls of the hall
  for (let i = 0; i < 3; i++) add(`backwall${i}`, ridgeShape(r, 70, 26 - i * 5), paintRidge(shade(C.rockV, -0.15 + i * 0.1), { strata: 5 }), { ppu: 8, effects: 0 });
  add("gate", gateShape(), paintGate(), { ppu: 22 });
  // the existing art as laminated cutouts (the user's own drawings, from the room model)
  const part = (key, id, height, o = {}) => {
    if (!art[key]) return;
    const img = cropAlpha(art[key]);
    const { pts, w, h } = traceArt(img, height, { name: id, flip: !!o.flip });
    add(id, pts, paintArt(img, w, h, o), { ppu: o.ppu ?? 70, alpha: true, fold: o.fold ?? "bottom", mask: { img, w, h, flip: !!o.flip } });
  };
  // Gandalf faces the Balrog (west): mirrored. His staff's crystal glows.
  part("gandalf", "gandalf", 4.7, {
    flip: true, ppu: 110, rim: 0.05,
    glow: (gc, w, h) => { gc.beginPath(); gc.ellipse(w / 2 - w * 0.075, h * 0.93, w * 0.05, h * 0.06, 0, 0, Math.PI * 2); gc.fill(); },
  });
  // the Balrog: the room's six pieces put together as the room has them, in three layers sharing one frame (back:
  // wing, left arm, body; the whip; front: head, right arm), so the scene stacks them without having to place them
  if (BALROG_PARTS.every((q) => art[q.key])) {
    const layers = composeBalrog(art);
    const frame = (id, img, o) => {
      const { pts, w, h } = traceArt(img, BALROG_HEIGHT, { name: id });
      add(id, pts, paintArt(img, w, h, o), { ppu: o.ppu, alpha: true, fold: "none", mask: { img, w, h, flip: false } });
    };
    frame("balrogBack", layers.back, { ppu: 60 });
    frame("balrogWhip", layers.whip, { ppu: 50, glow: "self" });
    frame("balrogFront", layers.front, { ppu: 70 });
  }
  part("sign", "signBoard", 7.2, { fold: "none", ppu: 64, rim: 0.05 });
  return out;
}

// ---- the printed ground --------------------------------------------------------------------------------------------
/** The ground sheet: the quadrant drawn square in (a, b) = (-x - z, x - z) / sqrt 2, a, b in 0..R_WALL. */
export function printGround({ size = 2048, sheet, glowSize = 1024 }) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d");
  const gc = document.createElement("canvas"); gc.width = gc.height = glowSize;
  const gg = gc.getContext("2d");
  gg.fillStyle = "#000"; gg.fillRect(0, 0, glowSize, glowSize);
  const S = R_WALL, k = size / S, kg = glowSize / S, q = Math.SQRT1_2;
  // local (x, z) -> sheet px: px = k (-x - z)/sqrt2, py = k (x - z)/sqrt2
  const toLocal = (ctx, kk) => ctx.setTransform(-kk * q, kk * q, -kk * q, -kk * q, 0, 0);
  const r = P2.rng(4242);
  toLocal(g, k);
  g.fillStyle = C.slateD; g.fillRect(-200, -200, 400, 400);
  // watercolour blotches at three scales (the kit's washes)
  const wash = (n, r0, r1, a, cols) => { for (let i = 0; i < n; i++) { const a0 = r() * S, b0 = r() * S, x = (b0 - a0) * q, z = -(a0 + b0) * q, rad = r0 + r() * (r1 - r0), col = cols[Math.floor(r() * cols.length)]; const gr = g.createRadialGradient(x, z, 0, x, z, rad); gr.addColorStop(0, rgba(col, a * 0.6)); gr.addColorStop(0.78, rgba(col, a)); gr.addColorStop(0.92, rgba(shade(col, -0.2), a * 1.1)); gr.addColorStop(1, rgba(col, 0)); g.fillStyle = gr; g.fillRect(x - rad, z - rad, 2 * rad, 2 * rad); } };
  wash(40, 8, 22, 0.35, [C.slate, "#3a3040", "#2f2a3a"]);
  wash(160, 2, 7, 0.25, [C.slate, C.flag, "#3e3238"]);
  // flagstones: a dwarf hall's floor, big square tiles, each a little different, a pale lip on the lit edge
  const T = 6.2;
  for (let tz = -100; tz < 6; tz += T) for (let tx = -100; tx < 100; tx += T) {
    const cx = tx + T / 2, cz = tz + T / 2;
    if (Math.abs(cx) > -cz + 8 || Math.hypot(cx, cz) > S + 6) continue;
    const dCh = distToLine(cx, cz, CHASM_PTS);
    if (dCh < 6.5 && r() < 0.8) continue; // the floor is broken at the chasm's edge
    if (r() < 0.06) continue; // a missing tile
    const tone = r(), col = mix(C.flag, tone < 0.5 ? C.slate : C.flagL, Math.abs(tone - 0.5) * 1.4);
    const inset = 0.18 + r() * 0.08, j = () => (r() - 0.5) * 0.25;
    const pts = [[tx + inset + j(), tz + inset + j()], [tx + T - inset + j(), tz + inset + j()], [tx + T - inset + j(), tz + T - inset + j()], [tx + inset + j(), tz + T - inset + j()]];
    g.fillStyle = col; g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.fill();
    g.strokeStyle = rgba(shade(col, 0.35), 0.55); g.lineWidth = 0.16; g.beginPath(); g.moveTo(pts[3][0], pts[3][1]); g.lineTo(pts[0][0], pts[0][1]); g.lineTo(pts[1][0], pts[1][1]); g.stroke();
    g.strokeStyle = rgba(C.grout, 0.6); g.lineWidth = 0.12; g.beginPath(); g.moveTo(pts[1][0], pts[1][1]); g.lineTo(pts[2][0], pts[2][1]); g.lineTo(pts[3][0], pts[3][1]); g.stroke();
    if (r() < 0.22) { g.strokeStyle = rgba(C.grout, 0.7); g.lineWidth = 0.09; g.beginPath(); let x = cx + (r() - 0.5) * T * 0.6, z = cz + (r() - 0.5) * T * 0.6; g.moveTo(x, z); for (let s = 0; s < 4; s++) { x += (r() - 0.5) * 2.2; z += (r() - 0.5) * 2.2; g.lineTo(x, z); } g.stroke(); }
    if (r() < 0.07) { g.save(); g.translate(cx, cz); g.scale(1, -1); g.globalAlpha = 0.55; runeMark(g, 0, 0, 0.9, shade(col, 0.4), r); g.restore(); }
  }
  // the roads: worn smoother stone, paler, with grit
  for (const path of [PATH_WEST, PATH_EAST]) {
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = rgba("#6a6070", 0.55); g.lineWidth = 5.2; g.beginPath(); path.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    g.strokeStyle = rgba("#7d7282", 0.4); g.lineWidth = 3; g.stroke();
    for (let i = 0; i < path.length * 26; i++) { const [x, z] = path[Math.floor(r() * path.length)]; g.fillStyle = r() < 0.6 ? rgba("#2a2430", 0.5) : rgba("#a89cae", 0.5); g.beginPath(); g.ellipse(x + (r() - 0.5) * 5, z + (r() - 0.5) * 5, 0.09, 0.07, 0, 0, Math.PI * 2); g.fill(); }
  }
  // scorch round the Balrog, and the fissures his fire has opened toward the chasm (they glow)
  const [bx, bz] = SPOTS.balrog;
  { const gr = g.createRadialGradient(bx, bz, 0, bx, bz, 14); gr.addColorStop(0, "rgba(14,6,10,0.85)"); gr.addColorStop(0.55, "rgba(20,8,12,0.45)"); gr.addColorStop(1, "rgba(20,8,12,0)"); g.fillStyle = gr; g.fillRect(bx - 15, bz - 15, 30, 30); }
  toLocal(gg, kg);
  const fissure = (x, z, ang, len) => {
    const pts = [[x, z]];
    for (let s = 0; s < 7; s++) { ang += (r() - 0.5) * 0.9; x += Math.cos(ang) * len / 7; z += Math.sin(ang) * len / 7; pts.push([x, z]); }
    for (const [ctx, w0, col] of [[g, 0.38, "#1a0a08"], [g, 0.14, "#a83818"], [gg, 0.5, "rgba(255,80,20,0.22)"], [gg, 0.14, "rgba(255,170,80,0.7)"]]) {
      ctx.strokeStyle = col; ctx.lineCap = "round"; ctx.lineJoin = "round";
      for (let i = 0; i < pts.length - 1; i++) { ctx.lineWidth = w0 * (1 - i / pts.length * 0.8); ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[i + 1][0], pts[i + 1][1]); ctx.stroke(); }
    }
  };
  for (let i = 0; i < 5; i++) fissure(bx + (r() - 0.5) * 3, bz + (r() - 0.5) * 3, (i / 5) * Math.PI * 2 + r() * 0.6, 4 + r() * 4);
  for (let i = 0; i < 2; i++) fissure(bx + 3, bz + (r() - 0.5) * 4, -0.1 + (r() - 0.5) * 0.6, 6 + r() * 2);
  // the chasm's rim: scorched, lit from below (glow), embers scattered near it
  for (const lip of [CHASM_WEST, CHASM_EAST]) {
    g.lineCap = "round"; g.lineJoin = "round";
    g.strokeStyle = "rgba(16,8,12,0.7)"; g.lineWidth = 5; g.beginPath(); lip.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.stroke();
    g.strokeStyle = "rgba(70,24,16,0.8)"; g.lineWidth = 1.6; g.stroke();
    gg.lineCap = "round"; gg.lineJoin = "round";
    gg.strokeStyle = "rgba(255,70,16,0.12)"; gg.lineWidth = 1.6; gg.beginPath(); lip.forEach(([x, z], i) => (i ? gg.lineTo(x, z) : gg.moveTo(x, z))); gg.stroke();
    gg.strokeStyle = "rgba(255,120,40,0.35)"; gg.lineWidth = 0.3; gg.stroke();
  }
  for (let i = 0; i < 260; i++) {
    const [x0, z0] = CHASM_PTS[Math.floor(r() * CHASM_PTS.length)], t = CHASM_PTS.findIndex((p) => p[0] === x0 && p[1] === z0) / CHASM_PTS.length;
    const off = (chasmHalf(t) + 0.5 + Math.pow(r(), 2) * 9) * (r() < 0.5 ? -1 : 1), x = x0 + off, z = z0 + (r() - 0.5) * 2, rad = 0.06 + r() * 0.12;
    const hot = r() < 0.3;
    g.fillStyle = hot ? "#c8501e" : rgba("#1a0a08", 0.6); g.beginPath(); g.arc(x, z, rad, 0, Math.PI * 2); g.fill();
    if (hot && r() < 0.5) { gg.fillStyle = "rgba(255,138,48,0.6)"; gg.beginPath(); gg.arc(x, z, rad, 0, Math.PI * 2); gg.fill(); }
  }
  // grit and dust in drifts
  const mask = P2.tileNoise(128, 7, r);
  for (let i = 0; i < 26000; i++) {
    const a0 = r() * S, b0 = r() * S;
    if (mask[(Math.floor((a0 / S) * 127) * 128) + Math.floor((b0 / S) * 127)] < 0.55 && r() > 0.08) continue;
    const x = (b0 - a0) * q, z = -(a0 + b0) * q;
    g.fillStyle = r() < 0.5 ? rgba("#8a7e92", 0.45) : rgba("#16121a", 0.5); g.beginPath(); g.ellipse(x, z, 0.06 + r() * 0.08, 0.05 + r() * 0.05, r() * 3, 0, Math.PI * 2); g.fill();
  }
  // the fire at the chasm's bottom, printed where the ground has its hole: the scene lays the chasm's floor with this
  // same print (one sheet, nothing overlapping), so it shows only down there
  {
    const rl = P2.rng(9090);
    const band = bandOf(CHASM_PTS, (t) => chasmHalf(t) * 0.8);
    toLocal(g, k);
    g.save(); g.beginPath(); band.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); g.clip();
    toLocal(gg, kg);
    gg.save(); gg.beginPath(); band.forEach(([x, z], i) => (i ? gg.lineTo(x, z) : gg.moveTo(x, z))); gg.closePath(); gg.clip();
    g.fillStyle = "#ff5a14"; g.fillRect(-200, -200, 400, 400);
    gg.fillStyle = "rgba(255,110,40,0.85)"; gg.fillRect(-200, -200, 400, 400);
    // crust rafting on the flow: dark plates drawn out along the chasm, the bright runs between them
    for (let i = 0; i < 260; i++) {
      const j = Math.floor(rl() * (CHASM_PTS.length - 1)), [x0, z0] = CHASM_PTS[j], [x1, z1] = CHASM_PTS[j + 1];
      const ang = Math.atan2(z1 - z0, x1 - x0), w = chasmHalf(j / (CHASM_PTS.length - 1));
      const off = (rl() - 0.5) * w * 1.5, x = x0 - Math.sin(ang) * off, z = z0 + Math.cos(ang) * off;
      const rx = 0.5 + Math.pow(rl(), 1.5) * 2.2, ry = rx * (0.35 + rl() * 0.3);
      for (const [ctx, col] of [[g, rl() < 0.5 ? "#3a1410" : "#4a1a10"], [gg, "rgba(0,0,0,0.75)"]]) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, z, rx, ry, ang + (rl() - 0.5) * 0.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    for (let i = 0; i < 4; i++) {
      const o = (rl() - 0.5) * 1.2;
      for (const [ctx, col, lw] of [[g, "#ffb050", 0.18], [gg, "rgba(255,190,100,0.55)", 0.2]]) {
        ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.beginPath();
        CHASM_PTS.forEach(([x, z], q) => { const t = q / (CHASM_PTS.length - 1), w = chasmHalf(t) * (o + Math.sin(q * 0.21 + i * 2) * 0.15); (q ? ctx.lineTo : ctx.moveTo).call(ctx, x + w * 0.7, z); });
        ctx.stroke();
      }
    }
    g.restore(); gg.restore();
  }
  // the paper shows through the print
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = "multiply";
  const pat = g.createPattern(sheet, "repeat");
  pat.setTransform(new DOMMatrix().scale((5 * k) / sheet.width));
  g.fillStyle = pat; g.fillRect(0, 0, size, size);
  g.globalCompositeOperation = "source-over";
  void BRIDGE;
  return { canvas: c, glow: gc };
}
