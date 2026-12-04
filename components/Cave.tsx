"use client";

import { useGLTF } from "@react-three/drei";
import { useEffect, useLayoutEffect, useMemo } from "react";
import * as THREE from "three";
import { clone as cloneSkeleton } from "three/examples/jsm/utils/SkeletonUtils.js";
import { sceneState } from "@/components/sceneState";

// The room model's Moria: the paper diorama (components/moria) takes its place once it has loaded. (three drops the
// dots from node names: "stalagmite.011" is "stalagmite011".) Its curved wall stays, behind the paper.
const MORIA_ROOM_PIECES = new Set([
  "Balrog_Roof", "Balrog_Ground", "Balrog_GroundLayer_Inner", "Balrog_GroundLayer_Mid", "Balrog_GroundLayer_Outer",
  "balrog_body", "balrog_head", "balrog_wing", "left_hand", "right_hand", "bridge", "under_bridge", "under_bridge001",
  "left_to_bridge", "right_to_bridge", "cave_bg_light", "cave_left_edge", "cave_rock_1", "cave_rock_2",
  "cave_rock_2001", "cave_rock_2002", "cave_rock_2003", "stalagmite001", "stalagmite002", "stalagmite003",
  "stalagmite004", "stalagmite006", "stalagmite011", "stalagmite012", "gandalf", "CLICK_Experience", "Balrog_Circle",
]);

// the room's river (the Argonath): the paper river takes its place
const RIVER_ROOM_PIECES = new Set([
  "Argonath_Ground", "Argonath_GroundLayer_Inner", "Argonath_GroundLayer_Mid", "Argonath_GroundLayer_Outer",
  "Argonath_Roof", "Argonath_Circle", "river", "boat", "boat001", "paddle", "rope", "reeds", "reeds001", "reeds003", "river_rock",
  "river_rock001", "river_rock002", "river_rock003", "river_rock004", "river_rock005", "left_1", "left_2",
  "left_back_1", "left_back_2", "right_1", "right_2", "elder", "younger", "bird_1", "bird_1001", "bird_1002",
  "bird_1003", "bird_1004", "bird_1005", "bird_1006", "bird_1007", "bird_1008", "bird_2", "bird_2001", "cloud_2",
  "cloud_2001", "cloud_2002", "cloud_2003", "CLICK_Contact",
]);

// the room's Doors of Durin (Mellon): the paper one takes its place (its roof stays, as the other scenes' do)
const MELLON_ROOM_PIECES = new Set([
  "Mellon_Ground", "Mellon_GroundLayer_Inner", "Mellon_GroundLayer_Mid", "Mellon_GroundLayer_Outer", "Mellon_Circle", "Mellon_Roof",
  "door", "dark_mush", "dark_mush001", "mush_bush", "tree_2", "tree_2001", "tree_3001", "tree_3002",
]);
const MELLON_ROOM_KINDS = /^(vine|lilly_pad|tentacle_one|tentacle_two)\d*$/;

// the room's Shire: the paper one takes its place (the About and Projects signs on the walls stay, as does the roof)
// (with the room's About and Projects signs: the paper signpost has both boards)
const SHIRE_ROOM_KINDS = /^(Shire_\w+|Shrub\w+|grass00[12]|CLICK_About|CLICK_Projects)$/;

const CUTOUT_ALPHA_TEST = 0.55;

function tuneCutoutMaterial(material: THREE.Material) {
  if (material.alphaTest <= 0) return;

  material.alphaTest = Math.max(material.alphaTest, CUTOUT_ALPHA_TEST);
  material.needsUpdate = true;
}

