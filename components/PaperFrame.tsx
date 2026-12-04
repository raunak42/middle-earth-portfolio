"use client";
// Draws every frame. Outside the paper scenes: straight to the canvas, exactly as before (the room's own tone mapping,
// the canvas's MSAA). In and around Moria's table view: through the paper lens (lib/paper/post.ts), which fades in
// from a replica of the room's tone mapping, at a resolution held to a pixel budget and to the measured frame time.
// Also the frame cap: 60 fps while anything moves, 30 when the view has been still for a moment.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type * as THREE from "three";
import { PaperPost, type LensOptions } from "@/lib/paper/post";
import { MORIA_FRAME, sceneState } from "@/components/sceneState";

const S = MORIA_FRAME.scale;
// Moria's grade: a dark, hot hall. World-unit distances are the kit's (diorama units) times the diorama's scale.
const MORIA_LENS: Partial<LensOptions> = {
  focusBand: 0.36,
  ramp: 0.3,
  maxBlur: 14,
  exposure: 0.92,
  contrast: 1.12,
  saturation: 1.02,
  tint: [1.04, 0.98, 0.97],
  greenDesat: 0.3,
  shadowTint: "#24143a",
  shadowLift: 0.05,
  ao: 1.0,
  aoRadius: 1.6 * S,
  aoBias: 0.08 * S,
  aoTint: "#2a1222",
  edgeLine: 0.3,
  edgeLineColor: "#a48c9a",
  haze: "#3a2e4c",
  hazeStart: 22 * S,
  hazeEnd: 62 * S,
  hazeAmount: 0.5,
  vignette: 0.16,
  vignetteColor: "#120a1a",
  falloff: 0.1,
  falloffTint: 0.05,
  grain: 0.014,
};

// the lens's pixel budget (device pixels of the scene target); below it the scene is drawn smaller and scaled up
// the river: late afternoon, golden and saturated; a warm haze that the far mountains fade into
const RIVER_LENS: Partial<LensOptions> = {
  ...MORIA_LENS,
  exposure: 1.0,
  contrast: 1.1,
  saturation: 1.14,
  tint: [1.05, 1.0, 0.94],
  greenDesat: 0.06,
  shadowTint: "#2a3a66",
  shadowLift: 0.04,
  aoTint: "#2a3050",
  edgeLine: 0.25,
  edgeLineColor: "#7c6c5e",
  haze: "#eedcc4",
  hazeStart: 34 * S,
  hazeEnd: 96 * S,
  hazeAmount: 0.36,
  vignette: 0.16,
  vignetteColor: "#3a2a20",
};
// the Doors of Durin: night by the lake; deep blue shadows, a cold haze off the water, the door's light kept bright
const MELLON_LENS: Partial<LensOptions> = {
  ...MORIA_LENS,
  exposure: 1.12,
  contrast: 1.08,
  saturation: 1.0,
  tint: [0.96, 0.99, 1.05],
  greenDesat: 0,
  shadowTint: "#141c3a",
  shadowLift: 0.05,
  aoTint: "#10142a",
  edgeLine: 0.3,
  edgeLineColor: "#4a5a86",
  haze: "#2c3c66",
  hazeStart: 28 * S,
  hazeEnd: 95 * S,
  hazeAmount: 0.45,
  vignette: 0.3,
  vignetteColor: "#060818",
};
// the Shire: a summer morning; warm light, soft green shadows, a light haze toward the downs
const SHIRE_LENS: Partial<LensOptions> = {
  ...RIVER_LENS,
  exposure: 1.02,
  contrast: 1.05,
  saturation: 1.08,
  tint: [1.03, 1.0, 0.96],
  greenDesat: 0.05,
  shadowTint: "#2a4a3e",
  aoTint: "#2a3a26",
  edgeLineColor: "#7a6a50",
  haze: "#e8eed8",
  hazeStart: 32 * S,
  hazeEnd: 96 * S,
  hazeAmount: 0.22,
  // the back of the Shire is busy (the village on the downs, the woods): kept readable, not melted into the blur
  farGain: 0.45,
  vignette: 0.12,
  vignetteColor: "#2a3a20",
};
const LENSES: Record<string, Partial<LensOptions>> = { moria: MORIA_LENS, river: RIVER_LENS, mellon: MELLON_LENS, shire: SHIRE_LENS };

const BUDGET_DESKTOP = 3.0e6;
const BUDGET_PHONE = 1.1e6;
const MIN_SCALE = 0.5;
const ACTIVE_FPS = 60;
const IDLE_FPS = 30;
const IDLE_AFTER = 1.5; // s without camera motion or input

/** Lowers the lens's resolution while frames run late, raises it back while they are on time. */
function makeAdaptiveScale() {
  let scale = 1, slow = 0, fast = 0;
  return {
    reset() {
      slow = fast = 0;
    },
    update(dt: number, fps: number, cap: number) {
      scale = Math.min(scale, cap);
      if (dt > 0 && dt < 0.25) {
        const budget = 1 / fps;
        if (dt > budget * 1.35) slow += dt;
        else slow = Math.max(0, slow - dt * 0.5);
        if (dt < budget * 1.1) fast += dt;
        else fast = 0;
        if (slow > 0.6) {
          scale = Math.max(MIN_SCALE, scale * 0.88);
          slow = fast = 0;
        } else if (fast > 3) {
          scale = Math.min(cap, scale * 1.06);
          fast = 0;
        }
      }
      if (scale < cap * 0.5) scale = cap * 0.5;
      return Math.max(MIN_SCALE, Math.min(cap, scale));
    },
  };
}

