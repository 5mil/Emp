// Ray-Marched Volumetric Clouds & Atmospheric Scattering Sky Dome (GLSL)
// Renders animated 3D-noise cumulus clouds with Henyey-Greenstein forward scattering,
// warm sunset horizon glow, crisp sun disc, and twilight Zenith gradient in WebGL.

import * as THREE from 'three';

export interface VolumetricSkyHandle {
  mesh: THREE.Mesh;
  uniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uCloudCoverage: { value: number };
    uNightFactor: { value: number };
    uStormFactor: { value: number };
    uLightning: { value: number };
    uCloudSteps: { value: number };
    uWetness: { value: number };
  };
  dispose: () => void;
}

export function createVolumetricCloudSky(): VolumetricSkyHandle {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.68, 0.28, -0.68).normalize() },
    uCloudCoverage: { value: 0.46 },
    uNightFactor: { value: 0.0 },
    uStormFactor: { value: 0.12 },
    uLightning: { value: 0.0 },
    uCloudSteps: { value: 6.0 },
    uWetness: { value: 0.62 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uCloudCoverage;
      uniform float uNightFactor;
      uniform float uStormFactor;
      uniform float uLightning;
      uniform float uCloudSteps;
      uniform float uWetness;
      varying vec3 vWorldDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      float fbm(vec3 p) {
        float v = 0.0;
        float a = 0.5;
        vec3 shift = vec3(100.0);
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.03 + shift;
          a *= 0.5;
        }
        return v;
      }

      float cloudDensity(vec3 p) {
        vec3 wind = vec3(uTime * 0.028, 0.0, uTime * 0.012);
        float n = fbm(p * 0.95 + wind);
        float detail = noise(p * 3.1 + wind * 1.8) * 0.16;
        return smoothstep(1.0 - uCloudCoverage - 0.18, 1.0 - uCloudCoverage + 0.24, n + detail);
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        vec3 sunDir = normalize(uSunDir);

        // Rayleigh + Mie sunset sky gradient
        float up = clamp(dir.y, 0.0, 1.0);
        vec3 duskZenith = vec3(0.11, 0.16, 0.29);
        vec3 duskHorizon = vec3(0.76, 0.42, 0.22);
        vec3 nightZenith = vec3(0.04, 0.06, 0.12);
        vec3 nightHorizon = vec3(0.12, 0.13, 0.21);

        vec3 zenith = mix(duskZenith, nightZenith, uNightFactor);
        vec3 horizon = mix(duskHorizon, nightHorizon, uNightFactor);
        // Storm clouds mute sunset warmth toward slate-indigo; wet ground adds cool mist sheen
        zenith = mix(zenith, vec3(0.08, 0.10, 0.15), uStormFactor * 0.65);
        horizon = mix(horizon, vec3(0.24, 0.26, 0.32), uStormFactor * 0.68);
        horizon = mix(horizon, horizon * vec3(0.86, 0.92, 1.04), uWetness * 0.28);
        vec3 sky = mix(horizon, zenith, pow(up, 0.48));

        // Mie sun glow + solar disc (attenuated by heavy storm clouds)
        float mu = max(dot(dir, sunDir), 0.0);
        vec3 sunTint = mix(vec3(1.0, 0.72, 0.42), vec3(0.45, 0.55, 0.78), uNightFactor);
        float sunVis = (1.0 - uStormFactor * 0.78);
        sky += sunTint * pow(mu, 8.0) * (0.48 - uNightFactor * 0.3) * sunVis;
        sky += sunTint * pow(mu, 96.0) * (1.25 - uNightFactor * 0.95) * sunVis;

        // Lightweight ray-marched volumetric cloud slab (above horizon)
        if (dir.y > 0.025) {
          float tBase = 1.6 / max(dir.y, 0.08);
          float trans = 1.0;
          vec3 cloudCol = vec3(0.0);
          float g = 0.55;
          float phase = (1.0 - g * g) / pow(max(0.2, 1.0 + g * g - 2.0 * g * mu), 1.5) * 0.25;

          vec3 baseLight = mix(vec3(0.24, 0.26, 0.36), vec3(0.08, 0.1, 0.16), uNightFactor);
          vec3 litColor = mix(vec3(1.18, 0.78, 0.48), vec3(0.28, 0.34, 0.48), uNightFactor);
          baseLight = mix(baseLight, vec3(0.07, 0.09, 0.13), uStormFactor * 0.65);
          litColor = mix(litColor, vec3(0.36, 0.40, 0.48), uStormFactor * 0.75);
          // Internal cloud sheet-lightning pulse
          vec3 flashGlow = vec3(0.75, 0.85, 1.1) * uLightning * 1.35;

          for (int i = 0; i < 6; i++) {
            if (float(i) >= uCloudSteps) break;
            float fi = float(i);
            vec3 sampleP = dir * (tBase + fi * 0.52);
            sampleP.y *= 1.9;
            float dens = cloudDensity(sampleP);
            if (dens > 0.01) {
              // Single-step light march toward sun for silver-lining & self-shadowing
              float sunShadow = cloudDensity(sampleP + sunDir * 0.55);
              float lightEnergy = exp(-sunShadow * (2.1 + uStormFactor * 0.9));
              vec3 c = mix(baseLight, litColor * (0.75 + phase), lightEnergy) + flashGlow * (1.0 - lightEnergy * 0.5);
              float alpha = dens * (0.34 + uStormFactor * 0.14) * smoothstep(0.025, 0.2, dir.y);
              cloudCol += trans * c * alpha;
              trans *= (1.0 - alpha);
              if (trans < 0.05) break;
            }
          }
          sky = sky * trans + cloudCol;
        }
        sky += vec3(0.22, 0.27, 0.38) * uLightning * 0.35;

        // Below horizon warm city haze bounce
        if (dir.y < 0.0) {
          sky = mix(horizon * 0.55, vec3(0.14, 0.1, 0.08), clamp(-dir.y * 4.0, 0.0, 1.0));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(235, 32, 20);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  return {
    mesh,
    uniforms,
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}