export default function Cave() {
  const gltf = useGLTF("/models/portfolio_room_export_NEW_MASKED_020_AURA_BLEND.glb");
  const scene = useMemo(() => {
    const s = cloneSkeleton(gltf.scene);
    // centre the room once (what drei's <Center> did), and share the offset with the paper scenes
    s.updateMatrixWorld(true);
    const centre = new THREE.Box3().setFromObject(s, true).getCenter(new THREE.Vector3());
    s.position.copy(centre).negate();
    return s;
  }, [gltf.scene]);
  useLayoutEffect(() => {
    sceneState.roomOffset.copy(scene.position);
    sceneState.roomReady = true;
    const moria: THREE.Object3D[] = [];
    const river: THREE.Object3D[] = [];
    const mellon: THREE.Object3D[] = [];
    const shire: THREE.Object3D[] = [];
    const others: THREE.Object3D[] = [];
    // everything else in the room: put away while the camera is inside a paper scene (nothing of the other scenes
    // shows round its edges)
    const walk = (o: THREE.Object3D) => {
      if (MORIA_ROOM_PIECES.has(o.name)) {
        moria.push(o);
        return;
      }
      if (RIVER_ROOM_PIECES.has(o.name)) {
        river.push(o);
        return;
      }
      if (SHIRE_ROOM_KINDS.test(o.name)) {
        shire.push(o);
        return;
      }
      if (MELLON_ROOM_PIECES.has(o.name) || MELLON_ROOM_KINDS.test(o.name)) {
        mellon.push(o);
        return;
      }
      if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) others.push(o);
      o.children.forEach(walk);
    };
    // the room's ceiling is one piece per scene, but hung as children of Moria's: each goes with its own scene (the
    // paper scenes have their own ceilings), so they are made siblings first
    const roof = scene.getObjectByName("Balrog_Roof");
    if (roof?.parent) for (const c of [...roof.children]) if (/_Roof$/.test(c.name)) roof.parent.attach(c);
    walk(scene);
    sceneState.moriaRoom = moria;
    sceneState.riverRoom = river;
    sceneState.mellonRoom = mellon;
    sceneState.shireRoom = shire;
    sceneState.roomOthers = others;
  }, [scene]);
  useEffect(() => {
    scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        // no light in the room casts a shadow; the paper key's shadow is for the paper
        mesh.castShadow = false;
        mesh.receiveShadow = false;

        const { material } = mesh;
        if (Array.isArray(material)) {
          material.forEach(tuneCutoutMaterial);
        } else {
          tuneCutoutMaterial(material);
        }
      }
    });
  }, [scene]);

  return (
    <>
      <ambientLight intensity={2} color="#d0e8ff" />
      {/* Raise intensity to brighten the roof underside; keep y below the ceiling. */}
      <pointLight
        position={[0, 4.05, 0]}
        intensity={0.9}
        distance={20}
        decay={0.75}
        color="#fff1d8"
      />
      <pointLight
        position={[-4.2, 4.05, 4.2]}
        intensity={0.85}
        distance={12}
        decay={0.75}
        color="#fff1d8"
      />
      <pointLight
        position={[4.2, 4.05, 4.2]}
        intensity={0.85}
        distance={12}
        decay={0.75}
        color="#fff1d8"
      />
      <pointLight
        position={[4.2, 4.05, -4.2]}
        intensity={0.85}
        distance={12}
        decay={0.75}
        color="#fff1d8"
      />
      <pointLight
        position={[-4.2, 4.05, -4.2]}
        intensity={0.85}
        distance={12}
        decay={0.75}
        color="#fff1d8"
      />
      <directionalLight
        position={[-6.59, 0.98, 6.59]}
        intensity={2}
        color="#d0e8ff"
      />

      <directionalLight
        position={[6.59, 0.98, 6.59]}
        intensity={3.5}
        color="#d0e8ff"
      />

      <directionalLight
        position={[6.59, 0.98, -6.59]}
        intensity={1.5}
        color="#d0e8ff"
      />

      <directionalLight
        position={[-6.59, 0.98, -6.59]}
        intensity={2}
        color="#d0e8ff"
      />
      <primitive object={scene} />
    </>
  );
}

useGLTF.preload("/models/portfolio_room_export_NEW_MASKED_020_AURA_BLEND.glb");