/** Dev only: window.__paperBench = n times n frames (GPU-synced) and leaves the result in window.__paperBenchMs. */
function devBench(state: { scene: THREE.Scene; camera: THREE.Camera; gl: THREE.WebGLRenderer; clock: THREE.Clock }, post: PaperPost) {
  const w = window as unknown as { __paperBench?: number; __paperBenchMs?: unknown };
  if (!w.__paperBench) return;
  const n = w.__paperBench;
  w.__paperBench = 0;
  const ctx = state.gl.getContext();
  const px = new Uint8Array(4);
  const sync = () => ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px);
  sync();
  const el = state.gl.domElement;
  const t0 = performance.now();
  for (let i = 0; i < n; i++) post.render(state.scene, state.camera as THREE.PerspectiveCamera, state.clock.elapsedTime, sceneState.moria);
  sync();
  const t1 = performance.now();
  // the old way, for comparison: straight to the canvas (no lens)
  for (let i = 0; i < n; i++) {
    state.gl.setRenderTarget(null);
    state.gl.render(state.scene, state.camera);
  }
  sync();
  const direct = (performance.now() - t1) / n;
  const info = state.gl.info;
  w.__paperBenchMs = {
    msPerFrame: (t1 - t0) / n,
    directMs: direct,
    canvas: [el.width, el.height],
    target: [post.rtScene.width, post.rtScene.height],
    calls: info.render.calls,
    triangles: info.render.triangles,
    textures: info.memory.textures,
    geometries: info.memory.geometries,
    programs: info.programs?.length,
  };
}

export default function PaperFrame() {
  const gl = useThree((s) => s.gl);
  const post = useMemo(() => new PaperPost(gl, MORIA_LENS), [gl]);
  const last = useRef(-1);
  const lens = useRef("moria");
  useEffect(() => () => post.dispose(), [post]);

  useEffect(() => {
    const poke = () => {
      sceneState.lastActivity = performance.now() / 1000;
    };
    const opts = { passive: true } as const;
    window.addEventListener("pointermove", poke, opts);
    window.addEventListener("wheel", poke, opts);
    window.addEventListener("touchstart", poke, opts);
    window.addEventListener("keydown", poke);
    return () => {
      window.removeEventListener("pointermove", poke);
      window.removeEventListener("wheel", poke);
      window.removeEventListener("touchstart", poke);
      window.removeEventListener("keydown", poke);
    };
  }, []);

  const adapt = useMemo(() => makeAdaptiveScale(), []);

  useFrame((state) => {
    if (process.env.NODE_ENV !== "production") (window as unknown as { __r3f: unknown }).__r3f = state; // dev: lets screenshot scripts inspect the scene
    const now = performance.now() / 1000;
    const fps = now - sceneState.lastActivity > IDLE_AFTER ? IDLE_FPS : ACTIVE_FPS;
    if (last.current > 0 && now - last.current < 1 / fps - 0.004) return;
    const dt = last.current > 0 ? now - last.current : 0;
    last.current = now;
    const { scene, camera } = state;
    if (sceneState.prewarm) {
      // compile the paper's shaders for both paths now, not on the first frame that needs them
      sceneState.prewarm = false;
      gl.compile(scene, camera);
      gl.setRenderTarget(post.rtScene);
      gl.compile(scene, camera);
      gl.setRenderTarget(null);
    }
    // the table lens: full while any scene fills the view (two share it in a hand-over: their weights add to one)
    const mix = Math.min(1, sceneState.moria + sceneState.river + sceneState.mellon + sceneState.shire);
    // each scene has its own lens; in the glide from one scene into the next the two blend
    const [a, b] = (["moria", "river", "mellon", "shire"] as const).slice().sort((x, y) => sceneState[y] - sceneState[x]);
    const wb = sceneState[b], t = wb > 0.001 ? wb / (sceneState[a] + wb) : 0;
    const key = t > 0 ? `${a}|${b}|${t.toFixed(3)}` : a;
    if (key !== lens.current) {
      lens.current = key;
      if (t > 0) post.blendLens(LENSES[a], LENSES[b], t);
      else post.setLens(LENSES[a]);
    }
    if (mix <= 0) {
      gl.setRenderTarget(null);
      gl.render(scene, camera);
      adapt.reset();
      return;
    }
    const el = gl.domElement;
    const budget = Math.min(el.width, el.height) < 900 ? BUDGET_PHONE : BUDGET_DESKTOP;
    post.setSize(el.width, el.height, adapt.update(dt, fps, Math.min(1, Math.sqrt(budget / (el.width * el.height)))));
    post.focus.copy(sceneState.focus);
    post.render(scene, camera as THREE.PerspectiveCamera, state.clock.elapsedTime, mix);
    if (process.env.NODE_ENV !== "production") devBench(state, post);
  }, 1);

  return null;
}
