// Pooled VFX Manager: wet-road rain streaks, tire skidmarks, drift smoke,
// bullet tracers, brass shell casings, impact sparks, manhole steam vents.

import * as THREE from 'three';

interface Particle {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  grow: number;
  spin: number;
}

interface Tracer {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

export class VfxSystem {
  private readonly scene: THREE.Scene;

  // Skidmark ring buffer
  private skids: THREE.Mesh[] = [];
  private skidIdx = 0;
  private skidGeo: THREE.PlaneGeometry;
  private skidMat: THREE.MeshBasicMaterial;

  // Pooled particles
  private smokePool: Particle[] = [];
  private sparkPool: Particle[] = [];
  private casingPool: Particle[] = [];
  private steamPool: Particle[] = [];
  private tracers: Tracer[] = [];

  // Camera-local rain streaks
  private rainLines: THREE.LineSegments;
  private rainPos: Float32Array;
  private readonly rainCount = 460;
  private rainIntensity = 0.4;
  private windStrength = 0.3;

  // Muzzle flash light
  private muzzleLight: THREE.PointLight;
  private muzzleLife = 0;

  // Manhole steam vent locations
  private vents: [number, number][] = [
    [-6, 12],
    [12, -16],
    [0, -22.5],
    [-22, 22.5],
    [24, 22.5],
    [0, 22.5],
  ];
  private steamTimer = 0;

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    this.scene = scene;

    // Skidmark pool (180 marks on wet asphalt)
    this.skidGeo = new THREE.PlaneGeometry(0.32, 0.72);
    this.skidGeo.rotateX(-Math.PI * 0.5);
    this.skidMat = new THREE.MeshBasicMaterial({
      color: 0x0b0b0c,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (let i = 0; i < 180; i++) {
      const m = new THREE.Mesh(this.skidGeo, this.skidMat);
      m.visible = false;
      this.scene.add(m);
      this.skids.push(m);
    }

    // Smoke pool
    const smokeGeo = new THREE.SphereGeometry(0.28, 6, 5);
    const smokeMat = new THREE.MeshBasicMaterial({ color: 0xaab0b8, transparent: true, opacity: 0.34, depthWrite: false });
    for (let i = 0; i < 42; i++) {
      const mesh = new THREE.Mesh(smokeGeo, smokeMat.clone());
      mesh.visible = false;
      this.scene.add(mesh);
      this.smokePool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, gravity: -0.6, grow: 2.2, spin: 0 });
    }

