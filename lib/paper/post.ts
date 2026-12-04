// The macro lens: tilt-shift depth of field (from depth AND screen height) -> contact occlusion, light falloff and a
// silhouette depth line -> ACES grade -> haze -> vignette -> grain. Ported from the papercraft kit's PaperPost
// (github.com/xikhar/papercraft, MIT, lib/papercraft/LICENSE).
// Ours: `mix` blends between the room's own tone mapping (the scenes not yet made of paper keep the exact look they
// had: setupCustomToneMapping's curve) and the paper lens, so the lens fades in as the camera enters a paper scene
// and costs one plain pass elsewhere.
import * as THREE from "three";

const _ca = new THREE.Color(), _cb = new THREE.Color();

export const LENS_DEFAULTS = {
  focusBand: 0.3,
  ramp: 0.3,
  maxBlur: 16,
  nearGain: 1.6,
  farGain: 1.0,
  depthWeight: 0.8,
  taps: 32,
  highlightBoost: 0.35,
  falloff: 0.12,
  falloffTint: 0.07,
  edgeLine: 0.3,
  edgeLineColor: "#c2aa94",
  edgeLinePx: 1.1,
  ao: 1.2,
  aoRadius: 1.6,
  aoBias: 0.08,
  aoTint: "#5a3214",
  exposure: 0.82,
  tint: [1.03, 0.985, 0.98] as [number, number, number],
  saturation: 0.96,
  contrast: 1.18,
  greenDesat: 0.3,
  shadowTint: "#3a200c",
  shadowLift: 0.03,
  haze: "#d8bf8e",
  hazeStart: 34,
  hazeEnd: 95,
  hazeAmount: 0.3,
  vignette: 0.03,
  vignetteColor: "#2a170b",
  grain: 0.012,
  grainSize: 1.3,
  chroma: 0.55,
  sharpen: 0.3,
};
export type LensOptions = typeof LENS_DEFAULTS;

const VERT = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const COMMON = /* glsl */ `
#include <packing>
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uRes; uniform float uNear; uniform float uFar;
uniform vec4 uDof;  // focusY (0..1 from bottom), focus view depth, band, ramp
uniform vec4 uDof2; // max blur px, near gain, far gain, depth weight
uniform float uKD;
varying vec2 vUv;
float rawDepth( vec2 uv ) { return textureLod( tDepth, uv, 0.0 ).r; }
float viewDepth( vec2 uv ) { return -perspectiveDepthToViewZ( rawDepth( uv ), uNear, uFar ); }
float coc( vec2 uv ) {
  float z = viewDepth( uv );
  float c = mix( uv.y - uDof.x, ( z - uDof.y ) / uDof.y * uKD, uDof2.w );
  float a = clamp( ( abs( c ) - uDof.z * 0.5 ) / uDof.w, 0.0, 1.0 );
  a = a * a * ( 3.0 - 2.0 * a ) * 0.35 + a * 0.65;
  return min( a * ( c < 0.0 ? uDof2.y : uDof2.z ), 1.0 ) * uDof2.x;
}
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float hash12( vec2 p ) { vec3 p3 = fract( vec3( p.xyx ) * 0.1031 ); p3 += dot( p3, p3.yzx + 33.33 ); return fract( ( p3.x + p3.y ) * p3.z ); }
`;

const DOF_FRAG =
  COMMON +
  /* glsl */ `
uniform float uBoost;
void main() {
  vec2 texel = 1.0 / uRes;
  vec3 base = textureLod( tColor, vUv, 0.0 ).rgb;
  float c = coc( vUv );
  if ( c < 0.6 ) { gl_FragColor = vec4( base, 1.0 ); return; }
  float phi = hash12( gl_FragCoord.xy ) * 6.2831853;
  vec3 acc = base; float wsum = 1.0;
  for ( int i = 0; i < TAPS; i ++ ) {
    float tr = pow( ( float( i ) + 0.5 ) / float( TAPS ), 0.75 );
    float t = float( i ) * 2.39996323 + phi;
    vec2 o = vec2( cos( t ), sin( t ) ) * tr * c;
    vec2 uv = vUv + o * texel;
    float d = length( o );
    float w = smoothstep( d - 1.0, d + 1.0, coc( uv ) ) * pow( tr, 0.6667 );
    vec3 s = min( textureLod( tColor, uv, 0.0 ).rgb, vec3( 24.0 ) );
    w *= 1.0 + uBoost * min( dot( s, vec3( 0.2126, 0.7152, 0.0722 ) ), 6.0 );
    acc += s * w; wsum += w;
  }
  gl_FragColor = vec4( acc / wsum, 1.0 );
}
`;

