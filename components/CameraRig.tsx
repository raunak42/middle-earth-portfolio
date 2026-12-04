"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { MELLON_FRAME, MORIA_FRAME, RIVER_FRAME, SHIRE_FRAME, sceneState } from "@/components/sceneState";

const BASE_RADIUS = 4.42;
const MOBILE_RADIUS_MULTIPLIER = 1;
const BASE_HEIGHT = 4.21;

const INITIAL_ANGLE = Math.atan2(-5.005, 4.025);
let sharedCurrentAngle = INITIAL_ANGLE;
let sharedTargetAngle = INITIAL_ANGLE;

const SCROLL_SPEED = 0.0008;
const TOUCH_SCROLL_SPEED = 0.0032;
const CAMERA_SMOOTHING = 0.06;

// Forward/back controls camera distance from the room center independently.
// Positive radius wave = farther back, negative radius wave = farther forward.
const BACKWARD_AMPLITUDE = 0.5;
const FORWARD_AMPLITUDE = 2;
const FORWARD_BACK_FREQUENCY = 1.4;
const MOBILE_BACKWARD_AMPLITUDE = 0;
const MOBILE_FORWARD_AMPLITUDE = 0;
const MOBILE_FORWARD_BACK_FREQUENCY = 0;

// Up/down controls camera height independently.
// Positive height wave = up, negative height wave = down.
const UP_AMPLITUDE = 0;
const DOWN_AMPLITUDE = 2.0;
const UP_DOWN_FREQUENCY = 2.3;

// Adds a smaller secondary vertical wobble. Set to 0 to disable.
const SECONDARY_UP_DOWN_AMOUNT = 0.3;
const SECONDARY_UP_DOWN_FREQUENCY_MULTIPLIER = 2.5;

// Camera look target: instead of staring at the world origin, look at the
// vertical middle of the opposite room wall/section. The GLB section wall
// centers are at roughly (+/-6.594, +/-6.594), so this radius puts the target
// on the visual wall center as the camera orbits.
const ROOM_SECTION_CENTER_XZ = 6.594;
const WALL_LOOK_AT_RADIUS = Math.sqrt(
  ROOM_SECTION_CENTER_XZ ** 2 + ROOM_SECTION_CENTER_XZ ** 2,
);
const WALL_LOOK_AT_HEIGHT = 2.5;

const MOUSE_LOOK_SENSITIVITY = 1.7;
const MOUSE_SMOOTHING = 0.1;

const START_X = 6.5;
const START_Z = -7.5;

const CHAR_RADIUS = Math.sqrt(START_X ** 2 + START_Z ** 2) + 0.1;

// Per-character path radii. Keep equal to CHAR_RADIUS by default.
// Increase/decrease individual values to move that character outward/inward
// relative to the circular walking path.
const FRODO_RADIUS = CHAR_RADIUS;
const GOLLUM_RADIUS = CHAR_RADIUS + 0.3;
const NAZGUL_RADIUS = CHAR_RADIUS;
const BOAT_FRODO_RADIUS = CHAR_RADIUS;

const CHARACTER_START_ANGLE = Math.atan2(START_Z, START_X);
const FRODO_PATH_OFFSET = 0;
const MOBILE_FRODO_PATH_OFFSET = 0.2;

const CHAR_Y = 3.5;

const WALK_Y_MOVING = CHAR_Y + 0.5;
const WALK_Y_STOPPED = CHAR_Y - 1.8;
const IDLE_Y_MOVING = CHAR_Y - 2;
const IDLE_Y_STOPPED = CHAR_Y + 0.7;

const SWAP_SMOOTHING = 0.12;

const FLOAT_AMPLITUDE = 0.15;
const FLOAT_SPEED = 1.5;

const WALK_CYCLE_SPEED = 30;
const SPEED_SMOOTHING = 0.08;

const LEFT_HAND_SWING_RANGE = 1.1;
const RIGHT_HAND_SWING_RANGE = 1.1;
const LEFT_LEG_SWING_RANGE = 1.1;
const RIGHT_LEG_SWING_RANGE = 1.1;

const LEFT_HAND_OFFSET = 0.0;
const RIGHT_HAND_OFFSET = -1;
const LEFT_LEG_OFFSET = 0.5;
const RIGHT_LEG_OFFSET = 0.5;

// Angular distance behind Frodo on the shared circle path.
// Positive = trails behind in the direction of travel.
const GOLLUM_FOLLOW_OFFSET = 0.35;
const MOBILE_GOLLUM_FOLLOW_OFFSET = 0.25;

const GOLLUM_Y = CHAR_Y + 0.5;
const GOLLUM_Y_HIDDEN = IDLE_Y_MOVING;

// Balrog section visibility window, in radians.
// Increase GOLLUM_COME_UP_AT to make him come up later.
// Decrease GOLLUM_GO_DOWN_AT to make him go down earlier.
const GOLLUM_COME_UP_AT = 0.07;
const GOLLUM_GO_DOWN_AT = Math.PI * 0.5 - 0.15;

