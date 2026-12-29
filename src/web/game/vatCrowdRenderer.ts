// GPU Vertex Animation Texture (VAT) Instanced Crowd Renderer
// Renders hundreds of Tier 1/2 pedestrians in a SINGLE WebGL draw call with
// zero CPU skeletal bone updates. Supports external Blender-baked VAT strips
// (<name>_vat_pos.png + <name>.vat.json) as well as a built-in procedural
// 4-clip VAT DataTexture (idle, walk, panic_run, hands_up) so it works offline out of the box.

import * as THREE from 'three';

export interface VatClipMeta {
  name: 'idle' | 'walk' | 'panic_run' | 'hands_up' | string;
  rowStart: number;
  frameCount: number;
}

export interface VatMetadata {
  format: 'ek-vat-v1';
  vertexCount: number;
  totalFrames: number;
  boundsMin: [number, number, number];
  boundsMax: [number, number, number];
  clips: VatClipMeta[];
}

export const VAT_CLIP_INDEX = {
  idle: 0,
  walk: 1,
  panic_run: 2,
  hands_up: 3,
} as const;

export interface VatAgentInput {
  x: number;
  y: number;
  z: number;
  yaw: number;
  clipIndex: number;
  phase: number; // 0..1 loop phase
  scale: number;
  coatColor: THREE.Color;
  skinColor?: THREE.Color;
}

const DEFAULT_SKIN_TONES = [0xd8b092, 0xc49572, 0xa87654, 0x86593d, 0xe5c4a8];

/**
 * Generates a compact low-poly humanoid proxy mesh with per-vertex `aVatIndex`
 * and `aPartMask` (0 = trousers/shoes, 1 = coat/torso, 2 = head/skin) plus a
 * baked 4-clip RGBA Uint8 DataTexture (16 frames per clip = 64 rows).
 */
