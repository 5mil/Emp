// Procedural Material Shaders & Lightweight DDGI-Style Bounce Probe Grid for WebGL
// 1. Dynamic rain wetness & world-space puddle reflection shader injection (onBeforeCompile)
// 2. Wrap-diffuse skin subsurface scattering (SSS) shader injection for human characters
// 3. Lightweight indirect GI bounce probe lights (warm brick bounce / cool sky fill / corner glow)

import * as THREE from 'three';

export interface WetnessUniforms {
  uWetness: { value: number };
  uTime: { value: number };
  uWetGrid?: { value: THREE.DataTexture | null };
  uWetGridBounds?: { value: THREE.Vector4 };
}

/**
 * Injects world-space procedural rain puddles driven by the 2D dynamic wetness grid,
 * upward normal exposure, darkening damp masonry, Fresnel sky sheen, and rain ripple rings.
 */
export function applyDynamicWetnessShader(
  material: THREE.MeshStandardMaterial,
  uniforms: WetnessUniforms
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWetness = uniforms.uWetness;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWetGrid = uniforms.uWetGrid ?? { value: null };
    shader.uniforms.uWetGridBounds = uniforms.uWetGridBounds ?? {
      value: new THREE.Vector4(-120, -120, 1 / 240, 1 / 240),
    };
    shader.uniforms.uHasWetGrid = { value: uniforms.uWetGrid?.value ? 1.0 : 0.0 };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vEkWorldPos;
         varying vec3 vEkWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vEkWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
         vEkWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWetness;
         uniform float uTime;
         uniform sampler2D uWetGrid;
         uniform vec4 uWetGridBounds;
         uniform float uHasWetGrid;
         varying vec3 vEkWorldPos;
         varying vec3 vEkWorldNormal;
         float ekHash21(vec2 p) {
           p = fract(p * vec2(123.34, 456.21));
           p += dot(p, p + 45.32);
           return fract(p.x * p.y);
         }
         float ekNoise(vec2 p) {
           vec2 i = floor(p);
           vec2 f = fract(p);
           f = f * f * (3.0 - 2.0 * f);
           float a = ekHash21(i);
           float b = ekHash21(i + vec2(1.0, 0.0));
           float c = ekHash21(i + vec2(0.0, 1.0));
           float d = ekHash21(i + vec2(1.0, 1.0));
           return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
         }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float ekMacro = ekNoise(vEkWorldPos.xz * 0.14) * 0.65 + ekNoise(vEkWorldPos.xz * 0.42) * 0.35;
         float ekUp = clamp(vEkWorldNormal.y, 0.0, 1.0);
         float ekNormExposure = smoothstep(0.22, 0.85, ekUp);
         float ekLocalWet = uWetness;
         float ekGridPuddle = ekMacro;
         float ekShelter = 0.0;
         if (uHasWetGrid > 0.5) {
           vec2 ekGridUv = clamp((vEkWorldPos.xz - uWetGridBounds.xy) * uWetGridBounds.zw, 0.0, 1.0);
           vec3 ekGridTex = texture2D(uWetGrid, ekGridUv).rgb;
           ekLocalWet = mix(uWetness * 0.35, ekGridTex.r, 0.85);
           ekGridPuddle = ekMacro * 0.58 + ekGridTex.g * 0.68;
           ekShelter = ekGridTex.b;
         }
         float ekExposure = ekNormExposure * (1.0 - ekShelter * 0.55);
         float ekPuddle = smoothstep(0.50, 0.72, ekGridPuddle) * ekLocalWet * ekExposure;
         float ekDamp = smoothstep(0.24, 0.66, ekGridPuddle) * ekLocalWet * (0.48 * ekNormExposure + 0.14) * (1.0 - ekShelter * 0.45);
         // Darken porous wet stone while keeping sheltered/dry ridges matte
         diffuseColor.rgb *= (1.0 - ekDamp * 0.28 - ekPuddle * 0.24);
         // Mirror-like film inside localized puddles, rough matte stone outside
         roughnessFactor = mix(roughnessFactor, 0.07, ekPuddle * 0.92);
         // Localized puddle sky-sheen reflection (zero extra draw calls!)
         float ekFresnel = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.2);
         diffuseColor.rgb += vec3(0.11, 0.13, 0.17) * ekFresnel * ekPuddle * 0.85;
         // Subtle raindrop ripple glint
         if (ekPuddle > 0.08) {
           vec2 cell = floor(vEkWorldPos.xz * 1.8);
           vec2 fuv = fract(vEkWorldPos.xz * 1.8) - 0.5;
           float phase = fract(uTime * 0.85 + ekHash21(cell) * 10.0);
           float ring = abs(length(fuv) - phase * 0.44);
           float ripple = smoothstep(0.055, 0.0, ring) * (1.0 - phase) * ekPuddle;
           diffuseColor.rgb += vec3(0.07, 0.08, 0.11) * ripple;
         }`
      );
  };
  material.customProgramCacheKey = () => 'ek-dynamic-wetness-v2';
  material.needsUpdate = true;
}

/**
 * Adds a lightweight wrap-diffuse subsurface scattering (SSS) approximation
 * so character faces, ears, and hands catch warm translucent light instead of looking plastic.
 */
export function applySkinSubsurfaceScattering(material: THREE.MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `float ekRim = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 2.6);
       vec3 ekSssTint = vec3(0.48, 0.14, 0.08);
       outgoingLight += ekSssTint * ekRim * 0.24;
       #include <opaque_fragment>`
    );
  };
  material.customProgramCacheKey = () => 'ek-skin-sss-v1';
  material.needsUpdate = true;
}

/**
 * Places a lightweight DDGI-style irradiance bounce probe grid across Hell's Kitchen's
 * main avenue, colonnades, and workshop approach to lift crushed shadows with realistic
 * warm masonry & cool twilight bounce light (zero shadow-map overhead).
 */
export function createProbeBounceGrid(scene: THREE.Scene): THREE.PointLight[] {
  const probes: { pos: [number, number, number]; color: number; intensity: number; dist: number }[] = [
    { pos: [0, 3.8, -6], color: 0xffb36c, intensity: 16, dist: 24 },
    { pos: [0, 4.2, 16], color: 0xd9a074, intensity: 12, dist: 22 },
    { pos: [-11, 3.4, -14], color: 0xffa654, intensity: 22, dist: 24 }, // gunsmith workshop approach bounce
    { pos: [11, 3.6, -12], color: 0xc29268, intensity: 13, dist: 22 },
    { pos: [-10, 4.0, 12], color: 0x8ea6c8, intensity: 11, dist: 24 }, // cool sky bounce in shadowed west lane
    { pos: [10, 4.0, 4], color: 0x8ea6c8, intensity: 10, dist: 22 },
    { pos: [0, 4.5, -34], color: 0xffab5e, intensity: 16, dist: 26 },
  ];
  const lights: THREE.PointLight[] = [];
  for (const p of probes) {
    const l = new THREE.PointLight(p.color, p.intensity, p.dist, 1.4);
    l.position.set(p.pos[0], p.pos[1], p.pos[2]);
    scene.add(l);
    lights.push(l);
  }
  return lights;
}