// Walk Frodo disappears at the same offset-before-edge as Gollum,
// then returns a little inside the Shire section instead of exactly on the border.
const WALK_COME_UP_AT = Math.PI * 1.5 + GOLLUM_COME_UP_AT;

// Section-only Frodo scene windows. They use the same away-from-border offsets
// as Gollum: come up a little after a section starts and go down a little early.
const SECTION_GO_DOWN_OFFSET = Math.PI * 0.5 - GOLLUM_GO_DOWN_AT;
const ARGONATH_COME_UP_AT = Math.PI * 0.5 + GOLLUM_COME_UP_AT;
const ARGONATH_GO_DOWN_AT = Math.PI - SECTION_GO_DOWN_OFFSET;
const MELLON_COME_UP_AT = Math.PI + GOLLUM_COME_UP_AT;
const MELLON_GO_DOWN_AT = Math.PI * 1.5 - SECTION_GO_DOWN_OFFSET;

const BOAT_BOB_AMOUNT = 0.3;
const BOAT_SURGE_AMOUNT = 0.1;
const BOAT_PITCH_AMOUNT = 0.04;
const BOAT_ROLL_AMOUNT = 0.025;
const BOAT_WAVE_SPEED = 5;

const GOLLUM_WALK_CYCLE_SPEED = WALK_CYCLE_SPEED;

const GOLLUM_LEFT_ARM_SWING = 0.7;
const GOLLUM_RIGHT_ARM_SWING = 0.7;
const GOLLUM_LEFT_LEG_SWING = 0.7;
const GOLLUM_RIGHT_LEG_SWING = 0.7;

const NAZGUL_FOLLOW_OFFSET = GOLLUM_FOLLOW_OFFSET;
const NAZGUL_Y = CHAR_Y + 1.0;
const NAZGUL_Y_HIDDEN = IDLE_Y_MOVING;
const NAZGUL_GALLOP_SPEED = 7.5;
const NAZGUL_GALLOP_BOB = 0.09;
const NAZGUL_GALLOP_SURGE = 0.05;
const NAZGUL_GALLOP_PITCH = 0.045;
const NAZGUL_GALLOP_ROLL = 0.018;

// ---- the table view -----------------------------------------------------------------------------------------------
// Each scene is a paper diorama on the floor of its quadrant, seen like a model on a table (a long lens, 40-50 deg
// down). The camera stays at the table the whole way round: it sweeps across a scene while you scroll (the hold),
// then glides on along the table into the next one (the hand-over), never back out to the room. Progress p through a
// scene's section: 0 at its start, 1 at the next one's.
const HOLD = [0.15, 0.7] as const; // the sweep across a scene; from its end to the next scene's start, the hand-over
/**
 * The paper scenes along the journey, each a section on from the last (psi: the azimuth of its quadrant). The tall
 * ones (the kings, the door in its cliff) are seen with a lower pitch, from a little further back, the look raised.
 */
const TABLE_SCENES = [
  { name: "moria", frame: MORIA_FRAME, psi: 0, pitchDrop: 0, reach: 0, lift: 0, back: 1 },
  { name: "river", frame: RIVER_FRAME, psi: Math.PI / 2, pitchDrop: THREE.MathUtils.degToRad(12), reach: 1.2, lift: 1.1, back: 1.18 },
  { name: "mellon", frame: MELLON_FRAME, psi: Math.PI, pitchDrop: THREE.MathUtils.degToRad(10), reach: 1.1, lift: 1.0, back: 1.15 },
  { name: "shire", frame: SHIRE_FRAME, psi: -Math.PI / 2, pitchDrop: THREE.MathUtils.degToRad(5), reach: 0.6, lift: 0.5, back: 1.06 },
] as const;
type TableScene = (typeof TABLE_SCENES)[number];
const SCENE_READY: Record<TableScene["name"], () => boolean> = {
  moria: () => sceneState.moriaReady,
  river: () => sceneState.riverReady,
  mellon: () => sceneState.mellonReady,
  shire: () => sceneState.shireReady,
};
const MORIA_TARGET_H = 0.45;
const MORIA_MOUSE_YAW = 0.045;
const MORIA_MOUSE_PITCH = 0.03;
const ROOM_FOV = 60;
const PORTRAIT_ROOM_FOV = 66;
const PORTRAIT_PULL_BACK = 0.1;
// in portrait the opening view turns toward the About sign (the walk then passes the hobbit hole and Projects)
const PORTRAIT_SHIRE_TURN = 0.5;
// the room's puppets on poles (the walking Frodo, Frodo in his boat, Gollum, the Nazgul): retired, the paper scenes
// have their own figures
const ROOM_CHARACTERS = ["character_walk_root", "character_idle_root", "frodo_in_boat", "gollum_body", "nazgul"];
const ROOM_NEAR = 0.001;

