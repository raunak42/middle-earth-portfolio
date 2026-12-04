"use client";
// Prints every card of a paper scene (?scene=moria|river|mellon|shire) and its ground with the papercraft kit, packs them into atlases and hands the files to
// scripts/bake-paper.mjs (window.__bake). Dev only. Visitors download the WebP files, never this code.
import { useEffect, useState } from "react";

type Rect = { x: number; y: number; w: number; h: number };
type Printed = {
  id: string;
  canvas: HTMLCanvasElement;
  glow: HTMLCanvasElement | null;
  box: { x0: number; y0: number; x1: number; y1: number };
  pts: [number, number][];
  mean: string;
  fold: string;
  alpha: boolean;
  ppu: number;
};

const GLB = "/models/portfolio_room_export_NEW_MASKED_020_AURA_BLEND.glb";
const ARTS: Record<string, Record<string, string>> = {
  river: {
    elder: "BAKE_elder", younger: "BAKE_younger", left_1: "BAKE_left_1", left_2: "BAKE_left_2",
    left_back_1: "BAKE_left_back_1", left_back_2: "BAKE_left_back_2", right_1: "BAKE_right_1", right_2: "BAKE_right_2",
    boat: "boat", paddle: "BAKE_paddle", reeds: "reeds", river_rock: "BAKE_river_rock", cloud: "BAKE_cloud_2",
    bird_1: "bird_1", bird_2: "bird_2", frodo_in_boat: "frodo_in_boat", rope: "BAKE_rope", contact: "clickable_contact_true",
  },
};
ARTS.mellon = {
  door: "BAKE_door", treeW: "mel-1-darkk", treeE: "mel-2-dark", tentA: "tentacle_one", tentB: "tentacle_two",
  mush: "dark_mush", mushBush: "mush_bush", vine: "vine", lily: "BAKE_lilly_pad", rider: "wraith",
};
ARTS.shire = {
  house: "BAKE_Shire_house", chimney: "BAKE_Shire_chimney", smoke: "chimney_smoke", clothes: "BAKE_Shire_clothes",
  fence: "BAKE_Shire_fence", cart: "BAKE_Shire_cart", lamp: "BAKE_Shire_lamp", mail: "BAKE_Shire_mail",
  flowerR: "flower_red", flowerW: "flower_white", flowerY: "flower_yellow", mushR: "mush_red", mushY: "mush_yellow",
  stone: "BAKE_Shire_PathStone_1", tree: "BAKE_Shire_tree", shrubL: "BAKE_ShrubL1", shrubXL: "BAKE_ShrubXL",
  grass: "BAKE_grass", bird: "bird", frodo: "frodo_standing", about: "clickable_about_new",
  projects: "clickable_projects", cloud: "BAKE_cloud_2",
};
ARTS.moria = {
  gandalf: "BAKE_gandalf",
  balrog_body: "BAKE_balrog_body",
  balrog_head: "BAKE_balrog_head",
  balrog_wing: "BAKE_balrog_wing",
  left_hand: "BAKE_left_hand",
  right_hand: "right_hand",
  whip: "whip",
  sign: "clickable_experience_cutout_no_white_trace",
};
const PAGE = 2048;
const PAD = 6;
const GLOW_DIV = 2;

async function glbImages(url: string, ART: Record<string, string>) {
  const buf = await (await fetch(url)).arrayBuffer();
  const dv = new DataView(buf);
  const len = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)));
  const bin = 20 + len + 8;
  const out: Record<string, HTMLImageElement> = {};
  for (const [key, name] of Object.entries(ART)) {
    const im = json.images.find((i: { name: string }) => i.name === name);
    if (!im) throw new Error("no image " + name);
    const bv = json.bufferViews[im.bufferView];
    const blob = new Blob([new Uint8Array(buf, bin + (bv.byteOffset || 0), bv.byteLength)], { type: im.mimeType });
    const img = new Image();
    img.src = URL.createObjectURL(blob);
    await img.decode();
    out[key] = img;
  }
  return out;
}