const GRADE_FRAG =
  COMMON +
  /* glsl */ `
uniform sampler2D tSharp;
uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform vec3 uFocusW; uniform vec3 uRight; uniform float uFallR;
uniform vec4 uGrade;
uniform vec3 uTint; uniform vec3 uShadowTint; uniform float uGreen;
uniform vec4 uFall;
uniform vec3 uEdgeCol;
uniform vec4 uAo;
uniform vec3 uAoTint; uniform vec2 uProjXY;
uniform vec3 uHaze; uniform vec3 uHazeP;
uniform vec4 uLens;
uniform vec3 uVignetteColor; uniform float uTime; uniform float uSharpen;
uniform float uMix; uniform float uRoomExposure;
vec3 aces( vec3 x ) { return clamp( ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 ), 0.0, 1.0 ); }
vec3 toSRGB( vec3 c ) { c = max( c, 0.0 ); return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( 0.0031308, c ) ); }
float luma( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
// the room's own look (components/setupCustomToneMapping.ts), in linear light, then to the display
vec3 roomLook( vec3 color ) {
  color *= uRoomExposure * 4.5;
  color = color / ( color + vec3( 1.0 ) );
  float l = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
  color = mix( vec3( l ), color, 0.75 );
  color = pow( max( color, 0.0 ), vec3( 2.0 ) );
  return toSRGB( color );
}
vec3 viewAt( vec2 uv ) { vec4 v = uInvProj * vec4( uv * 2.0 - 1.0, rawDepth( uv ) * 2.0 - 1.0, 1.0 ); return v.xyz / v.w; }
float contactAO( vec2 uv, vec2 texel ) {
  vec3 P = viewAt( uv );
  if ( -P.z > uFar * 0.9 ) return 1.0;
  vec3 pr = viewAt( uv + vec2( texel.x, 0.0 ) ), pl = viewAt( uv - vec2( texel.x, 0.0 ) );
  vec3 pu = viewAt( uv + vec2( 0.0, texel.y ) ), pd = viewAt( uv - vec2( 0.0, texel.y ) );
  vec3 dx = abs( pr.z - P.z ) < abs( P.z - pl.z ) ? pr - P : P - pl;
  vec3 dy = abs( pu.z - P.z ) < abs( P.z - pd.z ) ? pu - P : P - pd;
  vec3 N = normalize( cross( dx, dy ) );
  float R = uAo.y;
  vec2 rUv = R * uProjXY / ( 2.0 * max( -P.z, 1e-3 ) );
  float phi = ign( gl_FragCoord.xy * 1.37 ) * 6.2831853, occ = 0.0;
  for ( int i = 0; i < 10; i ++ ) {
    float r = sqrt( ( float( i ) + 0.5 ) / 10.0 ), t = float( i ) * 2.39996323 + phi;
    vec3 v = viewAt( uv + vec2( cos( t ), sin( t ) ) * r * rUv ) - P;
    float dv = dot( v, v );
    float fall = clamp( 1.0 - dv / ( R * R ), 0.0, 1.0 );
    occ += min( max( dot( v, N ) - uAo.z, 0.0 ) / ( dv + 1e-4 ) * R, 1.6 ) * fall;
  }
  return clamp( 1.0 - uAo.x * occ / 10.0, 0.0, 1.0 );
}
vec3 worldAt( vec2 uv, float depth ) {
  vec4 v = uInvProj * vec4( uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0 );
  return ( uCamWorld * vec4( v.xyz / v.w, 1.0 ) ).xyz;
}
void main() {
  vec2 texel = 1.0 / uRes;
  if ( uMix <= 0.0 ) { gl_FragColor = vec4( roomLook( texture2D( tSharp, vUv ).rgb ), 1.0 ); return; }
  vec2 d = vUv - 0.5;
  float c = coc( vUv );
  vec2 ca = d * dot( d, d ) * 4.0 * uLens.w * texel;
  vec3 col = vec3( texture2D( tColor, vUv + ca ).r, texture2D( tColor, vUv ).g, texture2D( tColor, vUv - ca ).b );
  vec3 room = roomLook( texture2D( tSharp, vUv ).rgb );
  if ( c > 2.0 ) {
    float rr = min( c * 0.18, 3.0 ); vec3 sm = col;
    for ( int k = 0; k < 6; k ++ ) { float a = float( k ) * 1.0471976 + 0.5; sm += texture2D( tColor, vUv + vec2( cos( a ), sin( a ) ) * rr * texel ).rgb; }
    col = mix( col, sm / 7.0, smoothstep( 2.0, 5.0, c ) );
  }
  if ( c < 0.6 && uSharpen > 0.0 ) {
    vec3 n = texture2D( tSharp, vUv + vec2( texel.x, 0.0 ) ).rgb + texture2D( tSharp, vUv - vec2( texel.x, 0.0 ) ).rgb
           + texture2D( tSharp, vUv + vec2( 0.0, texel.y ) ).rgb + texture2D( tSharp, vUv - vec2( 0.0, texel.y ) ).rgb;
    col += clamp( ( col - n * 0.25 ) * uSharpen, -0.25, 0.25 ) * ( 1.0 - c / 0.6 );
  }
  float depth = rawDepth( vUv );
  vec3 wp = worldAt( vUv, depth );
  if ( uAo.x > 0.0 ) col *= mix( uAoTint, vec3( 1.0 ), mix( contactAO( vUv, texel ), 1.0, smoothstep( 2.0, 8.0, c ) ) );
  float t = clamp( dot( wp - uFocusW, uRight ) / uFallR, -1.0, 1.0 );
  col *= ( 1.0 - uFall.x * t ) * vec3( 1.0 - uFall.y * 0.5 * t, 1.0, 1.0 + uFall.y * t );
  if ( uFall.z > 0.0 ) {
    float z = viewDepth( vUv ), r = uFall.w;
    float zf = max( max( viewDepth( vUv + vec2( r, 0.0 ) * texel ), viewDepth( vUv - vec2( r, 0.0 ) * texel ) ),
                    max( viewDepth( vUv + vec2( 0.0, r ) * texel ), viewDepth( vUv - vec2( 0.0, r ) * texel ) ) );
    float zs = 0.0035 * z;
    float line = smoothstep( zs, zs * 2.6, zf - z ) * uFall.z * ( 1.0 - smoothstep( 1.5, 4.0, c ) );
    col = mix( col, col * uEdgeCol, clamp( line, 0.0, 1.0 ) );
  }
  col = aces( col * uGrade.x * uTint );
  float l = luma( col );
  col = max( mix( vec3( l ), col, uGrade.z ), 0.0 );
  col = toSRGB( col );
  col = ( col - 0.42 ) * uGrade.y + 0.42;
  float gm = smoothstep( 0.1, 0.3, col.g - col.b ) * smoothstep( -0.2, -0.05, col.g - col.r ) * uGreen;
  col = mix( col, mix( vec3( luma( col ) ), col, 0.45 ) * vec3( 0.97, 1.0, 1.03 ), clamp( gm, 0.0, 1.0 ) );
  col += uShadowTint * uGrade.w * ( 1.0 - smoothstep( 0.0, 0.45, l ) );
  vec2 rel = wp.xz - uFocusW.xz; vec2 rg = normalize( uRight.xz ); vec2 fg = vec2( -rg.y, rg.x );
  float hd = length( vec2( dot( rel, rg ) * 0.75, max( 0.0, -dot( rel, fg ) ) ) );
  float h = depth >= 0.99999 ? 1.0 : smoothstep( uHazeP.x, uHazeP.y, hd );
  col = mix( col, uHaze, h * uHazeP.z );
  float vg = smoothstep( 0.2, 0.85, length( d * vec2( 1.0, 0.85 ) ) * 1.15 );
  col = mix( col, uVignetteColor, vg * uLens.x );
  vec2 gp = floor( gl_FragCoord.xy / uLens.z );
  float nz = hash12( gp + floor( uTime * 60.0 ) * 17.0 ) - 0.5;
  col += nz * uLens.y * ( 0.35 + 1.3 * sqrt( max( l, 0.0 ) ) * ( 1.0 - 0.6 * l ) ) * ( 1.0 - smoothstep( 1.0, 4.0, c ) );
  gl_FragColor = vec4( mix( room, clamp( col, 0.0, 1.0 ), uMix ), 1.0 );
}
`;

