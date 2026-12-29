// SoA-Driven InstancedBufferGeometry Prop Batcher
// Pulls per-instance transforms (x, y, z, yaw) & tints directly from contiguous Float32Array slices
// inside a single custom GLSL vertex/fragment draw call registered in shaderRegistry.ts.

import * as THREE from 'three';

export class SoABatchRenderer {
  readonly mesh: THREE.Mesh;
  readonly instanceCount: number;
  private readonly geo: THREE.InstancedBufferGeometry;
  private readonly mat: THREE.ShaderMaterial;

  // Contiguous SoA Float32Array slices fed directly to WebGL InstancedBufferAttribute
  readonly offsetYaw: Float32Array;
  readonly tints: Float32Array;

  constructor(scene: THREE.Scene) {
    // 96 vintage cast-iron sidewalk bollards & curbstone posts across Hell's Kitchen avenues
    const avenues = [-55, 0, 55];
    const itemsPerSide = 16;
    this.instanceCount = avenues.length * 2 * itemsPerSide;
    this.offsetYaw = new Float32Array(this.instanceCount * 4);
    this.tints = new Float32Array(this.instanceCount * 3);

    let idx = 0;
    for (let ai = 0; ai < avenues.length; ai++) {
      const ax = avenues[ai];
      for (const side of [-1, 1]) {
        const x = ax + side * 6.52;
        for (let k = 0; k < itemsPerSide; k++) {
          let z = -66 + k * 8.8;
          // Nudge clear of E-W cross-street roadways (-67.5, -22.5, 22.5, 67.5)
          for (const cz of [-67.5, -22.5, 22.5, 67.5]) {
            const dz = z - cz;
            if (Math.abs(dz) < 7.2) {
              z = cz + (dz >= 0 ? 7.4 : -7.4);
            }
          }
          this.offsetYaw[idx * 4] = x;
          this.offsetYaw[idx * 4 + 1] = 0.44;
          this.offsetYaw[idx * 4 + 2] = z;
          this.offsetYaw[idx * 4 + 3] = (idx * 0.61) % (Math.PI * 2);

          // Subtle patina variation between dark cast iron & weathered bronze caps
          const v = 0.14 + ((idx * 17) % 10) * 0.008;
          this.tints[idx * 3] = v * 1.1;
          this.tints[idx * 3 + 1] = v;
          this.tints[idx * 3 + 2] = v * 0.92;
          idx++;
        }
      }
    }

    const base = new THREE.CylinderGeometry(0.085, 0.115, 0.88, 7);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.attributes.position = base.attributes.position;
    geo.attributes.normal = base.attributes.normal;
    geo.setAttribute('aOffsetYaw', new THREE.InstancedBufferAttribute(this.offsetYaw, 4));
    geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(this.tints, 3));
    geo.instanceCount = this.instanceCount;
    base.dispose();

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uSunDir: { value: new THREE.Vector3(0.68, 0.35, -0.62).normalize() },
        uSunColor: { value: new THREE.Color(0xffcb8c) },
        uAmbientColor: { value: new THREE.Color(0x52463d) },
        uFogColor: { value: new THREE.Color(0x7c5740) },
        uFogDensity: { value: 0.0052 },
      },
      vertexShader: /* glsl */ `
        attribute vec4 aOffsetYaw;
        attribute vec3 aTint;
        varying vec3 vNormal;
        varying vec3 vTint;
        varying float vFogDepth;

        void main() {
          float c = cos(aOffsetYaw.w);
          float s = sin(aOffsetYaw.w);
          vec3 rotated = vec3(
            position.x * c - position.z * s,
            position.y,
            position.x * s + position.z * c
          );
          vec3 worldPos = rotated + aOffsetYaw.xyz;
          vec4 mvPos = modelViewMatrix * vec4(worldPos, 1.0);
          vNormal = normalize(vec3(
            normal.x * c - normal.z * s,
            normal.y,
            normal.x * s + normal.z * c
          ));
          vTint = aTint;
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
        varying vec3 vTint;
        varying float vFogDepth;

        void main() {
          float ndl = max(dot(normalize(vNormal), normalize(uSunDir)), 0.0);
          vec3 col = vTint * (uAmbientColor + uSunColor * ndl * 0.95);
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * vFogDepth * vFogDepth);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.geo = geo;
    this.mat = mat;
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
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
  }
}
