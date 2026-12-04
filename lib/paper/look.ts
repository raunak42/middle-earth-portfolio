// The paper look at run time: the dead-matte paper BRDF (soft terminator, shadows that leak the world's colour, a
// back-lit glow through thin card), contact-hardening soft shadows (PCSS) and the hinge/sway motion of every card,
// done in the vertex shader so a whole diorama can be one merged mesh.
// Ported from the papercraft kit's paperkit-3d.js (github.com/xikhar/papercraft, MIT, lib/papercraft/LICENSE):
// paperMaterial, PAPER_LIGHT, the lights chunk patch and enableSoftShadows are the kit's, rewritten for TypeScript.
// Ours: the GPU hinges (pop-up and sway without one Object3D per card), fire flicker on glowing prints, and the
// depth material that moves with them.
import * as THREE from "three";

/** Shared look uniforms: change .value at run time. */
export const PAPER_LIGHT = {
  wrap: { value: 0.3 }, // soft terminator: 0 = Lambert
  leak: { value: new THREE.Color("#4a2e6a") }, // what a shadow lets through: the world's shadow colour, never black
  trans: { value: 0.3 }, // back-lit glow of thin card
  transTint: { value: new THREE.Color("#ff9a50") },
};

/**
 * The paper's own lights. three's lights belong to the room (its materials take them all, so a fire key would tint
 * the Shire next door): paper materials ignore them and are lit only by these, plus the shadow map of the one
 * shadow-casting light in the scene (directional light 0, kept at intensity 0 so the room never sees it).
 * Directions are world space, toward the light; colours already multiplied by intensity.
 */
export function makePaperLights() {
  return {
  leak: { value: PAPER_LIGHT.leak.value.clone() },
  keyDir: { value: new THREE.Vector3(-0.7, 0.5, 0.1).normalize() },
  keyColor: { value: new THREE.Color(0, 0, 0) },
  fillDir: { value: new THREE.Vector3(0, 0.6, 1).normalize() },
  fillColor: { value: new THREE.Color(0, 0, 0) },
  sky: { value: new THREE.Color(0, 0, 0) },
  ground: { value: new THREE.Color(0, 0, 0) },
  pointPos: { value: [0, 1, 2, 3].map(() => new THREE.Vector3()) },
  pointColor: { value: [0, 1, 2, 3].map(() => new THREE.Color(0, 0, 0)) },
  pointRange: { value: [1, 1, 1, 1] },
  /** the scene's cut at its two seams (world planes as normal, constant; kept where >= 0): see seamClip */
  seam: { value: [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1)] },
  /** how much of the key's shadow this scene shows: 0 unless its key is the one casting (the one shadow map belongs
   * to that scene, and would print its shadows in the wrong place here), faded through a hand-over */
  shadowK: { value: 0 },
  };
}
export type PaperLights = ReturnType<typeof makePaperLights>;
/** Moria's (each paper scene has its own set, so two scenes in one view are each lit by their own world) */
export const PAPER_LIGHTS = makePaperLights();

/** Animation clock and the pop-up of the cards (seconds since the page opened; pop start, or -1 = still flat). */
export function makePaperAnim() {
  return {
    time: { value: 0 },
    popStart: { value: -1 },
    popAll: { value: 0 }, // 1 = every card standing, whatever the clock says (reduced motion, or a pop finished long ago)
    flicker: { value: 1 },
    wind: { value: 1 },
  };
}
export type PaperAnim = ReturnType<typeof makePaperAnim>;
/** Moria's (each paper scene pops up on its own clock) */
export const PAPER_ANIM = makePaperAnim();

const LAMBERT_PAPER = /* glsl */ `
varying vec3 vViewPosition;
uniform float uPaperWrap; uniform float uPaperShadowK; uniform vec3 uPaperLeak; uniform float uPaperTrans; uniform vec3 uPaperTransTint;
struct LambertMaterial { vec3 diffuseColor; float specularStrength; };
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct RE_Direct_Lambert
#define RE_IndirectDiffuse RE_IndirectDiffuse_Lambert
`;