// The table view for a landscape frame (16:10 and wider) and for a phone in portrait; frames in between blend.
// psi: where it looks (plan angle, rad) at the two ends of the hold (the Balrog first, the gate last); r: how far
// from the room's centre; dist and pitch keep the camera under the room's ceiling (y 9.97); halfWidth: how much of
// the diorama the frame spans across (room units), so a phone sees the same story, closer.
const TABLE_WIDE = { psi0: 0.52, psi1: 1.05, r: 6.3, dist: 12.2, pitch: 40, fov: 29 };
const TABLE_TALL = { psi0: 0.4, psi1: 1.0, r: 6.5, dist: 10.8, pitch: 46, halfWidth: 2.7 };

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function tableView(aspect: number) {
  const W = TABLE_WIDE, T = TABLE_TALL;
  const k = smoothstep(1.6, 0.5, aspect); // 0 = landscape, 1 = phone in portrait
  const L = THREE.MathUtils.lerp;
  const dist = L(W.dist, T.dist, k);
  // landscape keeps its vertical fov; narrower frames keep a width (from the landscape's down to the phone's)
  const wideHalf = W.dist * Math.tan(THREE.MathUtils.degToRad(W.fov / 2)) * 1.6;
  const half = L(wideHalf, T.halfWidth, k);
  const fov =
    aspect >= 1.6 ? W.fov : THREE.MathUtils.radToDeg(2 * Math.atan(half / (dist * Math.max(0.3, aspect))));
  return {
    psi0: L(W.psi0, T.psi0, k),
    psi1: L(W.psi1, T.psi1, k),
    r: L(W.r, T.r, k),
    dist,
    pitch: THREE.MathUtils.degToRad(L(W.pitch, T.pitch, k)),
    fov,
  };
}

const _roomQ = new THREE.Quaternion();
const _tableQ = new THREE.Quaternion();
const _tablePos = new THREE.Vector3();
const _tableTarget = new THREE.Vector3();
const _lookM = new THREE.Matrix4();

const LOCAL_Y = new THREE.Vector3(0, 1, 0);
const TWO_PI = Math.PI * 2;
const MAX_FRAME_DELTA = 1 / 30;
const _pathForward = new THREE.Vector3();
const _pathSide = new THREE.Vector3();
const _basePos = new THREE.Vector3();
const _target = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3();
const _cameraUp = new THREE.Vector3();
const _lookOffset = new THREE.Vector3();
const _swingQ = new THREE.Quaternion();

const FRODO_BONE_NAMES = [
  "frodo_left_hand",
  "frodo_right_hand",
  "frodo_leg",
  "frodo_leg001",
];

const GOLLUM_BONE_NAMES = [
  "gollum_left_arm",
  "gollum_right_arm",
  "gollum_leg",
  // Three/GLTFLoader normalizes Blender's "gollum_leg.001" to "gollum_leg001".
  "gollum_leg001",
];

const ALL_BONE_NAMES = [...FRODO_BONE_NAMES, ...GOLLUM_BONE_NAMES];

type SectionFrodoSceneBase = {
  rotation: THREE.Euler;
  pathRotation: number;
};

function movementActivity(target: number, current: number, mouseLag: number) {
  return Math.abs(target - current) > 0.0004 || Math.abs(mouseLag) > 0.002;
}

function smoothingFactor(amount: number, delta: number) {
  return 1 - Math.pow(1 - amount, delta * 60);
}

