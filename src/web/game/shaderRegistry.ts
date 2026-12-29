// Shader Program Registry & Pre-Warm Telemetry
// Browser WebGL2 equivalent of a compiled shader binary cache: tracks our custom GLSL
// programs alongside external Python/Blender asset pipelines (mpfb2Script.ts, worldExportScript.ts).

import * as THREE from 'three';

export interface ShaderProgramRecord {
  id: string;
  stage: 'sky' | 'material' | 'postfx';
  language: 'GLSL';
  cacheKey: string;
  notes: string;
}

export const SHADER_REGISTRY: ShaderProgramRecord[] = [
  {
    id: 'volumetric_clouds_sky',
    stage: 'sky',
    language: 'GLSL',
    cacheKey: 'ek-volumetric-sky-v2',
    notes: 'Ray-marched 3D FBM cumulus clouds, Mie/Rayleigh scatter, storm lightning',
  },
  {
    id: 'dynamic_wetness_pbr',
    stage: 'material',
    language: 'GLSL',
    cacheKey: 'ek-dynamic-wetness-v2',
    notes: 'onBeforeCompile world-space puddles, damp stone darkening & rain ripples',
  },
  {
    id: 'vehicle_clearcoat_dent',
    stage: 'material',
    language: 'GLSL',
    cacheKey: 'ek-vehicle-clearcoat-dent-v1',
    notes: 'Instanced clearcoat paint tint, flake sparkle, vertex dent offset & wetnessGrid rain streaks',
  },
  {
    id: 'skin_sss_pbr',
    stage: 'material',
    language: 'GLSL',
    cacheKey: 'ek-skin-sss-v1',
    notes: 'onBeforeCompile warm wrap-diffuse subsurface scattering for character skin',
  },
  {
    id: 'cinema_agx_cas',
    stage: 'postfx',
    language: 'GLSL',
    cacheKey: 'ek-cinema-grade-v2',
    notes: 'AgX-style toe/shoulder polish, CAS micro-sharpen, split-tone, vignette, grain',
  },
  {
    id: 'instanced_soa_props',
    stage: 'material',
    language: 'GLSL',
    cacheKey: 'ek-instanced-soa-v1',
    notes: 'InstancedBufferGeometry pulling contiguous SoA Float32Array slices in 1 draw call',
  },
  {
    id: 'vat_instanced_crowd',
    stage: 'material',
    language: 'GLSL',
    cacheKey: 'ek-vat-crowd-v1',
    notes: 'Vertex Animation Texture (VAT) GPU-skinned instanced Tier 1/2 pedestrian crowd renderer',
  },
];

export class ShaderProgramCache {
  compiledMs = 0;
  prewarmed = false;

  prewarm(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, isSoftwareGl: boolean): void {
    if (this.prewarmed || isSoftwareGl) return;
    const t0 = performance.now();
    try {
      renderer.compile(scene, camera);
      this.prewarmed = true;
    } catch {
      // Safe guard for edge WebGL drivers
    }
    this.compiledMs = Math.round((performance.now() - t0) * 10) / 10;
  }

  count(): number {
    return SHADER_REGISTRY.length;
  }
}