function buildProceduralHumanoidVat(): {
  geometry: THREE.InstancedBufferGeometry;
  texture: THREE.DataTexture;
  meta: VatMetadata;
} {
  // Simple merged box-based humanoid silhouette (legs, torso/coat, arms, head)
  const parts: {
    geo: THREE.BoxGeometry;
    offset: [number, number, number];
    partId: number;
    limbRole: 'none' | 'leg_l' | 'leg_r' | 'arm_l' | 'arm_r' | 'head' | 'torso';
  }[] = [
    { geo: new THREE.BoxGeometry(0.18, 0.78, 0.2), offset: [-0.12, 0.39, 0], partId: 0, limbRole: 'leg_l' },
    { geo: new THREE.BoxGeometry(0.18, 0.78, 0.2), offset: [0.12, 0.39, 0], partId: 0, limbRole: 'leg_r' },
    { geo: new THREE.BoxGeometry(0.46, 0.64, 0.28), offset: [0, 1.09, 0], partId: 1, limbRole: 'torso' },
    { geo: new THREE.BoxGeometry(0.14, 0.56, 0.16), offset: [-0.31, 1.08, 0], partId: 1, limbRole: 'arm_l' },
    { geo: new THREE.BoxGeometry(0.14, 0.56, 0.16), offset: [0.31, 1.08, 0], partId: 1, limbRole: 'arm_r' },
    { geo: new THREE.BoxGeometry(0.24, 0.26, 0.24), offset: [0, 1.56, 0], partId: 2, limbRole: 'head' },
  ];

  const posArr: number[] = [];
  const normArr: number[] = [];
  const vatIdxArr: number[] = [];
  const partMaskArr: number[] = [];
  const limbRoles: string[] = [];
  const indexArr: number[] = [];
  let vertCursor = 0;

  for (const p of parts) {
    const pos = p.geo.attributes.position;
    const norm = p.geo.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      posArr.push(
        pos.getX(i) + p.offset[0],
        pos.getY(i) + p.offset[1],
        pos.getZ(i) + p.offset[2]
      );
      normArr.push(norm.getX(i), norm.getY(i), norm.getZ(i));
      vatIdxArr.push(vertCursor + i);
      partMaskArr.push(p.partId);
      limbRoles.push(p.limbRole);
    }
    const idx = p.geo.index;
    if (idx) {
      for (let i = 0; i < idx.count; i++) {
        indexArr.push(vertCursor + idx.getX(i));
      }
    }
    vertCursor += pos.count;
    p.geo.dispose();
  }

  const vertexCount = vertCursor;
  const framesPerClip = 16;
  const clipNames: VatClipMeta['name'][] = ['idle', 'walk', 'panic_run', 'hands_up'];
  const totalFrames = clipNames.length * framesPerClip;

  // Bake rest + animated vertex offsets across all 4 clips
  const bMin: [number, number, number] = [-0.6, -0.05, -0.65];
  const bMax: [number, number, number] = [0.6, 2.05, 0.65];
  const span: [number, number, number] = [
    bMax[0] - bMin[0],
    bMax[1] - bMin[1],
    bMax[2] - bMin[2],
  ];

  const pixels = new Uint8Array(vertexCount * totalFrames * 4);
  const rotPivot = (x: number, y: number, z: number, py: number, angleX: number): [number, number, number] => {
    const dy = y - py;
    const c = Math.cos(angleX);
    const s = Math.sin(angleX);
    return [x, py + dy * c - z * s, dy * s + z * c];
  };

  for (let ci = 0; ci < clipNames.length; ci++) {
    const clip = clipNames[ci];
    for (let fi = 0; fi < framesPerClip; fi++) {
      const t = (fi / framesPerClip) * Math.PI * 2;
      const row = ci * framesPerClip + fi;
      const stride = Math.sin(t);
      const bob = Math.abs(Math.sin(t)) * (clip === 'panic_run' ? 0.08 : clip === 'walk' ? 0.04 : 0.01);

      for (let vi = 0; vi < vertexCount; vi++) {
        let vx = posArr[vi * 3];
        let vy = posArr[vi * 3 + 1];
        let vz = posArr[vi * 3 + 2];
        const role = limbRoles[vi];

        if (clip === 'walk') {
          if (role === 'leg_l') [vx, vy, vz] = rotPivot(vx, vy, vz, 0.78, stride * 0.5);
          else if (role === 'leg_r') [vx, vy, vz] = rotPivot(vx, vy, vz, 0.78, -stride * 0.5);
          else if (role === 'arm_l') [vx, vy, vz] = rotPivot(vx, vy, vz, 1.32, -stride * 0.42);
          else if (role === 'arm_r') [vx, vy, vz] = rotPivot(vx, vy, vz, 1.32, stride * 0.42);
        } else if (clip === 'panic_run') {
          if (role === 'leg_l') [vx, vy, vz] = rotPivot(vx, vy, vz, 0.78, stride * 0.85);
          else if (role === 'leg_r') [vx, vy, vz] = rotPivot(vx, vy, vz, 0.78, -stride * 0.85);
          else if (role === 'arm_l') [vx, vy, vz] = rotPivot(vx, vy, vz, 1.32, -stride * 0.95);
          else if (role === 'arm_r') [vx, vy, vz] = rotPivot(vx, vy, vz, 1.32, stride * 0.95);
          else if (role === 'torso' || role === 'head') vz -= 0.06;
        } else if (clip === 'hands_up') {
          if (role === 'arm_l' || role === 'arm_r') {
            [vx, vy, vz] = rotPivot(vx, vy, vz, 1.32, 2.75 + Math.sin(t) * 0.08);
          }
        } else {
          // subtle idle breathing sway
          if (role === 'torso' || role === 'head') vy += Math.sin(t) * 0.015;
          if (role === 'arm_l') [vx, vy, vz] = rotPivot(vx, vy, vz, 1.32, Math.sin(t) * 0.05);
          if (role === 'arm_r') [vx, vy, vz] = rotPivot(vx, vy, vz, 1.32, -Math.sin(t) * 0.05);
        }
        vy += bob;

        const p = (row * vertexCount + vi) * 4;
        pixels[p] = Math.max(0, Math.min(255, Math.round(((vx - bMin[0]) / span[0]) * 255)));
        pixels[p + 1] = Math.max(0, Math.min(255, Math.round(((vy - bMin[1]) / span[1]) * 255)));
        pixels[p + 2] = Math.max(0, Math.min(255, Math.round(((vz - bMin[2]) / span[2]) * 255)));
        pixels[p + 3] = 255;
      }
    }
  }

  const texture = new THREE.DataTexture(pixels, vertexCount, totalFrames, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const geo = new THREE.InstancedBufferGeometry();
  geo.setIndex(indexArr);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
  geo.setAttribute('aVatIndex', new THREE.Float32BufferAttribute(vatIdxArr, 1));
  geo.setAttribute('aPartMask', new THREE.Float32BufferAttribute(partMaskArr, 1));

  const meta: VatMetadata = {
    format: 'ek-vat-v1',
    vertexCount,
    totalFrames,
    boundsMin: bMin,
    boundsMax: bMax,
    clips: clipNames.map((name, i) => ({ name, rowStart: i * framesPerClip, frameCount: framesPerClip })),
  };

  return { geometry: geo, texture, meta };
}