// Replaces three's lights_fragment_begin in paper materials: the paper key (with its contact-hardening shadow and the
// world's colour leaking into it, the back-lit glow of thin card), the fill, the sky/ground bounce and four glows.
const PAPER_LIGHTS_FRAGMENT = /* glsl */ `
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
float paperKeyShadow = 1.0;
float paperKeyShadowT = 1.0;
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( receiveShadow ) {
    DirectionalLightShadow paperS = directionalLightShadows[ 0 ];
    paperKeyShadow = getShadow( directionalShadowMap[ 0 ], paperS.shadowMapSize, paperS.shadowIntensity, paperS.shadowBias, paperS.shadowRadius, vDirectionalShadowCoord[ 0 ] );
    #ifdef PAPERCRAFT_PCSS
      paperKeyShadowT = orLitT;
    #else
      paperKeyShadowT = paperKeyShadow;
    #endif
    paperKeyShadow = mix( 1.0, paperKeyShadow, uPaperShadowK );
    paperKeyShadowT = mix( 1.0, paperKeyShadowT, uPaperShadowK );
  }
#endif
{
  vec3 N = geometryNormal;
  vec3 irr = vec3( 0.0 );
  vec3 kd = normalize( ( viewMatrix * vec4( uPaperKeyDir, 0.0 ) ).xyz );
  float nl = dot( N, kd );
  irr += saturate( ( nl + uPaperWrap ) / ( 1.0 + uPaperWrap ) ) * uPaperKeyColor * mix( uPaperLeak, vec3( 1.0 ), paperKeyShadow );
  irr += saturate( ( - nl + 0.1 ) / 1.1 ) * uPaperTrans * uPaperTransTint * uPaperKeyColor * paperKeyShadowT;
  vec3 fd = normalize( ( viewMatrix * vec4( uPaperFillDir, 0.0 ) ).xyz );
  irr += saturate( ( dot( N, fd ) + uPaperWrap ) / ( 1.0 + uPaperWrap ) ) * uPaperFillColor;
  for ( int i = 0; i < 4; i ++ ) {
    vec3 L = ( viewMatrix * vec4( uPaperPointPos[ i ], 1.0 ) ).xyz - geometryPosition;
    float d = length( L );
    float att = pow( saturate( 1.0 - d / uPaperPointRange[ i ] ), 2.0 );
    irr += saturate( ( dot( N, L / max( d, 1e-4 ) ) + uPaperWrap ) / ( 1.0 + uPaperWrap ) ) * uPaperPointColor[ i ] * att;
  }
  reflectedLight.directDiffuse += irr * BRDF_Lambert( material.diffuseColor );
}
vec3 iblIrradiance = vec3( 0.0 );
vec3 irradiance = mix( uPaperGround, uPaperSky, dot( geometryNormal, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) ) * 0.5 + 0.5 );
`;

const PAPER_LIGHTS_PARS = /* glsl */ `
uniform vec3 uPaperKeyDir; uniform vec3 uPaperKeyColor; uniform vec3 uPaperFillDir; uniform vec3 uPaperFillColor;
uniform vec3 uPaperSky; uniform vec3 uPaperGround;
uniform vec3 uPaperPointPos[ 4 ]; uniform vec3 uPaperPointColor[ 4 ]; uniform float uPaperPointRange[ 4 ];
`;

// ---- GPU hinges --------------------------------------------------------------------------------------------------
// Every card vertex carries its hinge: aHinge = (pivot x, y, z, yaw of the fold line), aAnim = (pop delay s, sway
// amplitude rad, sway phase, slot: 0 = a card, +-1 = a half of a slotted cross). Folded (p = 0) a card lies face-up
// on the page behind its fold line; it rises with an overshoot that settles in about a second, like the kit's
// FlapSpring. A slotted cross's halves fold flat onto the main plane first and swing open as it rises.
const HINGE_PARS_HEAD = /* glsl */ `
attribute vec4 aHinge;
attribute vec4 aAnim;
uniform float uPaperTime; uniform float uPopStart; uniform float uPopAll; uniform float uWind;
vec3 paperRotY( vec3 v, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * v.x + s * v.z, v.y, - s * v.x + c * v.z ); }
vec3 paperRotAxis( vec3 v, vec3 k, float a ) { float c = cos( a ), s = sin( a ); return v * c + cross( k, v ) * s + k * dot( k, v ) * ( 1.0 - c ); }
float paperPop( float t ) {
  if ( uPopAll > 0.5 ) return 1.0;
  if ( uPopStart < 0.0 || t <= 0.0 ) return 0.0;
  // a damped spring from flat to standing: ~12 % overshoot, two or three small quivers, still by ~1.1 s
  float w = 11.0, z = 0.36;
  float wd = w * sqrt( 1.0 - z * z );
  return 1.0 - exp( - z * w * t ) * ( cos( wd * t ) + z * w / wd * sin( wd * t ) );
}
`;