function displayColor(hex: string) {
  const c = new THREE.Color(hex);
  c.convertLinearToSRGB();
  return new THREE.Vector3(c.r, c.g, c.b);
}
function linearColor(hex: string) {
  const c = new THREE.Color(hex);
  return new THREE.Vector3(c.r, c.g, c.b);
}

/**
 * const post = new PaperPost(renderer, { ...lens }); every frame: post.focus.copy(point); post.render(scene, camera,
 * time, mix). setSize(w, h) on resize (device pixels come from the renderer's pixel ratio).
 */
export class PaperPost {
  renderer: THREE.WebGLRenderer;
  o: LensOptions;
  focus = new THREE.Vector3();
  roomExposure = 1.2;
  rtScene: THREE.WebGLRenderTarget;
  rtDof: THREE.WebGLRenderTarget;
  dof: THREE.ShaderMaterial;
  grade: THREE.ShaderMaterial;
  quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad: THREE.Mesh;
  bandScale = 1;
  magnify = 1;
  private S = 1080;
  private _p = new THREE.Vector3();
  private _v = new THREE.Vector3();
  private _fwd = new THREE.Vector3();

  constructor(renderer: THREE.WebGLRenderer, opts: Partial<LensOptions> = {}, samples = 4) {
    this.renderer = renderer;
    this.o = { ...LENS_DEFAULTS, ...opts };
    const rtOpts = { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace } as const;
    this.rtScene = new THREE.WebGLRenderTarget(2, 2, { ...rtOpts, samples });
    this.rtScene.depthTexture = new THREE.DepthTexture(2, 2);
    this.rtDof = new THREE.WebGLRenderTarget(2, 2, rtOpts);
    const shared = {
      tDepth: { value: this.rtScene.depthTexture },
      uRes: { value: new THREE.Vector2(2, 2) },
      uNear: { value: 0.1 },
      uFar: { value: 100 },
      uDof: { value: new THREE.Vector4() },
      uDof2: { value: new THREE.Vector4() },
      uKD: { value: 1 },
    };
    this.dof = new THREE.ShaderMaterial({
      defines: { TAPS: this.o.taps },
      vertexShader: VERT,
      fragmentShader: DOF_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...shared, tColor: { value: this.rtScene.texture }, uBoost: { value: this.o.highlightBoost } },
    });
    this.grade = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: GRADE_FRAG,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...shared,
        tColor: { value: this.rtDof.texture },
        tSharp: { value: this.rtScene.texture },
        uInvProj: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uFocusW: { value: this.focus },
        uRight: { value: new THREE.Vector3(1, 0, 0) },
        uFallR: { value: 30 },
        uGrade: { value: new THREE.Vector4() },
        uTint: { value: new THREE.Vector3() },
        uShadowTint: { value: new THREE.Vector3() },
        uGreen: { value: 0 },
        uFall: { value: new THREE.Vector4() },
        uEdgeCol: { value: new THREE.Vector3() },
        uAo: { value: new THREE.Vector4() },
        uAoTint: { value: new THREE.Vector3() },
        uProjXY: { value: new THREE.Vector2(1, 1) },
        uHaze: { value: new THREE.Vector3() },
        uHazeP: { value: new THREE.Vector3() },
        uLens: { value: new THREE.Vector4() },
        uVignetteColor: { value: new THREE.Vector3() },
        uTime: { value: 0 },
        uSharpen: { value: 0 },
        uMix: { value: 0 },
        uRoomExposure: { value: 1.2 },
      },
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.dof);
    this.quad.frustumCulled = false;
    this.apply();
  }

  dispose() {
    this.rtScene.depthTexture?.dispose();
    this.rtScene.dispose();
    this.rtDof.dispose();
    this.dof.dispose();
    this.grade.dispose();
    this.quad.geometry.dispose();
  }

  /** Switch to another lens (options over the defaults). */
  setLens(opts: Partial<LensOptions>) {
    this.o = { ...LENS_DEFAULTS, ...opts };
    this.apply();
  }

  /**
   * Between two lenses (t 0 = a, 1 = b), for the glide from one scene into the next: numbers and colours blend; the
   * tap count (a shader define) stays a's.
   */
  blendLens(a: Partial<LensOptions>, b: Partial<LensOptions>, t: number) {
    const A = { ...LENS_DEFAULTS, ...a } as Record<string, unknown>, B = { ...LENS_DEFAULTS, ...b } as Record<string, unknown>;
    const o: Record<string, unknown> = {};
    for (const k of Object.keys(A)) {
      const x = A[k], y = B[k];
      if (k === "taps") o[k] = x;
      else if (typeof x === "number" && typeof y === "number") o[k] = x + (y - x) * t;
      else if (Array.isArray(x) && Array.isArray(y)) o[k] = x.map((v: number, i: number) => v + (y[i] - v) * t);
      else if (typeof x === "string" && typeof y === "string") o[k] = "#" + _ca.set(x).lerp(_cb.set(y), t).getHexString();
      else o[k] = x;
    }
    this.o = o as LensOptions;
    this.apply();
  }

  /** Re-read this.o after changing options. */
  apply() {
    const o = this.o;
    const u = this.grade.uniforms;
    u.uGrade.value.set(o.exposure, o.contrast, o.saturation, o.shadowLift);
    u.uTint.value.set(...o.tint);
    u.uShadowTint.value.copy(displayColor(o.shadowTint));
    u.uGreen.value = o.greenDesat;
    u.uEdgeCol.value.copy(linearColor(o.edgeLineColor));
    u.uAo.value.set(o.ao, o.aoRadius, o.aoBias, 0);
    u.uAoTint.value.copy(linearColor(o.aoTint));
    u.uHaze.value.copy(displayColor(o.haze));
    u.uHazeP.value.set(o.hazeStart, o.hazeEnd, o.hazeAmount);
    u.uVignetteColor.value.copy(displayColor(o.vignetteColor));
    u.uSharpen.value = o.sharpen;
    this.dof.uniforms.uBoost.value = o.highlightBoost;
  }

  /** Drawing-buffer size in device pixels; scale < 1 renders the scene smaller and the last pass scales it up. */
  setSize(W: number, H: number, scale = 1) {
    W = Math.max(2, Math.round(W * scale));
    H = Math.max(2, Math.round(H * scale));
    if (this.rtScene.width === W && this.rtScene.height === H) return;
    this.rtScene.setSize(W, H);
    this.rtDof.setSize(W, H);
    this.dof.uniforms.uRes.value.set(W, H);
    this.S = Math.min(W, H);
    const taps = Math.round(this.o.taps * Math.min(2, Math.max(1, this.S / 1080)));
    if (this.dof.defines.TAPS !== taps) {
      this.dof.defines.TAPS = taps;
      this.dof.needsUpdate = true;
    }
  }

  /** Render the scene through the lens. mix: 0 = the room's own look (one plain pass), 1 = the full paper lens. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time = 0, mix = 1) {
    const { renderer, o } = this;
    const u = this.dof.uniforms;
    const g = this.grade.uniforms;
    g.uMix.value = mix;
    g.uRoomExposure.value = this.roomExposure;
    renderer.setRenderTarget(this.rtScene);
    renderer.render(scene, camera);
    if (mix > 0) {
      const k = (this.S / 1080) * this.magnify;
      const bs = this.bandScale;
      camera.updateMatrixWorld();
      const p = this._p.copy(this.focus).project(camera);
      const fz = Math.max(0.01, -this._v.copy(this.focus).applyMatrix4(camera.matrixWorldInverse).z);
      const fovY = THREE.MathUtils.degToRad(camera.fov);
      camera.getWorldDirection(this._fwd);
      const pitch = Math.max(0.05, Math.asin(Math.min(0.999, -this._fwd.y)));
      u.uKD.value = Math.min(9, 1 / (fovY * (Math.cos(pitch) / Math.sin(pitch))));
      u.uNear.value = camera.near;
      u.uFar.value = camera.far;
      u.uDof.value.set(THREE.MathUtils.clamp(p.y * 0.5 + 0.5, 0.1, 0.9), fz, o.focusBand * bs, Math.max(0.02, o.ramp * bs));
      u.uDof2.value.set(o.maxBlur * k * mix, o.nearGain, o.farGain, o.depthWeight);
      g.uInvProj.value.copy(camera.projectionMatrixInverse);
      g.uProjXY.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
      g.uCamWorld.value.copy(camera.matrixWorld);
      g.uRight.value.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize();
      g.uFallR.value = fz * Math.tan(fovY / 2) * camera.aspect * 1.25;
      g.uFall.value.set(o.falloff, o.falloffTint, o.edgeLine, o.edgeLinePx * Math.max(1, k));
      g.uLens.value.set(o.vignette, o.grain, o.grainSize * Math.max(1, k), o.chroma * k);
      g.uTime.value = time;
      this.quad.material = this.dof;
      renderer.setRenderTarget(this.rtDof);
      renderer.render(this.quad, this.quadCam);
    }
    this.quad.material = this.grade;
    renderer.setRenderTarget(null);
    renderer.render(this.quad, this.quadCam);
  }
}