    // Spark pool
    const sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.22);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
    for (let i = 0; i < 36; i++) {
      const mesh = new THREE.Mesh(sparkGeo, sparkMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.sparkPool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.35, gravity: 15, grow: 0, spin: 8 });
    }

    // Brass shell casings
    const casingGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.09, 6);
    const casingMat = new THREE.MeshStandardMaterial({ color: 0xdba844, roughness: 0.25, metalness: 0.9 });
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(casingGeo, casingMat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.casingPool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.9, gravity: 14, grow: 0, spin: 18 });
    }

    // Manhole steam pool
    const steamGeo = new THREE.SphereGeometry(0.55, 6, 5);
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xd4dbe3, transparent: true, opacity: 0.16, depthWrite: false });
    for (let i = 0; i < 24; i++) {
      const mesh = new THREE.Mesh(steamGeo, steamMat.clone());
      mesh.visible = false;
      this.scene.add(mesh);
      this.steamPool.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 2.2, gravity: -0.9, grow: 1.5, spin: 0 });
    }

    // Tracer lines
    for (let i = 0; i < 16; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
      const mat = new THREE.LineBasicMaterial({ color: 0xffe49e, transparent: true, opacity: 0.9 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      this.scene.add(line);
      this.tracers.push({ line, life: 0, maxLife: 0.08 });
    }

    // Rain streaks around camera
    const actualRain = isSoftwareGl ? 220 : this.rainCount;
    this.rainPos = new Float32Array(actualRain * 2 * 3);
    for (let i = 0; i < actualRain; i++) {
      const x = (Math.random() - 0.5) * 60;
      const y = Math.random() * 26;
      const z = (Math.random() - 0.5) * 60;
      const idx = i * 6;
      this.rainPos[idx] = x;
      this.rainPos[idx + 1] = y;
      this.rainPos[idx + 2] = z;
      this.rainPos[idx + 3] = x + 0.16;
      this.rainPos[idx + 4] = y - 1.35;
      this.rainPos[idx + 5] = z + 0.08;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({ color: 0xb9d2ec, transparent: true, opacity: 0.34, depthWrite: false });
    this.rainLines = new THREE.LineSegments(rainGeo, rainMat);
    this.rainLines.frustumCulled = false;
    this.scene.add(this.rainLines);

    // Muzzle flash transient light
    this.muzzleLight = new THREE.PointLight(0xffb84d, 0, 14, 1.8);
    this.scene.add(this.muzzleLight);
  }

  addSkidmark(x: number, z: number, yaw: number): void {
    const m = this.skids[this.skidIdx];
    this.skidIdx = (this.skidIdx + 1) % this.skids.length;
    m.position.set(x, 0.082, z);
    m.rotation.set(0, yaw, 0);
    m.visible = true;
  }

  spawnSmoke(x: number, y: number, z: number, count = 1, tint?: number): void {
    let spawned = 0;
    for (const p of this.smokePool) {
      if (p.life > 0) continue;
      p.life = p.maxLife = 0.75 + Math.random() * 0.4;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.4, y, z + (Math.random() - 0.5) * 0.4);
      p.mesh.scale.setScalar(0.55);
      p.vx = (Math.random() - 0.5) * 0.8;
      p.vy = 0.9 + Math.random() * 0.8;
      p.vz = (Math.random() - 0.5) * 0.8;
      if (tint !== undefined) (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(tint);
      else (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(0xb4bcc4);
      p.mesh.visible = true;
      if (++spawned >= count) break;
    }
  }

  spawnSparks(x: number, y: number, z: number, count = 8, color = 0xffca57): void {
    let spawned = 0;
    for (const p of this.sparkPool) {
      if (p.life > 0) continue;
      p.life = p.maxLife = 0.2 + Math.random() * 0.2;
      p.mesh.position.set(x, y, z);
      p.vx = (Math.random() - 0.5) * 10;
      p.vy = 2.5 + Math.random() * 5.5;
      p.vz = (Math.random() - 0.5) * 10;
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
      p.mesh.visible = true;
      if (++spawned >= count) break;
    }
  }

  spawnCasing(x: number, y: number, z: number, rightX: number, rightZ: number): void {
    for (const p of this.casingPool) {
      if (p.life > 0) continue;
      p.life = p.maxLife = 0.85;
      p.mesh.position.set(x, y, z);
      p.vx = rightX * (2.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.6;
      p.vy = 2.4 + Math.random() * 1.1;
      p.vz = rightZ * (2.2 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.6;
      p.mesh.visible = true;
      break;
    }
  }

  spawnTracer(from: THREE.Vector3, to: THREE.Vector3): void {
    for (const t of this.tracers) {
      if (t.life > 0) continue;
      t.life = t.maxLife = 0.075;
      const pos = t.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      pos.setXYZ(0, from.x, from.y, from.z);
      pos.setXYZ(1, to.x, to.y, to.z);
      pos.needsUpdate = true;
      t.line.visible = true;
      break;
    }
    this.muzzleLight.position.copy(from);
    this.muzzleLight.intensity = 18;
    this.muzzleLife = 0.065;
  }

  setWeather(rainIntensity: number, windStrength: number): void {
    this.rainIntensity = Math.max(0, Math.min(1, rainIntensity));
    this.windStrength = Math.max(0, Math.min(1, windStrength));
    const mat = this.rainLines.material as THREE.LineBasicMaterial;
    mat.opacity = this.rainIntensity * 0.48;
    this.rainLines.visible = this.rainIntensity > 0.03;
  }

  update(dt: number, focusX: number, focusZ: number): void {
    // Update rain field around player camera modulated by weather intensity & wind slant
    if (this.rainLines.visible) {
      const arr = this.rainPos;
      const fall = (22 + this.rainIntensity * 14) * dt;
      const windX = 0.14 + this.windStrength * 0.65;
      const streakY = 1.0 + this.rainIntensity * 0.85;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i] += windX * fall * 0.35;
        arr[i + 3] += windX * fall * 0.35;
        arr[i + 1] -= fall;
        arr[i + 4] -= fall;
        if (arr[i + 1] < 0) {
          const x = focusX + (Math.random() - 0.5) * 58;
          const y = 20 + Math.random() * 10;
          const z = focusZ + (Math.random() - 0.5) * 58;
          arr[i] = x;
          arr[i + 1] = y;
          arr[i + 2] = z;
          arr[i + 3] = x + windX * 0.55;
          arr[i + 4] = y - streakY;
          arr[i + 5] = z + 0.12;
        }
      }
      (this.rainLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    // Periodic manhole steam
    this.steamTimer += dt;
    if (this.steamTimer > 0.24) {
      this.steamTimer = 0;
      const v = this.vents[Math.floor(Math.random() * this.vents.length)];
      for (const p of this.steamPool) {
        if (p.life > 0) continue;
        p.life = p.maxLife = 2.0 + Math.random() * 0.8;
        p.mesh.position.set(v[0] + (Math.random() - 0.5) * 0.4, 0.25, v[1] + (Math.random() - 0.5) * 0.4);
        p.mesh.scale.setScalar(0.45);
        p.vx = 0.35 + (Math.random() - 0.5) * 0.3;
        p.vy = 1.4 + Math.random() * 0.6;
        p.vz = (Math.random() - 0.5) * 0.3;
        p.mesh.visible = true;
        break;
      }
    }

    // Muzzle light decay
    if (this.muzzleLife > 0) {
      this.muzzleLife -= dt;
      if (this.muzzleLife <= 0) this.muzzleLight.intensity = 0;
    }

    // Tick smoke, sparks, casings, steam
    for (const pool of [this.smokePool, this.steamPool]) {
      for (const p of pool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        const frac = 1 - p.life / p.maxLife;
        p.mesh.scale.setScalar(0.5 + frac * p.grow);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = (pool === this.smokePool ? 0.32 : 0.14) * (1 - frac);
      }
    }

    for (const pool of [this.sparkPool, this.casingPool]) {
      for (const p of pool) {
        if (p.life <= 0) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.mesh.visible = false;
          continue;
        }
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.mesh.position.y < 0.08) {
          p.mesh.position.y = 0.08;
          p.vy *= -0.35;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
        p.mesh.rotation.x += p.spin * dt;
        p.mesh.rotation.z += p.spin * 0.7 * dt;
      }
    }

    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      if (t.life <= 0) t.line.visible = false;
      else (t.line.material as THREE.LineBasicMaterial).opacity = t.life / t.maxLife;
    }
  }
}