const HINGE_FN = /* glsl */ `
void paperHinge( inout vec3 pos, inout vec3 nrm ) {
  vec3 pivot = aHinge.xyz;
  float yaw = aHinge.w;
  float p = aAnim.x < -100.0 ? 1.0 : paperPop( uPaperTime - uPopStart - aAnim.x ); // -1000: always standing
  vec3 axis = vec3( cos( yaw ), 0.0, - sin( yaw ) );
  // slotted halves: swung shut onto the main plane while folded, open by the time the card stands
  if ( abs( aAnim.w ) > 0.5 ) {
    float k = clamp( ( p - 0.12 ) / 0.7, 0.0, 1.0 ); k = k * k * ( 3.0 - 2.0 * k );
    float a = 1.5707963 * ( 1.0 - k );
    pos = pivot + paperRotY( pos - pivot, a );
    nrm = paperRotY( nrm, a );
  }
  // the page hinge (folded back, face-up) plus a little wind about the same fold line
  float sway = aAnim.y * uWind * ( sin( uPaperTime * 1.3 + aAnim.z ) * 0.7 + sin( uPaperTime * 2.9 + aAnim.z * 1.7 ) * 0.3 );
  float ang = ( - 1.5607963 ) * ( 1.0 - p ) + sway * clamp( p, 0.0, 1.0 );
  pos = pivot + paperRotAxis( pos - pivot, axis, ang );
  nrm = paperRotAxis( nrm, axis, ang );
}
`;

const HINGE_PARS = HINGE_PARS_HEAD + HINGE_FN;

export type PaperMaterialOptions = {
  color?: THREE.ColorRepresentation;
  map?: THREE.Texture | null;
  normalMap?: THREE.Texture | null;
  normalScale?: number;
  emissiveMap?: THREE.Texture | null;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  vertexColors?: boolean;
  alphaTest?: number;
  side?: THREE.Side;
  hinged?: boolean; // the geometry carries aHinge / aAnim
  flicker?: boolean; // glowing prints breathe like fire
  /** world-space uv for the fibre map (sides and plain card): the paper's own grain, whatever the geometry's uv */
  fibreScale?: number;
  /** the scene's lights and clock (default: Moria's) */
  lights?: PaperLights;
  anim?: PaperAnim;
};

/**
 * Dead-matte paper: Lambert with a soft terminator, shadows that leak the world's colour instead of going black, a
 * back-lit glow. No specular, no reflections: any sheen at grazing angles reads as plastic or wet.
 */