/**
 * Single draw-call GPU VAT InstancedMesh renderer for Tier 1/2 pedestrian crowds.
 */
export class VatCrowdRenderer {
  readonly mesh: THREE.Mesh;
  readonly maxInstances: number;
  readonly geo: THREE.InstancedBufferGeometry;
  readonly mat: THREE.ShaderMaterial;
  private vatTexture: THREE.Texture;
  private meta: VatMetadata;

  private readonly offsetYaw: Float32Array;
  private readonly animState: Float32Array;
  private readonly coatTint: Float32Array;
  private readonly skinTint: Float32Array;

  constructor(scene: THREE.Scene, maxInstances = 512) {
    this.maxInstances = maxInstances;
    const built = buildProceduralHumanoidVat();
    this.geo = built.geometry;
    this.vatTexture = built.texture;
    this.meta = built.meta;

    this.offsetYaw = new Float32Array(maxInstances * 4);
    this.animState = new Float32Array(maxInstances * 4); // x=clipIdx, y=phase(0..1), z=scale, w=unused
    this.coatTint = new Float32Array(maxInstances * 3);
    this.skinTint = new Float32Array(maxInstances * 3);

    const tmpCol = new THREE.Color();
    for (let i = 0; i < maxInstances; i++) {
      tmpCol.setHex(DEFAULT_SKIN_TONES[i % DEFAULT_SKIN_TONES.length]);
      this.skinTint[i * 3] = tmpCol.r;
      this.skinTint[i * 3 + 1] = tmpCol.g;
      this.skinTint[i * 3 + 2] = tmpCol.b;
    }

    this.geo.setAttribute('aOffsetYaw', new THREE.InstancedBufferAttribute(this.offsetYaw, 4));
    this.geo.setAttribute('aAnimState', new THREE.InstancedBufferAttribute(this.animState, 4));
    this.geo.setAttribute('aCoatTint', new THREE.InstancedBufferAttribute(this.coatTint, 3));
    this.geo.setAttribute('aSkinTint', new THREE.InstancedBufferAttribute(this.skinTint, 3));
    this.geo.instanceCount = 0;

    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        uVatTex: { value: this.vatTexture },
        uVatSize: { value: new THREE.Vector2(this.meta.vertexCount, this.meta.totalFrames) },
        uBoundsMin: { value: new THREE.Vector3(...this.meta.boundsMin) },
        uBoundsSpan: {
          value: new THREE.Vector3(
            this.meta.boundsMax[0] - this.meta.boundsMin[0],
            this.meta.boundsMax[1] - this.meta.boundsMin[1],
            this.meta.boundsMax[2] - this.meta.boundsMin[2]
          ),
        },
        uFramesPerClip: { value: 16.0 },
        uSunDir: { value: new THREE.Vector3(0.68, 0.42, -0.58).normalize() },
        uSunColor: { value: new THREE.Color(0xffcb8c) },
        uAmbientColor: { value: new THREE.Color(0x52463d) },
        uFogColor: { value: new THREE.Color(0x7c5740) },
        uFogDensity: { value: 0.0052 },
      },
      vertexShader: /* glsl */ `
        uniform sampler2D uVatTex;
        uniform vec2 uVatSize;
        uniform vec3 uBoundsMin;
        uniform vec3 uBoundsSpan;
        uniform float uFramesPerClip;

        attribute float aVatIndex;
        attribute float aPartMask;
        attribute vec4 aOffsetYaw;
        attribute vec4 aAnimState;
        attribute vec3 aCoatTint;
        attribute vec3 aSkinTint;

        varying vec3 vNormal;
        varying vec3 vColor;
        varying float vFogDepth;

        vec3 sampleVatPos(float u, float row) {
          float v = (row + 0.5) / uVatSize.y;
          vec3 enc = texture2D(uVatTex, vec2(u, v)).rgb;
          return uBoundsMin + enc * uBoundsSpan;
        }

        void main() {
          float u = (aVatIndex + 0.5) / uVatSize.x;
          float clipRowStart = aAnimState.x * uFramesPerClip;
          float fPos = fract(aAnimState.y) * uFramesPerClip;
          float f0 = floor(fPos);
          float f1 = mod(f0 + 1.0, uFramesPerClip);
          float blend = fract(fPos);

          vec3 p0 = sampleVatPos(u, clipRowStart + f0);
          vec3 p1 = sampleVatPos(u, clipRowStart + f1);
          vec3 localPos = mix(p0, p1, blend) * aAnimState.z;

          float c = cos(aOffsetYaw.w);
          float s = sin(aOffsetYaw.w);
          vec3 rotPos = vec3(
            localPos.x * c - localPos.z * s,
            localPos.y,
            localPos.x * s + localPos.z * c
          );
          vec3 worldPos = rotPos + aOffsetYaw.xyz;
          vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);

          vNormal = normalize(vec3(
            normal.x * c - normal.z * s,
            normal.y,
            normal.x * s + normal.z * c
          ));
          // 0 = dark trousers, 1 = per-instance coat tint, 2 = per-instance skin tone
          if (aPartMask < 0.5) {
            vColor = aCoatTint * 0.42;
          } else if (aPartMask < 1.5) {
            vColor = aCoatTint;
          } else {
            vColor = aSkinTint;
          }
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uAmbientColor;
        uniform vec3 uFogColor;
        uniform float uFogDensity;

        varying vec3 vNormal;
        varying vec3 vColor;
        varying float vFogDepth;

        void main() {
          vec3 n = normalize(vNormal);
          float ndl = max(dot(n, normalize(uSunDir)), 0.0);
          // Warm wrap-diffuse rim echoing our Tier 0 skin SSS shader
          float rim = pow(1.0 - max(n.y, 0.0), 2.5) * 0.14;
          vec3 col = vColor * (uAmbientColor + uSunColor * ndl * 0.92) + vec3(0.28, 0.14, 0.08) * rim;
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /** Swap in an external Blender-baked VAT strip + JSON sidecar produced by build_character_vat_pipeline.py. */
  setVatAtlas(texture: THREE.Texture, meta: VatMetadata): void {
    this.vatTexture.dispose();
    this.vatTexture = texture;
    this.meta = meta;
    this.mat.uniforms.uVatTex.value = texture;
    this.mat.uniforms.uVatSize.value.set(meta.vertexCount, meta.totalFrames);
    this.mat.uniforms.uBoundsMin.value.set(...meta.boundsMin);
    this.mat.uniforms.uBoundsSpan.value.set(
      meta.boundsMax[0] - meta.boundsMin[0],
      meta.boundsMax[1] - meta.boundsMin[1],
      meta.boundsMax[2] - meta.boundsMin[2]
    );
    const fpc = meta.clips[0]?.frameCount ?? 16;
    this.mat.uniforms.uFramesPerClip.value = fpc;
  }

  /** Writes contiguous SoA instance buffers in zero allocations and commits one draw call. */
  updateInstances(agents: VatAgentInput[]): void {
    const count = Math.min(this.maxInstances, agents.length);
    for (let i = 0; i < count; i++) {
      const a = agents[i];
      const o4 = i * 4;
      const o3 = i * 3;
      this.offsetYaw[o4] = a.x;
      this.offsetYaw[o4 + 1] = a.y;
      this.offsetYaw[o4 + 2] = a.z;
      this.offsetYaw[o4 + 3] = a.yaw;

      this.animState[o4] = a.clipIndex;
      this.animState[o4 + 1] = a.phase;
      this.animState[o4 + 2] = a.scale;
      this.animState[o4 + 3] = 0;

      this.coatTint[o3] = a.coatColor.r;
      this.coatTint[o3 + 1] = a.coatColor.g;
      this.coatTint[o3 + 2] = a.coatColor.b;

      if (a.skinColor) {
        this.skinTint[o3] = a.skinColor.r;
        this.skinTint[o3 + 1] = a.skinColor.g;
        this.skinTint[o3 + 2] = a.skinColor.b;
      }
    }
    this.geo.instanceCount = count;
    this.mesh.visible = count > 0;
    if (count > 0) {
      (this.geo.attributes.aOffsetYaw as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.geo.attributes.aAnimState as THREE.InstancedBufferAttribute).needsUpdate = true;
      (this.geo.attributes.aCoatTint as THREE.InstancedBufferAttribute).needsUpdate = true;
      if (agents[0]?.skinColor) {
        (this.geo.attributes.aSkinTint as THREE.InstancedBufferAttribute).needsUpdate = true;
      }
    }
  }

  syncLighting(sunPos: THREE.Vector3, sunColor: THREE.Color, fogColor: THREE.Color, fogDensity: number): void {
    this.mat.uniforms.uSunDir.value.copy(sunPos).normalize();
    this.mat.uniforms.uSunColor.value.copy(sunColor);
    this.mat.uniforms.uFogColor.value.copy(fogColor);
    this.mat.uniforms.uFogDensity.value = fogDensity;
  }

  dispose(): void {
    this.mesh.parent?.remove(this.mesh);
    this.geo.dispose();
    this.mat.dispose();
    this.vatTexture.dispose();
  }
}