export default function CameraRig({
  disabled = false,
  zoom = 0,
}: {
  disabled?: boolean;
  zoom?: number;
}) {
  const get = useThree((s) => s.get);

  const currentAngle = useRef(sharedCurrentAngle);
  const targetAngle = useRef(sharedTargetAngle);
  const smoothZoom = useRef(zoom);

  const walkTime = useRef(0);
  const gollumWalkTime = useRef(0);
  const floatTime = useRef(0);
  const elapsedTime = useRef(0);
  const readyK = useRef<number[]>(TABLE_SCENES.map(() => 0));

  const walkY = useRef(WALK_Y_STOPPED);
  const idleY = useRef(IDLE_Y_STOPPED);
  const gollumY = useRef(GOLLUM_Y_HIDDEN);
  const nazgulY = useRef(NAZGUL_Y_HIDDEN);

  const restPose = useRef<Record<string, THREE.Quaternion>>({});
  const objectCacheRef = useRef<Record<string, THREE.Object3D>>({});
  const gollumBaseRotation = useRef<THREE.Euler | null>(null);
  const nazgulBase = useRef<SectionFrodoSceneBase | null>(null);
  const sectionFrodoSceneBase = useRef<Record<string, SectionFrodoSceneBase>>(
    {},
  );
  const sectionFrodoSceneY = useRef<Record<string, number>>({});

  const mouseX = useRef(0);
  const mouseY = useRef(0);
  const smoothMouseX = useRef(0);
  const smoothMouseY = useRef(0);
  const lastTouchY = useRef<number | null>(null);

  const smoothedSpeed = useRef(0);

  const getCachedObject = (scene: THREE.Scene, name: string) => {
    const cached = objectCacheRef.current[name];
    if (cached) return cached;

    const found = scene.getObjectByName(name);
    if (found) objectCacheRef.current[name] = found;

    return found;
  };

  useEffect(() => {
    const tryCapture = () => {
      const { scene } = get();
      let ok = true;
      for (const name of ALL_BONE_NAMES) {
        if (restPose.current[name]) continue;
        const obj = scene.getObjectByName(name);
        if (!obj) {
          ok = false;
          continue;
        }
        restPose.current[name] = obj.quaternion.clone();
      }
      return ok;
    };
    if (!tryCapture()) {
      const id = setInterval(() => {
        if (tryCapture()) clearInterval(id);
      }, 100);
      return () => clearInterval(id);
    }
  }, [get]);

  useEffect(() => {
    if (disabled) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetAngle.current -= e.deltaY * SCROLL_SPEED;
      sharedTargetAngle = targetAngle.current;
    };

    const onTouchStart = (e: TouchEvent) => {
      lastTouchY.current = e.touches[0]?.clientY ?? null;
    };

    const onTouchMove = (e: TouchEvent) => {
      const touchY = e.touches[0]?.clientY;
      if (touchY === undefined || lastTouchY.current === null) return;

      e.preventDefault();
      const deltaY = lastTouchY.current - touchY;
      targetAngle.current -= deltaY * TOUCH_SCROLL_SPEED;
      sharedTargetAngle = targetAngle.current;
      lastTouchY.current = touchY;
    };

    const onTouchEnd = () => {
      lastTouchY.current = null;
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    window.addEventListener("touchcancel", onTouchEnd);

    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      lastTouchY.current = null;
    };
  }, [disabled]);

  useEffect(() => {
    if (disabled) {
      mouseX.current = 0;
      mouseY.current = 0;
      return;
    }

    const onMouseMove = (e: MouseEvent) => {
      mouseX.current = (e.clientX / window.innerWidth) * 2 - 1;
      mouseY.current = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener("mousemove", onMouseMove);
    return () => window.removeEventListener("mousemove", onMouseMove);
  }, [disabled]);

  useFrame((_, delta) => {
    const { camera, scene, size } = get();
    const frameDelta = Math.min(delta, MAX_FRAME_DELTA);
    elapsedTime.current += frameDelta;
    const elapsed = elapsedTime.current;

    const cameraSmoothing = smoothingFactor(CAMERA_SMOOTHING, frameDelta);
    const zoomSmoothing = smoothingFactor(0.08, frameDelta);
    const mouseSmoothing = smoothingFactor(MOUSE_SMOOTHING, frameDelta);
    const sectionSwapSmoothing = smoothingFactor(SWAP_SMOOTHING, frameDelta);
    const speedSmoothing = smoothingFactor(SPEED_SMOOTHING, frameDelta);
    const restPoseSmoothing = smoothingFactor(0.1, frameDelta);

    currentAngle.current +=
      (targetAngle.current - currentAngle.current) * cameraSmoothing;
    sharedCurrentAngle = currentAngle.current;
    sharedTargetAngle = targetAngle.current;

    smoothZoom.current += (zoom - smoothZoom.current) * zoomSmoothing;

    const isMobileViewport = size.width < 768;
    const forwardBackFrequency = isMobileViewport
      ? MOBILE_FORWARD_BACK_FREQUENCY
      : FORWARD_BACK_FREQUENCY;
    const backwardAmplitude = isMobileViewport
      ? MOBILE_BACKWARD_AMPLITUDE
      : BACKWARD_AMPLITUDE;
    const forwardAmplitude = isMobileViewport
      ? MOBILE_FORWARD_AMPLITUDE
      : FORWARD_AMPLITUDE;
    const radiusWave = Math.sin(currentAngle.current * forwardBackFrequency);
    const radiusOffset =
      Math.max(radiusWave, 0) * backwardAmplitude -
      Math.max(-radiusWave, 0) * forwardAmplitude;
    // a phone in portrait stands further back with a slightly wider lens, so the hobbit hole and its signs fit
    const portraitK = smoothstep(1, 0.5, size.width / Math.max(1, size.height));
    const viewportRadiusMultiplier =
      (isMobileViewport ? MOBILE_RADIUS_MULTIPLIER : 1) * (1 + PORTRAIT_PULL_BACK * portraitK);
    const dynamicRadius =
      (BASE_RADIUS + radiusOffset) *
      viewportRadiusMultiplier *
      (1 - smoothZoom.current * 0.84);

    const heightWave = Math.sin(currentAngle.current * UP_DOWN_FREQUENCY);
    const secondaryHeightWave = Math.cos(
      currentAngle.current *
        UP_DOWN_FREQUENCY *
        SECONDARY_UP_DOWN_FREQUENCY_MULTIPLIER,
    );
    const heightOffset =
      Math.max(heightWave, 0) * UP_AMPLITUDE -
      Math.max(-heightWave, 0) * DOWN_AMPLITUDE +
      secondaryHeightWave * SECONDARY_UP_DOWN_AMOUNT;
    const dynamicHeight = BASE_HEIGHT + heightOffset;

    _basePos.set(
      Math.sin(currentAngle.current) * dynamicRadius,
      dynamicHeight,
      Math.cos(currentAngle.current) * dynamicRadius,
    );

    smoothMouseX.current +=
      (mouseX.current - smoothMouseX.current) * mouseSmoothing;
    smoothMouseY.current +=
      (mouseY.current - smoothMouseY.current) * mouseSmoothing;

    const earlyP =
      Math.atan2(-Math.cos(currentAngle.current), -Math.sin(currentAngle.current)) / (Math.PI / 2);
    const lookAngle =
      currentAngle.current + PORTRAIT_SHIRE_TURN * portraitK * (1 - smoothstep(-0.55, -0.1, earlyP));
    _target.set(
      -Math.sin(lookAngle) * WALL_LOOK_AT_RADIUS,
      WALL_LOOK_AT_HEIGHT,
      -Math.cos(lookAngle) * WALL_LOOK_AT_RADIUS,
    );
    _forward.subVectors(_target, _basePos).normalize();
    _right.crossVectors(_forward, _up).normalize();
    _cameraUp.crossVectors(_right, _forward).normalize();
    _lookOffset
      .set(0, 0, 0)
      .addScaledVector(_right, smoothMouseX.current * MOUSE_LOOK_SENSITIVITY)
      .addScaledVector(_cameraUp, smoothMouseY.current * MOUSE_LOOK_SENSITIVITY);

    // the room camera
    _target.add(_lookOffset);
    _lookM.lookAt(_basePos, _target, _up);
    _roomQ.setFromRotationMatrix(_lookM);

    // each paper scene: how far into its section (0 at its start, 1 at the next one's), and how much it fills the view
    const ps = TABLE_SCENES.map((sc, i) => {
      // sections run on round the room (Mellon's wraps past the seam of atan2)
      let p = earlyP - i;
      if (p < -2) p += 4;
      readyK.current[i] += ((SCENE_READY[sc.name]() ? 1 : 0) - readyK.current[i]) * smoothingFactor(0.05, frameDelta);
      return p;
    });
    // the scene whose hold has begun last (its hold, or its hand-over to the next one)
    let ci = ps.findIndex((p) => p >= HOLD[0] && p < 1 + HOLD[0]);
    if (ci < 0) ci = 0;
    const ni = (ci + 1) % TABLE_SCENES.length;
    const cur: TableScene = TABLE_SCENES[ci], next: TableScene = TABLE_SCENES[ni];
    const hold = Math.min(1, Math.max(0, (ps[ci] - HOLD[0]) / (HOLD[1] - HOLD[0])));
    const hand = smoothstep(HOLD[1], 1 + HOLD[0], ps[ci]); // 0 through the hold, 1 at the next scene's start
    TABLE_SCENES.forEach((sc, i) => {
      const w = (i === ci ? 1 - hand : i === ni ? hand : 0) * readyK.current[i];
      sceneState[sc.name] = w;
      sceneState[`${sc.name}P`] = ps[i];
    });
    // how much the table view holds the camera (it falls back to the room's only while a scene is still loading)
    const tableW = THREE.MathUtils.lerp(readyK.current[ci], readyK.current[ni], hand);
    // the one light that casts the paper's shadow: the scene filling most of the view, if it is up (else Moria's).
    // Always exactly one: the count of shadowed lights is in every shader, a change recompiles them all.
    const main = hand < 0.5 ? cur : next;
    sceneState.shadowScene = SCENE_READY[main.name]() ? main.name : "moria";
    // the swap happens with the shadows faded out: the old scene's go as the glide starts, the new one's come in
    const away = Math.abs(hand - 0.5) * 2;
    sceneState.shadowK = away * away * (3 - 2 * away);

    const perspective = camera as THREE.PerspectiveCamera;
    if (tableW > 0.0001) {
      const view = tableView(size.width / Math.max(1, size.height));
      const L = THREE.MathUtils.lerp;
      // the look: across this scene through the hold, then on round the table to where the next one's hold starts
      const psiFrom = cur.psi + THREE.MathUtils.clamp(L(view.psi0, view.psi1, hold), 0.2, 1.3);
      const psiTo = cur.psi + Math.PI / 2 + THREE.MathUtils.clamp(view.psi0, 0.2, 1.3);
      const psi = L(psiFrom, psiTo, hand) - smoothMouseX.current * MORIA_MOUSE_YAW;
      const zoomK = smoothZoom.current;
      const dist = view.dist * L(cur.back, next.back, hand) * (1 - zoomK * 0.55);
      // the tall scenes (the kings, the door in its cliff): a lower look, a little further in
      const pitch =
        view.pitch -
        L(cur.pitchDrop, next.pitchDrop, hand) -
        zoomK * THREE.MathUtils.degToRad(7) +
        smoothMouseY.current * MORIA_MOUSE_PITCH;
      const reach = view.r + L(cur.reach, next.reach, hand);
      const groundY = L(cur.frame.groundY, next.frame.groundY, hand);
      const off = sceneState.roomOffset;
      _tableTarget.set(
        off.x + Math.cos(psi) * reach,
        off.y + groundY + MORIA_TARGET_H,
        off.z + Math.sin(psi) * reach,
      );
      _tablePos.set(
        _tableTarget.x - Math.cos(psi) * Math.cos(pitch) * dist,
        _tableTarget.y + Math.sin(pitch) * dist,
        _tableTarget.z - Math.sin(psi) * Math.cos(pitch) * dist,
      );
      // the tall scenes look a little higher (the kings' heads in frame), the camera where it was
      _tableTarget.y += L(cur.lift, next.lift, hand);
      _lookM.lookAt(_tablePos, _tableTarget, _up);
      _tableQ.setFromRotationMatrix(_lookM);
      camera.position.lerpVectors(_basePos, _tablePos, tableW);
      camera.quaternion.slerpQuaternions(_roomQ, _tableQ, tableW);
      sceneState.focus.copy(_tableTarget);
    } else {
      camera.position.copy(_basePos);
      camera.quaternion.copy(_roomQ);
    }
    const roomFov = THREE.MathUtils.lerp(ROOM_FOV, PORTRAIT_ROOM_FOV, portraitK);
    const fov = THREE.MathUtils.lerp(roomFov, tableView(size.width / Math.max(1, size.height)).fov, tableW);
    // a deeper near plane in the table view: the lens reads depth (focus, contact shadow, the cut line)
    const near = THREE.MathUtils.lerp(ROOM_NEAR, 0.25, tableW);
    if (Math.abs(perspective.fov - fov) > 1e-4 || Math.abs(perspective.near - near) > 1e-6) {
      perspective.fov = fov;
      perspective.near = near;
      perspective.updateProjectionMatrix();
    }
    if (movementActivity(targetAngle.current, currentAngle.current, smoothMouseX.current - mouseX.current)) {
      sceneState.lastActivity = performance.now() / 1000;
    }
    // in a paper scene's table view (named for the first of them; the room's characters step out for both)
    const inMoria = tableW > 0.03;
    // the room's characters stay hidden (their walk and rise below still run, unseen)
    for (const name of ROOM_CHARACTERS) {
      const obj = getCachedObject(scene, name);
      if (obj?.visible) obj.visible = false;
    }

    const walkRoot = getCachedObject(scene, "character_walk_root");
    const idleRoot = getCachedObject(scene, "character_idle_root");

    if (!walkRoot || !idleRoot) return;

    const effectiveFrodoPathOffset = isMobileViewport
      ? MOBILE_FRODO_PATH_OFFSET
      : FRODO_PATH_OFFSET;
    const charAngle =
      CHARACTER_START_ANGLE -
      (currentAngle.current - INITIAL_ANGLE) +
      effectiveFrodoPathOffset;
    const normalizedCharAngle = ((charAngle % TWO_PI) + TWO_PI) % TWO_PI;

    const x = Math.cos(charAngle) * FRODO_RADIUS;
    const z = Math.sin(charAngle) * FRODO_RADIUS;

    const movementSpeed = Math.abs(targetAngle.current - currentAngle.current);
    const isMoving = movementSpeed > 0.00001;

    const frodoInBoatIsVisible =
      normalizedCharAngle > ARGONATH_COME_UP_AT &&
      normalizedCharAngle < ARGONATH_GO_DOWN_AT;
    const walkCharacterIsVisible =
      normalizedCharAngle < GOLLUM_GO_DOWN_AT ||
      normalizedCharAngle > WALK_COME_UP_AT ||
      normalizedCharAngle > MELLON_COME_UP_AT;

    const sectionFrodoSceneIsVisible = frodoInBoatIsVisible;

    // In Moria's table view the room-sized walkers would stand over the miniature: they wait below the floor
    const targetWalkY =
      isMoving && walkCharacterIsVisible && !inMoria ? WALK_Y_MOVING : WALK_Y_STOPPED;
    const targetIdleY =
      isMoving || sectionFrodoSceneIsVisible || inMoria ? IDLE_Y_MOVING : IDLE_Y_STOPPED;

    walkY.current += (targetWalkY - walkY.current) * sectionSwapSmoothing;
    idleY.current += (targetIdleY - idleY.current) * sectionSwapSmoothing;

    floatTime.current += frameDelta * FLOAT_SPEED;
    const floatOffset = Math.sin(floatTime.current) * FLOAT_AMPLITUDE;

    walkRoot.position.set(x, walkY.current, z);
    idleRoot.position.set(x, idleY.current + floatOffset, z);

    const rotationY = -charAngle + Math.PI * 0.7;

    walkRoot.rotation.y = rotationY;

    idleRoot.rotation.set(1.5, 0, 3);
    idleRoot.rotateOnWorldAxis(LOCAL_Y, rotationY - 0.8);

    if (isMoving) {
      smoothedSpeed.current +=
        (movementSpeed - smoothedSpeed.current) * speedSmoothing;
    } else {
      smoothedSpeed.current = 0;
    }

    const applySwing = (name: string, amount: number) => {
      const obj = getCachedObject(scene, name);
      const rest = restPose.current[name];
      if (!obj || !rest) return;
      obj.quaternion.copy(rest);
      _swingQ.setFromAxisAngle(LOCAL_Y, amount);
      obj.quaternion.multiply(_swingQ);
    };

    const frodoInBoat = getCachedObject(scene, "frodo_in_boat");
    if (frodoInBoat) {
      if (!sectionFrodoSceneBase.current.frodo_in_boat) {
        const authoredAngle = Math.atan2(frodoInBoat.position.z, frodoInBoat.position.x);
        sectionFrodoSceneBase.current.frodo_in_boat = {
          rotation: frodoInBoat.rotation.clone(),
          pathRotation: -authoredAngle + Math.PI * 0.5,
        };
        sectionFrodoSceneY.current.frodo_in_boat = GOLLUM_Y_HIDDEN;
      }

      const base = sectionFrodoSceneBase.current.frodo_in_boat;
      const targetY = frodoInBoatIsVisible ? GOLLUM_Y : GOLLUM_Y_HIDDEN;

      sectionFrodoSceneY.current.frodo_in_boat +=
        (targetY - sectionFrodoSceneY.current.frodo_in_boat) * sectionSwapSmoothing;

      const sceneX = Math.cos(charAngle) * BOAT_FRODO_RADIUS;
      const sceneZ = Math.sin(charAngle) * BOAT_FRODO_RADIUS;

      frodoInBoat.position.set(sceneX, sectionFrodoSceneY.current.frodo_in_boat, sceneZ);
      frodoInBoat.rotation.copy(base.rotation);
      frodoInBoat.rotateOnWorldAxis(LOCAL_Y, rotationY - base.pathRotation - 0.7);

      if (frodoInBoatIsVisible) {
        const waveT = elapsed * BOAT_WAVE_SPEED;
        const wave = Math.sin(waveT);
        const swell = (1 - Math.cos(waveT)) * 0.5;

        _pathForward
          .set(Math.sin(charAngle), 0, -Math.cos(charAngle))
          .normalize();
        _pathSide.set(Math.cos(charAngle), 0, Math.sin(charAngle)).normalize();

        frodoInBoat.position.y += swell * BOAT_BOB_AMOUNT;
        frodoInBoat.position.addScaledVector(_pathForward, wave * BOAT_SURGE_AMOUNT);
        frodoInBoat.rotateOnWorldAxis(_pathSide, wave * BOAT_PITCH_AMOUNT);
        frodoInBoat.rotateOnWorldAxis(
          _pathForward,
          Math.sin(waveT * 0.7) * BOAT_ROLL_AMOUNT,
        );
      }
    }

    const nazgulRoot = getCachedObject(scene, "nazgul");
    if (nazgulRoot) {
      const nazgulAngle = charAngle - NAZGUL_FOLLOW_OFFSET;
      const nx = Math.cos(nazgulAngle) * NAZGUL_RADIUS;
      const nz = Math.sin(nazgulAngle) * NAZGUL_RADIUS;
      const normalizedNazgulAngle = ((nazgulAngle % TWO_PI) + TWO_PI) % TWO_PI;
      const nazgulInMellonWindow =
        normalizedNazgulAngle > MELLON_COME_UP_AT &&
        normalizedNazgulAngle < MELLON_GO_DOWN_AT;
      const targetNazgulY =
        nazgulInMellonWindow && isMoving ? NAZGUL_Y : NAZGUL_Y_HIDDEN;

      if (!nazgulBase.current) {
        const authoredAngle = Math.atan2(
          nazgulRoot.position.z,
          nazgulRoot.position.x,
        );
        nazgulBase.current = {
          rotation: nazgulRoot.rotation.clone(),
          pathRotation: -authoredAngle + Math.PI * 0.5,
        };
      }

      nazgulY.current +=
        (targetNazgulY - nazgulY.current) * sectionSwapSmoothing;
      nazgulRoot.position.set(nx, nazgulY.current, nz);

      // Same orientation fix as the section Frodo meshes: keep the GLB-authored
      // base orientation and apply only the path-facing delta.
      nazgulRoot.rotation.copy(nazgulBase.current.rotation);
      nazgulRoot.rotateOnWorldAxis(
        LOCAL_Y,
        -nazgulAngle + Math.PI * 0.5 - nazgulBase.current.pathRotation,
      );

      if (nazgulInMellonWindow && isMoving) {
        const gallopT = elapsed * NAZGUL_GALLOP_SPEED;
        const stride = Math.sin(gallopT);
        const hoofBeat = (1 - Math.cos(gallopT)) * 0.5;

        _pathForward
          .set(Math.sin(nazgulAngle), 0, -Math.cos(nazgulAngle))
          .normalize();
        _pathSide
          .set(Math.cos(nazgulAngle), 0, Math.sin(nazgulAngle))
          .normalize();

        nazgulRoot.position.y += hoofBeat * NAZGUL_GALLOP_BOB;
        nazgulRoot.position.addScaledVector(
          _pathForward,
          stride * NAZGUL_GALLOP_SURGE,
        );
        nazgulRoot.rotateOnWorldAxis(_pathSide, stride * NAZGUL_GALLOP_PITCH);
        nazgulRoot.rotateOnWorldAxis(
          _pathForward,
          Math.sin(gallopT * 0.5) * NAZGUL_GALLOP_ROLL,
        );
      }
    }

    if (smoothedSpeed.current > 0.00001) {
      walkTime.current += frameDelta * smoothedSpeed.current * WALK_CYCLE_SPEED;

      const base = Math.sin(walkTime.current);

      applySwing(
        "frodo_left_hand",
        LEFT_HAND_OFFSET + base * LEFT_HAND_SWING_RANGE,
      );
      applySwing(
        "frodo_right_hand",
        -(RIGHT_HAND_OFFSET + base * RIGHT_HAND_SWING_RANGE),
      );
      applySwing("frodo_leg", -(LEFT_LEG_OFFSET + base * LEFT_LEG_SWING_RANGE));
      applySwing(
        "frodo_leg001",
        RIGHT_LEG_OFFSET + base * RIGHT_LEG_SWING_RANGE,
      );
    } else {
      for (const name of FRODO_BONE_NAMES) {
        const obj = getCachedObject(scene, name);
        const rest = restPose.current[name];
        if (obj && rest) obj.quaternion.slerp(rest, restPoseSmoothing);
      }
    }

    const gollumRoot = getCachedObject(scene, "gollum_body");
    if (!gollumRoot) return;

    const effectiveGollumFollowOffset = isMobileViewport
      ? MOBILE_GOLLUM_FOLLOW_OFFSET
      : GOLLUM_FOLLOW_OFFSET;
    const gollumAngle = charAngle - effectiveGollumFollowOffset;
    const gx = Math.cos(gollumAngle) * GOLLUM_RADIUS;
    const gz = Math.sin(gollumAngle) * GOLLUM_RADIUS;

    if (!gollumBaseRotation.current) {
      gollumBaseRotation.current = gollumRoot.rotation.clone();
    }

    const normalizedGollumAngle = ((gollumAngle % TWO_PI) + TWO_PI) % TWO_PI;

    const gollumInBalrogWindow =
      normalizedGollumAngle > GOLLUM_COME_UP_AT &&
      normalizedGollumAngle < GOLLUM_GO_DOWN_AT;

    const targetGollumY =
      gollumInBalrogWindow && isMoving && !inMoria ? GOLLUM_Y : GOLLUM_Y_HIDDEN;
    gollumY.current += (targetGollumY - gollumY.current) * sectionSwapSmoothing;

    gollumRoot.position.set(gx, gollumY.current, gz);

    // Same fix used for Frodo's angled idle root:
    // reset to the exported/base rotation first, then rotate around WORLD Y.
    // Directly assigning rotation.y makes Gollum spin around his tilted local axis.
    gollumRoot.rotation.copy(gollumBaseRotation.current);
    gollumRoot.rotateOnWorldAxis(LOCAL_Y, -gollumAngle + Math.PI * 0.5 + 0.5);

    if (smoothedSpeed.current > 0.00001) {
      gollumWalkTime.current +=
        frameDelta * smoothedSpeed.current * GOLLUM_WALK_CYCLE_SPEED;

      const base = Math.sin(gollumWalkTime.current);

      applySwing("gollum_left_arm", base * GOLLUM_LEFT_ARM_SWING);
      applySwing("gollum_right_arm", -base * GOLLUM_RIGHT_ARM_SWING);
      applySwing("gollum_leg", -base * GOLLUM_LEFT_LEG_SWING);
      applySwing("gollum_leg001", base * GOLLUM_RIGHT_LEG_SWING);
    } else {
      for (const name of GOLLUM_BONE_NAMES) {
        const obj = getCachedObject(scene, name);
        const rest = restPose.current[name];
        if (obj && rest) obj.quaternion.slerp(rest, restPoseSmoothing);
      }
    }
  });

  return null;
}