export function paperMaterial(o: PaperMaterialOptions = {}) {
  // (the base colour is multiplied by these lights only; three's lights in the scene do not reach paper)
  const m = new THREE.MeshLambertMaterial({
    color: o.color ?? "#ffffff",
    map: o.map ?? null,
    normalMap: o.normalMap ?? null,
    emissiveMap: o.emissiveMap ?? null,
    vertexColors: !!o.vertexColors,
    side: o.side ?? THREE.FrontSide,
    ...(o.alphaTest ? { alphaTest: o.alphaTest } : {}),
  });
  if (o.normalMap) m.normalScale.set(o.normalScale ?? 0.6, o.normalScale ?? 0.6);
  if (o.emissive) {
    m.emissive.set(o.emissive);
    m.emissiveIntensity = o.emissiveIntensity ?? 1;
  }
  const key = `paper-${o.hinged ? "h" : ""}${o.flicker ? "f" : ""}${o.alphaTest ? "a" : ""}${o.fibreScale ? "w" : ""}`;
  const L = o.lights ?? PAPER_LIGHTS, A = o.anim ?? PAPER_ANIM;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperWrap = PAPER_LIGHT.wrap;
    shader.uniforms.uPaperLeak = L.leak;
    shader.uniforms.uPaperTrans = PAPER_LIGHT.trans;
    shader.uniforms.uPaperTransTint = PAPER_LIGHT.transTint;
    shader.uniforms.uPaperTime = A.time;
    shader.uniforms.uPopStart = A.popStart;
    shader.uniforms.uPopAll = A.popAll;
    shader.uniforms.uWind = A.wind;
    shader.uniforms.uFlicker = A.flicker;
    shader.uniforms.uPaperKeyDir = L.keyDir;
    shader.uniforms.uPaperKeyColor = L.keyColor;
    shader.uniforms.uPaperFillDir = L.fillDir;
    shader.uniforms.uPaperFillColor = L.fillColor;
    shader.uniforms.uPaperSky = L.sky;
    shader.uniforms.uPaperGround = L.ground;
    shader.uniforms.uPaperPointPos = L.pointPos;
    shader.uniforms.uPaperPointColor = L.pointColor;
    shader.uniforms.uPaperPointRange = L.pointRange;
    shader.uniforms.uPaperSeam = L.seam;
    shader.uniforms.uPaperShadowK = L.shadowK;
    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;
    // the cut at the scene's seams (in the shader, not three's clipping planes: those make a second copy of every
    // shader, and the warm-up compile cannot know which one a frame will want)
    vs = vs
      .replace("#include <common>", "#include <common>\nvarying vec3 vPaperSeamW;")
      .replace("#include <project_vertex>", "#include <project_vertex>\nvPaperSeamW = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;");
    fs = fs
      .replace("#include <common>", "#include <common>\nvarying vec3 vPaperSeamW;\nuniform vec4 uPaperSeam[ 2 ];")
      .replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif ( dot( vec4( vPaperSeamW, 1.0 ), uPaperSeam[ 0 ] ) < 0.0 || dot( vec4( vPaperSeamW, 1.0 ), uPaperSeam[ 1 ] ) < 0.0 ) discard;",
      );
    if (o.hinged) {
      vs = vs
        .replace("#include <common>", "#include <common>\n" + HINGE_PARS)
        .replace(
          "#include <beginnormal_vertex>",
          "#include <beginnormal_vertex>\nvec3 paperPos = vec3( position );\npaperHinge( paperPos, objectNormal );",
        )
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed = paperPos;");
    }
    if (o.flicker || o.fibreScale) {
      vs = vs
        .replace("#include <common>", "#include <common>\nvarying vec3 vPaperWorld;")
        .replace(
          "#include <project_vertex>",
          "#include <project_vertex>\nvPaperWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;",
        );
      fs = fs.replace("#include <common>", "#include <common>\nvarying vec3 vPaperWorld;\nuniform float uPaperTime; uniform float uFlicker;");
    }
    if (o.flicker) {
      fs = fs.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        {
          vec3 w = vPaperWorld * 2.2;
          float f = sin( uPaperTime * 7.3 + w.x * 3.1 + w.z * 2.3 ) * 0.5 + sin( uPaperTime * 4.1 - w.y * 4.7 + w.x ) * 0.35 + sin( uPaperTime * 13.0 + w.z * 5.0 ) * 0.15;
          totalEmissiveRadiance *= 1.0 + 0.22 * f * uFlicker;
        }`,
      );
    }
    fs = fs
      .replace("#include <lights_lambert_pars_fragment>", LAMBERT_PAPER + PAPER_LIGHTS_PARS)
      .replace("#include <lights_fragment_begin>", PAPER_LIGHTS_FRAGMENT);
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => key;
  return m;
}

/** The shadow caster for hinged geometry: the same hinge motion, and alpha-tested cutouts cast their own silhouette. */
export function paperDepthMaterial({ map = null, alphaTest = 0, anim = PAPER_ANIM }: { map?: THREE.Texture | null; alphaTest?: number; anim?: PaperAnim } = {}) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperTime = anim.time;
    shader.uniforms.uPopStart = anim.popStart;
    shader.uniforms.uPopAll = anim.popAll;
    shader.uniforms.uWind = anim.wind;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\n" + HINGE_PARS)
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvec3 paperN = vec3( 0.0, 0.0, 1.0 );\npaperHinge( transformed, paperN );",
      );
  };
  m.customProgramCacheKey = () => `paper-depth-${alphaTest > 0 ? "a" : ""}`;
  return m;
}

// ---- contact-hardening soft shadows ------------------------------------------------------------------------------
/**
 * Patch three's BASIC shadow path into PCSS (blocker search + a filter as wide as the gap): crisp where a card meets
 * the page, wider with the gap, the cue that separates stacked paper. The kit's enableSoftShadows, unchanged in
 * substance. Call once before the first render with the key's shadow camera size; renderer.shadowMap.type must be
 * THREE.BasicShadowMap. softness = penumbra width per unit of caster-receiver gap.
 */
export function enableSoftShadows({
  width,
  range,
  softness = 0.26,
  maxPenumbra = 1.2,
  minPenumbra = 0.02,
  sheet = 0.3,
  blockerSamples = 12,
  filterSamples = 20,
}: {
  width: number;
  range: number;
  softness?: number;
  maxPenumbra?: number;
  minPenumbra?: number;
  sheet?: number;
  blockerSamples?: number;
  filterSamples?: number;
}) {
  const chunk = THREE.ShaderChunk.shadowmap_pars_fragment;
  if (chunk.includes("papercraftPCSS")) return true;
  const f = (v: number) => v.toFixed(6);
  const fn = /* glsl */ `
#define PAPERCRAFT_PCSS
#define OR_SEARCH_UV ${f(maxPenumbra / width)}
#define OR_PENUMBRA ${f((range * softness) / width)}
#define OR_MIN_UV ${f(minPenumbra / width)}
#define OR_THICK ${f(sheet / range)}
float orLitT = 1.0;
float orIGN( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec2 orVogel( int i, int n, float phi ) { float r = sqrt( ( float( i ) + 0.5 ) / float( n ) ); float t = float( i ) * 2.39996323 + phi; return vec2( cos( t ), sin( t ) ) * r; }
float papercraftPCSS( sampler2D sm, vec2 uv, float zr ) {
  float phi = orIGN( gl_FragCoord.xy ) * 6.2831853;
  float blk = 0.0; float n = 0.0;
  for ( int i = 0; i < ${blockerSamples}; i ++ ) {
    float d = textureLod( sm, uv + orVogel( i, ${blockerSamples}, phi ) * OR_SEARCH_UV, 0.0 ).r;
    if ( d < zr ) { blk += d; n += 1.0; }
  }
  if ( n < 0.5 ) { orLitT = 1.0; return 1.0; }
  blk /= n;
  float rad = clamp( ( zr - blk ) * OR_PENUMBRA, OR_MIN_UV, OR_SEARCH_UV );
  float s = 0.0; float st = 0.0;
  for ( int i = 0; i < ${filterSamples}; i ++ ) {
    float d = textureLod( sm, uv + orVogel( i, ${filterSamples}, phi + 1.7 ) * rad, 0.0 ).r;
    s += step( zr, d ); st += step( zr - OR_THICK, d );
  }
  orLitT = st / float( ${filterSamples} );
  return s / float( ${filterSamples} );
}
`;
  const basic = chunk.lastIndexOf("float getShadow( sampler2D shadowMap");
  const read = "float depth = texture2D( shadowMap, shadowCoord.xy ).r;";
  const at = basic < 0 ? -1 : chunk.indexOf(read, basic);
  if (at < 0) {
    console.warn("paper: shadow chunk changed in this three version; soft shadows disabled");
    return false;
  }
  const patched =
    chunk.slice(0, at) +
    "return mix( 1.0, papercraftPCSS( shadowMap, shadowCoord.xy, shadowCoord.z ), shadowIntensity );\n" +
    chunk.slice(at);
  THREE.ShaderChunk.shadowmap_pars_fragment = patched.replace(
    "#ifdef USE_SHADOWMAP",
    "#ifdef USE_SHADOWMAP\n" + fn,
  );
  return true;
}
