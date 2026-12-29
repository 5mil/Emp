// AgX Cinema-Camera Color Grading, CAS-Style Micro-Sharpen, Warm/Cool Split-Tone,
// Soft Vignette & Subtle Analog Film Grain ShaderPass.
// GPU-gated in EffectComposer so software WebGL renders cleanly without stalling.

import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

export const CinemaGradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: [1280, 720] },
    uTime: { value: 0 },
    uSharpness: { value: 0.28 },
    uVignette: { value: 0.38 },
    uGrain: { value: 0.022 },
    uWarmth: { value: 1.0 },
    uContrast: { value: 1.08 },
    uSaturation: { value: 1.06 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uSharpness;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uWarmth;
    uniform float uContrast;
    uniform float uSaturation;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;

      // Lightweight AMD CAS-inspired contrast-adaptive sharpening (restores crisp masonry & hair)
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
      vec3 minC = min(col, min(min(n, s), min(e, w)));
      vec3 maxC = max(col, max(max(n, s), max(e, w)));
      vec3 lap = (n + s + e + w) * 0.25;
      float edgeMask = 1.0 - clamp(length(maxC - minC) * 1.4, 0.0, 0.85);
      col = max(vec3(0.0), col + (col - lap) * uSharpness * edgeMask);

      // Subtle AgX-style toe & shoulder polish around mid-grey pivot
      col = (col - 0.5) * uContrast + 0.5;

      // Warm amber highlights & cool slate-indigo shadows (prestige crime-drama split-tone)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.93, 0.96, 1.07);
      vec3 highlightTint = vec3(1.08, 0.99, 0.87);
      vec3 tone = mix(shadowTint, highlightTint, smoothstep(0.18, 0.78, luma));
      col *= mix(vec3(1.0), tone, clamp(uWarmth * 0.62, 0.0, 1.0));

      // Gentle saturation polish
      float luma2 = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma2), col, uSaturation);

      // Soft radial optical vignette framing center action
      vec2 center = vUv - 0.5;
      float dist = length(center * vec2(1.08, 0.96));
      float vig = 1.0 - smoothstep(0.38, 0.9, dist) * uVignette;
      col *= vig;

      // Fine subtle 35mm analog grain
      float g = (hash(vUv * 800.0 + fract(uTime * 13.37)) - 0.5) * uGrain;
      col += g * (1.0 - luma * 0.5);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), tex.a);
    }
  `,
};

export function createCinemaGradePass(width = 1280, height = 720): ShaderPass {
  const pass = new ShaderPass(CinemaGradeShader);
  pass.uniforms.uResolution.value = [width, height];
  return pass;
}