function shelfPack(items: { w: number; h: number; i: number }[], W: number) {
  const sorted = [...items].sort((a, b) => b.h - a.h);
  const pages: { rects: Map<number, Rect>; h: number }[] = [];
  let page = { rects: new Map<number, Rect>(), h: 0 };
  let x = 0, y = 0, rowH = 0;
  for (const it of sorted) {
    const w = it.w + PAD * 2, h = it.h + PAD * 2;
    if (x + w > W) { x = 0; y += rowH; rowH = 0; }
    if (y + h > W) { pages.push(page); page = { rects: new Map(), h: 0 }; x = 0; y = 0; rowH = 0; }
    page.rects.set(it.i, { x: x + PAD, y: y + PAD, w: it.w, h: it.h });
    x += w; rowH = Math.max(rowH, h); page.h = Math.max(page.h, y + h);
  }
  pages.push(page);
  return pages;
}

export default function Bake() {
  const [msg, setMsg] = useState("baking...");
  useEffect(() => {
    (async () => {
      const t0 = performance.now();
      const P2 = await import("@/lib/papercraft/paperkit-2d.js");
      const asked = new URLSearchParams(location.search).get("scene");
      const scene = asked === "river" || asked === "mellon" || asked === "shire" ? asked : "moria";
      const mod =
        scene === "river"
          ? await import("@/components/river/art.js").then((m) => ({ prints: m.riverPrints, printGround: m.printGround, drawArt: m.drawArt, extra: m.printExtra }))
          : scene === "shire"
            ? await import("@/components/shire/art.js").then((m) => ({ prints: m.shirePrints, printGround: m.printGround, drawArt: m.drawArt, extra: null }))
          : scene === "mellon"
            ? await import("@/components/mellon/art.js").then((m) => ({ prints: m.mellonPrints, printGround: m.printGround, drawArt: m.drawArt, extra: m.printExtra }))
            : await import("@/components/moria/art.js").then((m) => ({ prints: m.moriaPrints, printGround: m.printGround, drawArt: m.drawArt, extra: null }));
      const { printGround, drawArt } = mod;
      const art = await glbImages(GLB, ARTS[scene]);
      const sheet = P2.paperSheet({ size: 512, color: "#f2ece2", seed: 7 });
      const scale = Number(new URLSearchParams(location.search).get("scale") || 1);
      const prints = mod.prints(art);
      const printed: Printed[] = [];
      for (const p of prints) {
        const res = P2.printCard(p.pts, { pxPerUnit: p.ppu * scale, sheet: sheet as never, seed: p.seed, paint: p.paint, effects: p.effects, maxPx: 2000 });
        const c = res.canvas as HTMLCanvasElement;
        const g = c.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); // the printer leaves its shape-unit transform on the context
        const ppu = res.pxPerUnit;
        if (p.mask) {
          // keep the drawing's own holes (between the staff and the robe, inside a horn's curl, the rope's loop)
          const m = document.createElement("canvas"); m.width = c.width; m.height = c.height;
          const mg = m.getContext("2d")!;
          mg.setTransform(ppu, 0, 0, -ppu, -res.box.x0 * ppu, res.box.y1 * ppu);
          mg.shadowColor = "#000"; mg.shadowBlur = 1.5;
          drawArt(mg, p.mask.img, p.mask.w, p.mask.h, p.mask.flip);
          g.save(); g.globalCompositeOperation = "destination-in"; g.drawImage(m, 0, 0); g.restore();
        } else {
          // cut by geometry: bleed the mean colour past the cut so mipmaps never pull in black
          g.save(); g.globalCompositeOperation = "destination-over"; g.fillStyle = res.mean; g.fillRect(0, 0, c.width, c.height); g.restore();
        }
        printed.push({ id: p.id, canvas: c, glow: res.glow, box: res.box, pts: p.pts, mean: res.mean, fold: p.fold, alpha: !!p.alpha, ppu });
      }
      const pages = shelfPack(printed.map((p, i) => ({ w: p.canvas.width, h: p.canvas.height, i })), PAGE);
      const files: Record<string, string> = {};
      const manifest: Record<string, unknown> = { page: PAGE, glowDiv: GLOW_DIV, pages: pages.length, cards: {} as Record<string, unknown> };
      pages.forEach((pg, k) => {
        const H = Math.min(PAGE, Math.ceil(pg.h / 64) * 64);
        const c = document.createElement("canvas"); c.width = PAGE; c.height = H;
        const g = c.getContext("2d")!;
        const gc = document.createElement("canvas"); gc.width = PAGE / GLOW_DIV; gc.height = H / GLOW_DIV;
        const gg = gc.getContext("2d")!;
        gg.fillStyle = "#000"; gg.fillRect(0, 0, gc.width, gc.height);
        // a white swatch in the corner: card sides and backs sample it and take their colour from the vertices
        g.fillStyle = "#fff"; g.fillRect(PAGE - 16, H - 16, 16, 16);
        let glows = 0;
        for (const [i, r] of pg.rects) {
          const p = printed[i];
          // edge-extend each print into its padding (mip bleed), then the print itself
          if (!p.alpha) for (const [dx, dy] of [[-PAD, 0], [PAD, 0], [0, -PAD], [0, PAD]]) g.drawImage(p.canvas, r.x + dx, r.y + dy);
          g.drawImage(p.canvas, r.x, r.y);
          if (p.glow) { glows++; gg.drawImage(p.glow, r.x / GLOW_DIV, r.y / GLOW_DIV, r.w / GLOW_DIV, r.h / GLOW_DIV); }
          (manifest.cards as Record<string, unknown>)[p.id] = {
            page: k, rect: [r.x, r.y, r.w, r.h], box: [p.box.x0, p.box.y0, p.box.x1, p.box.y1],
            pts: p.pts.map(([x, y]) => [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000]),
            mean: p.mean, fold: p.fold, alpha: p.alpha, glow: !!p.glow,
          };
        }
        (manifest as Record<string, unknown>)[`pageH${k}`] = H;
        files[`cards${k}.webp`] = c.toDataURL("image/webp", 0.88);
        files[`glow${k}.webp`] = glows ? gc.toDataURL("image/webp", 0.85) : "";
        if (!glows) delete files[`glow${k}.webp`];
        (manifest as Record<string, unknown>)[`glow${k}`] = glows > 0;
        (manifest as Record<string, unknown>)[`white${k}`] = [PAGE - 8, H - 8];
      });
      const ground = printGround({ size: 2048, sheet, glowSize: 1024 });
      files["ground.webp"] = ground.canvas.toDataURL("image/webp", 0.86);
      if (ground.glow) files["ground-glow.webp"] = ground.glow.toDataURL("image/webp", 0.8);
      else manifest.groundGlow = false;
      // anything else the scene prints (the river's water)
      if (mod.extra) for (const [name, cv] of Object.entries(mod.extra({ sheet }) as Record<string, HTMLCanvasElement>)) files[name] = cv.toDataURL("image/webp", 0.86);
      // the paper's grain is the same in every scene: Moria's file serves them all
      if (scene === "moria") files["paper-n.webp"] = (P2.normalMap(sheet, 2) as HTMLCanvasElement).toDataURL("image/webp", 0.9);
      files["manifest.json"] = "data:application/json," + encodeURIComponent(JSON.stringify(manifest));
      const ms = Math.round(performance.now() - t0);
      (window as unknown as { __bake: unknown }).__bake = { files, ms, pages: pages.length };
      setMsg(`baked ${printed.length} prints into ${pages.length} pages in ${ms} ms`);
      // preview
      const box = document.getElementById("bake-preview")!;
      for (const [name, url] of Object.entries(files)) if (name.endsWith(".webp")) { const im = new Image(); im.src = url; im.title = name; im.style.cssText = "width:480px;background:#556;margin:4px"; box.appendChild(im); }
    })().catch((e) => { console.error(e); setMsg("bake failed: " + e); (window as unknown as { __bake: unknown }).__bake = { error: String(e?.stack || e) }; });
  }, []);
  return (
    <div style={{ padding: 16, fontFamily: "monospace", color: "#ddd", background: "#222", minHeight: "100vh", overflow: "auto" }}>
      <p id="bake-status">{msg}</p>
      <div id="bake-preview" />
    </div>
  );
}
