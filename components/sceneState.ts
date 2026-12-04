import * as THREE from "three";

// Shared per-frame state between the camera rig, the room and the paper scenes (written by CameraRig each frame,
// read by the others in the same frame). Plain mutable values: nothing here should trigger a React render.
export const sceneState = {
  /** 0..1: how far the camera has gone into Moria's table view (0 = the room camera, 1 = looking down at the diorama). */
  moria: 0,
  /** Progress through the Moria section of the journey: 0 at the Shire's edge, 1 at the river's. */
  moriaP: 0,
  /** Where the lens focuses (world space). */
  focus: new THREE.Vector3(),
  /** The offset that centres the room model (drei's <Center>, computed once in Cave). */
  roomOffset: new THREE.Vector3(),
  roomReady: false,
  /** The paper Moria has loaded and taken the place of the room's own (the table view waits for it). */
  moriaReady: false,
  /** The room model's Moria pieces (Cave fills this; the paper Moria hides them when it is ready). */
  moriaRoom: [] as THREE.Object3D[],
  /** the rest of the room's drawables (hidden while the camera is all the way inside a paper scene) */
  roomOthers: [] as THREE.Object3D[],
  /** The river (the Argonath): the same as moria / moriaP / moriaReady, one section on (riverP = moriaP - 1). */
  river: 0,
  riverP: -1,
  riverReady: false,
  /** the room model's river pieces (the paper river hides them when it is ready) */
  riverRoom: [] as THREE.Object3D[],
  /** The Doors of Durin (the room's Mellon): one section on from the river (mellonP = moriaP - 2, round the seam). */
  mellon: 0,
  mellonP: -2,
  mellonReady: false,
  mellonRoom: [] as THREE.Object3D[],
  /** The Shire (Bag End), where the journey starts: one section before Moria (shireP = moriaP + 1, round the seam). */
  shire: 0,
  shireP: -2,
  shireReady: false,
  shireRoom: [] as THREE.Object3D[],
  /** the paper scene whose key light casts the shadow (exactly one light always does) */
  shadowScene: "moria",
  /** how strong that scene's shadows are: 1 through a hold, fading to 0 where a hand-over swaps the caster */
  shadowK: 1,
  /** Where Gandalf's staff glows (world), for its light. */
  gandalfStaff: new THREE.Vector3(),
  /** Set when a paper scene has just been built: PaperFrame compiles its shaders once, before they are needed. */
  prewarm: false,
  /** Seconds since the camera last moved or the user last touched anything (drives the frame cap). */
  lastActivity: 0,
};

/** The Moria diorama's frame inside the room model (GLB scene units, before the room offset). */
export const MORIA_FRAME = {
  /** height of the Moria quadrant's floor */
  groundY: 1.0,
  /** the diorama's local +z points from the Moria wall back toward the room's centre */
  yaw: -Math.PI * 0.75,
  /** diorama units (the papercraft kit's: a 3.6-unit-tall hero) to room units */
  scale: 0.15,
};

/** The river diorama's frame: the next quadrant on (the room's Argonath). */
export const RIVER_FRAME = {
  groundY: 1.0,
  yaw: Math.PI * 0.75,
  scale: 0.15,
};

/** The Doors of Durin's frame: the quadrant after the river's (the room's Mellon). */
export const MELLON_FRAME = {
  groundY: 1.0,
  yaw: Math.PI * 0.25,
  scale: 0.15,
};

/** The Shire's frame: the quadrant before Moria's (the room's Shire, where the page opens). */
export const SHIRE_FRAME = {
  groundY: 1.0,
  yaw: -Math.PI * 0.25,
  scale: 0.15,
};
