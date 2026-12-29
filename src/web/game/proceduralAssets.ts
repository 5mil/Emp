// Elevated Procedural PBR Canvas Textures & Composite 3D Models
// Wet-asphalt puddle roughness maps, fire escapes, storefront awnings,
// sculpted 1930s vehicles (Sedan, Taxi, Delivery Truck, Sport Coupe, Police Cruiser)
// with suspension chassis group, steering front hubs, glowing brake/reverse lights,
// and volumetric headlight cones. Zero external 404 assets.

import * as THREE from 'three';
import {
  applySkinSubsurfaceScattering,
  applyVehicleClearcoatDamageShader,
  VehicleShaderUniforms,
} from './surfaceShaders';

function seededRand(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

export function createWetAsphaltTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const c = colorCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const r = roughCanvas.getContext('2d')!;

  // Damp dark aggregate base
  c.fillStyle = '#1b1d22';
  c.fillRect(0, 0, size, size);
  // Roughness: white/light grey = matte dry patch (~0.8), dark = mirror-slick puddle (~0.08)
  r.fillStyle = 'rgb(165,165,165)';
  r.fillRect(0, 0, size, size);

  const rand = seededRand(4242);
  // Aggregate asphalt grain
  for (let i = 0; i < 6500; i++) {
    const v = 22 + Math.floor(rand() * 24);
    c.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    c.fillRect(rand() * size, rand() * size, 2, 2);
  }

  // Irregular glossy standing rain puddles
  for (let i = 0; i < 22; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 28 + rand() * 72;
    const cg = c.createRadialGradient(px, py, 2, px, py, rad);
    cg.addColorStop(0, 'rgba(10,12,18,0.65)');
    cg.addColorStop(0.65, 'rgba(14,17,24,0.35)');
    cg.addColorStop(1, 'rgba(14,17,24,0)');
    c.fillStyle = cg;
    c.beginPath();
    c.ellipse(px, py, rad * (0.7 + rand() * 0.7), rad * (0.55 + rand() * 0.65), rand() * Math.PI, 0, Math.PI * 2);
    c.fill();

    const rg = r.createRadialGradient(px, py, 4, px, py, rad);
    rg.addColorStop(0, 'rgba(18,18,18,0.96)'); // glossy mirror-like puddle center
    rg.addColorStop(0.6, 'rgba(34,34,34,0.75)');
    rg.addColorStop(1, 'rgba(165,165,165,0)');
    r.fillStyle = rg;
    r.beginPath();
    r.ellipse(px, py, rad * (0.7 + rand() * 0.7), rad * (0.55 + rand() * 0.65), rand() * Math.PI, 0, Math.PI * 2);
    r.fill();
  }

  // Subtle tire wear ruts
  c.fillStyle = 'rgba(12,13,16,0.28)';
  c.fillRect(size * 0.2, 0, size * 0.14, size);
  c.fillRect(size * 0.66, 0, size * 0.14, size);
  r.fillStyle = 'rgba(85,85,85,0.45)';
  r.fillRect(size * 0.2, 0, size * 0.14, size);
  r.fillRect(size * 0.66, 0, size * 0.14, size);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 12);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 12);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

export function createWetSidewalkTexture(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rctx = rCanvas.getContext('2d')!;

  ctx.fillStyle = '#4e4d4f';
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = 'rgb(148,148,148)';
  rctx.fillRect(0, 0, size, size);

  const rand = seededRand(777);
  for (let i = 0; i < 1200; i++) {
    const v = 64 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
    ctx.fillRect(rand() * size, rand() * size, 3, 3);
  }
  // Damp sheen patches on slabs
  for (let i = 0; i < 8; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 20 + rand() * 38;
    const rg = rctx.createRadialGradient(px, py, 2, px, py, rad);
    rg.addColorStop(0, 'rgba(38,38,38,0.85)');
    rg.addColorStop(1, 'rgba(148,148,148,0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.fill();
  }
  ctx.strokeStyle = 'rgba(18,18,22,0.55)';
  ctx.lineWidth = 2;
  for (let g = 0; g <= size; g += 64) {
    ctx.beginPath(); ctx.moveTo(g, 0); ctx.lineTo(g, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, g); ctx.lineTo(size, g); ctx.stroke();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 20);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 20);
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, roughnessMap };
}

export function createBuildingFacadeTextures(
  baseColor: string,
  floors: number,
  bays: number,
  seed: number,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const c = colorCanvas.getContext('2d')!;

  const emCanvas = document.createElement('canvas');
  emCanvas.width = size;
  emCanvas.height = size;
  const e = emCanvas.getContext('2d')!;

  c.fillStyle = baseColor;
  c.fillRect(0, 0, size, size);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, size, size);

  const rand = seededRand(seed);
  // Brick courses + rain streaking from parapet
  c.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < size; y += 8) c.fillRect(0, y, size, 1);
  for (let i = 0; i < 20; i++) {
    const sx = rand() * size;
    c.fillStyle = 'rgba(8,10,14,0.16)';
    c.fillRect(sx, 0, 2 + rand() * 5, 30 + rand() * 75);
  }
  c.fillStyle = 'rgba(255,235,215,0.05)';
  for (let i = 0; i < 190; i++) {
    c.fillRect(Math.floor(rand() * 32) * 8, Math.floor(rand() * 32) * 8, 7, 6);
  }

  // Stone ground-floor storefront base & cornice trim
  c.fillStyle = 'rgba(14,15,20,0.58)';
  c.fillRect(0, size - 32, size, 32);
  c.fillStyle = 'rgba(210,192,162,0.3)';
  c.fillRect(0, 0, size, 7);
  c.fillRect(0, size - 34, size, 4);

  // Warm lit ground-floor shopfront windows
  const shopCount = Math.max(2, Math.floor(bays * 0.7));
  const shopW = size / shopCount;
  for (let s = 0; s < shopCount; s++) {
    const sx = s * shopW + 6;
    const sw = shopW - 12;
    const warm = rand() > 0.25;
    c.fillStyle = warm ? '#e6be78' : '#1b2633';
    c.fillRect(sx, size - 25, sw, 20);
    if (warm) {
      e.fillStyle = rand() > 0.45 ? '#ffca6e' : '#ff9f43';
      e.fillRect(sx + 1, size - 24, sw - 2, 18);
    }
  }

  const cellW = size / bays;
  const cellH = (size - 38) / floors;
  for (let fy = 0; fy < floors; fy++) {
    for (let fx = 0; fx < bays; fx++) {
      const lit = rand() > 0.56;
      const coolNeon = lit && rand() > 0.84;
      const wx = fx * cellW + cellW * 0.22;
      const wy = fy * cellH + cellH * 0.18 + 6;
      const ww = cellW * 0.56;
      const wh = cellH * 0.58;

      c.fillStyle = 'rgba(16,16,20,0.6)';
      c.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      c.fillStyle = 'rgba(210,198,178,0.28)';
      c.fillRect(wx - 3, wy + wh + 1, ww + 6, 3);

      c.fillStyle = lit ? (coolNeon ? '#84c9f5' : '#ebd08c') : '#131d29';
      c.fillRect(wx, wy, ww, wh);
      c.fillStyle = 'rgba(16,16,20,0.72)';
      c.fillRect(wx + ww * 0.47, wy, 2, wh);
      c.fillRect(wx, wy + wh * 0.52, ww, 2);

      if (lit) {
        e.fillStyle = coolNeon ? '#38bdf8' : rand() > 0.4 ? '#ffd078' : '#ffa142';
        e.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);
      }
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(emCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}

let cachedContactShadowTex: THREE.CanvasTexture | null = null;
export function createContactShadowPlane(width: number, depth: number, opacity = 0.56): THREE.Mesh {
  if (!cachedContactShadowTex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(0,0,0,0.92)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.45)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    cachedContactShadowTex = new THREE.CanvasTexture(c);
  }
  const mat = new THREE.MeshBasicMaterial({
    map: cachedContactShadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), mat);
  mesh.rotation.x = -Math.PI * 0.5;
  mesh.position.y = 0.025;
  return mesh;
}

export function createFireEscape(width: number, height: number): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.58, metalness: 0.84 });
  const levels = Math.max(2, Math.floor(height / 3.8));
  for (let i = 1; i <= levels; i++) {
    const y = i * 3.5;
    if (y > height - 1.4) break;
    // Grated iron landing deck + edge fascia
    const deck = new THREE.Mesh(new THREE.BoxGeometry(width, 0.09, 1.1), ironMat);
    deck.position.set(0, y, 0.55);
    deck.castShadow = true;
    group.add(deck);

    // Wall mounting brackets under landing
    for (const bx of [-width * 0.42, 0, width * 0.42]) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.08), ironMat);
      br.position.set(bx, y - 0.34, 0.42);
      br.rotation.x = 0.75;
      group.add(br);
    }

    // Top rail, mid rail, and vertical balusters
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, 0.06), ironMat);
    topRail.position.set(0, y + 0.9, 1.07);
    const midRail = new THREE.Mesh(new THREE.BoxGeometry(width, 0.04, 0.04), ironMat);
    midRail.position.set(0, y + 0.45, 1.07);
    group.add(topRail, midRail);

    const postCount = Math.max(4, Math.floor(width / 0.65));
    for (let p = 0; p <= postCount; p++) {
      const px = -width * 0.5 + (p / postCount) * width;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.92, 0.04), ironMat);
      post.position.set(px, y + 0.45, 1.07);
      group.add(post);
    }

    // Side rails
    for (const sx of [-width * 0.5, width * 0.5]) {
      const sRail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.1), ironMat);
      sRail.position.set(sx, y + 0.9, 0.55);
      group.add(sRail);
    }

    if (i < levels) {
      const side = i % 2 === 0 ? -1 : 1;
      const stairLen = 4.1;
      const stair = new THREE.Group();
      for (const ox of [-0.2, 0.2]) {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.05, stairLen, 0.14), ironMat);
        stringer.position.x = ox;
        stair.add(stringer);
      }
      for (let st = -4; st <= 4; st++) {
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.16), ironMat);
        tread.position.y = st * 0.4;
        stair.add(tread);
      }
      stair.position.set(side * 0.35, y + 1.75, 0.72);
      stair.rotation.z = side * 0.46;
      group.add(stair);
    }
  }
  return group;
}

export function createRooftopDetails(width: number, depth: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x3a2a24, roughness: 0.9, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x22262c, roughness: 0.52, metalness: 0.78 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x524f4a, roughness: 0.85, metalness: 0.08 });
  const rand = seededRand(seed * 31 + 7);

  // Parapet edge coping stones around roof perimeter
  const pH = 0.55;
  const wallN = new THREE.Mesh(new THREE.BoxGeometry(width, pH, 0.4), stoneMat);
  wallN.position.set(0, pH * 0.5, -depth * 0.5 + 0.2);
  const wallS = wallN.clone();
  wallS.position.z = depth * 0.5 - 0.2;
  const wallE = new THREE.Mesh(new THREE.BoxGeometry(0.4, pH, depth), stoneMat);
  wallE.position.set(width * 0.5 - 0.2, pH * 0.5, 0);
  const wallW = wallE.clone();
  wallW.position.x = -width * 0.5 + 0.2;
  g.add(wallN, wallS, wallE, wallW);

  // Brick chimney stack + terracotta flues
  const chimX = (rand() - 0.5) * width * 0.5;
  const chimZ = (rand() - 0.5) * depth * 0.5;
  const chim = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.3, 1.0), brickMat);
  chim.position.set(chimX, 1.15, chimZ);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.18, 1.2), stoneMat);
  chimCap.position.set(chimX, 2.35, chimZ);
  g.add(chim, chimCap);
  for (const fx of [-0.3, 0.3]) {
    const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.45, 10), new THREE.MeshStandardMaterial({ color: 0x6b3a2c, roughness: 0.85 }));
    flue.position.set(chimX + fx, 2.6, chimZ);
    g.add(flue);
  }

  // Metal HVAC / roof vent box & exhaust pipe
  const boxX = -chimX * 0.7;
  const boxZ = -chimZ * 0.6;
  const vent = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.1, 1.5), ironMat);
  vent.position.set(boxX, 0.55, boxZ);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.5, 10), ironMat);
  pipe.position.set(boxX + 1.4, 0.75, boxZ);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.26, 10), ironMat);
  cap.position.set(boxX + 1.4, 1.62, boxZ);
  g.add(vent, pipe, cap);

  return g;
}

export function createStorefrontStoop(width: number): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x454341, roughness: 0.84, metalness: 0.08 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.45, metalness: 0.85 });
  const w = Math.min(3.4, width * 0.35);

  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, 0.42 + (2 - s) * 0.38), stoneMat);
    step.position.set(0, 0.11 + s * 0.22, 0.2 + (2 - s) * 0.19);
    g.add(step);
  }
  for (const sx of [-w * 0.46, w * 0.46]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.35), ironMat);
    rail.position.set(sx, 0.92, 0.65);
    rail.rotation.x = 0.42;
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.9, 6), ironMat);
    p1.position.set(sx, 0.45, 1.2);
    const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.05, 6), ironMat);
    p2.position.set(sx, 0.72, 0.18);
    g.add(rail, p1, p2);
  }
  return g;
}

export function createNeonBladeSign(text: string, colorHex: string, borderHex: string): THREE.Group {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, 128, 384);
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 112, 368);

  ctx.fillStyle = colorHex;
  ctx.font = 'bold 42px "Arial Narrow", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = text.toUpperCase().split('');
  const step = Math.min(46, 310 / Math.max(1, chars.length));
  const startY = 192 - ((chars.length - 1) * step) / 2;
  chars.forEach((ch, i) => {
    ctx.fillText(ch, 64, startY + i * step);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: new THREE.Color(colorHex),
    emissiveMap: tex,
    emissiveIntensity: 1.55,
    roughness: 0.22,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x181a1f, roughness: 0.5, metalness: 0.85 });

  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 3.3, 1.05),
    [faceMat, faceMat, metalMat, metalMat, metalMat, metalMat]
  );
  box.position.set(0, 0, 0.88);
  g.add(box);

  // Iron wall mounting arms
  for (const sy of [-1.2, 1.2]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.72), metalMat);
    arm.position.set(0, sy, 0.28);
    g.add(arm);
  }
  return g;
}

export function createBillboardTruss(width: number, height: number): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x191c22, roughness: 0.45, metalness: 0.86 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffd27a,
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });

  // Top & bottom walkway catwalk bar
  const cat = new THREE.Mesh(new THREE.BoxGeometry(width + 0.6, 0.14, 0.9), steelMat);
  cat.position.set(0, -height * 0.5 - 0.18, 0.45);
  g.add(cat);

  // Overhead gooseneck floodlights aimed down at parody billboard
  const count = Math.max(2, Math.round(width / 4));
  for (let i = 0; i < count; i++) {
    const lx = -width * 0.4 + (count === 1 ? 0 : (i / (count - 1)) * width * 0.8);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.95), steelMat);
    arm.position.set(lx, height * 0.5 + 0.24, 0.55);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 10), steelMat);
    shade.position.set(lx, height * 0.5 + 0.16, 0.98);
    shade.rotation.x = 0.45;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), bulbMat);
    bulb.position.set(lx, height * 0.5 + 0.08, 0.98);
    g.add(arm, shade, bulb);
  }
  return g;
}

export interface CharacterParts {
  group: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  gunMesh?: THREE.Object3D;
  headNode?: THREE.Object3D;
}

export function createFedoraAccessory(hatColor = 0x1e1b18, bandColor = 0xc2933e): THREE.Group {
  const hat = new THREE.Group();
  const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.62, metalness: 0.08 });
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.255, 0.025, 18), hatMat);
  brim.scale.set(0.95, 1, 1.15);
  brim.position.y = 0.02;
  hat.add(brim);

  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.145, 0.125, 16), hatMat);
  crown.scale.set(0.92, 1, 1.12);
  crown.position.y = 0.085;
  hat.add(crown);

  const crease = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.025, 0.19), hatMat);
  crease.position.y = 0.14;
  hat.add(crease);

  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.132, 0.142, 0.028, 16),
    new THREE.MeshStandardMaterial({ color: bandColor, roughness: 0.36, metalness: 0.32 })
  );
  band.scale.set(0.93, 1, 1.13);
  band.position.y = 0.042;
  hat.add(band);
  return hat;
}

export function createWeaponProp(weaponId: 'pistol' | 'shotgun' | 'thompson'): THREE.Group {
  const gun = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x24272c, roughness: 0.28, metalness: 0.88 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x56321b, roughness: 0.68, metalness: 0.08 });

  if (weaponId === 'pistol') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.065, 0.24), steelMat);
    slide.position.set(0, 0.03, -0.08);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.065), woodMat);
    grip.position.set(0, -0.035, 0.0);
    grip.rotation.x = 0.24;
    gun.add(slide, grip);
  } else if (weaponId === 'shotgun') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 10), steelMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.04, -0.28);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.2), woodMat);
    pump.position.set(0, 0.015, -0.24);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.28), woodMat);
    stock.position.set(0, -0.015, 0.12);
    stock.rotation.x = 0.12;
    gun.add(barrel, pump, stock);
  } else {
    // M1928 Thompson SMG with iconic drum magazine
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.085, 0.44), steelMat);
    receiver.position.set(0, 0.03, -0.14);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.34, 8), steelMat);
    barrel.rotation.x = Math.PI * 0.5;
    barrel.position.set(0, 0.045, -0.44);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.075, 14), steelMat);
    drum.rotation.x = Math.PI * 0.5;
    drum.position.set(0, -0.05, -0.2);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 0.26), woodMat);
    stock.position.set(0, -0.02, 0.14);
    stock.rotation.x = 0.16;
    const foregrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.045), woodMat);
    foregrip.position.set(0, -0.04, -0.34);
    gun.add(receiver, barrel, drum, stock, foregrip);
  }
  return gun;
}

export function createCharacterModel(options: {
  coatColor: number;
  hatColor?: number;
  hasFedora?: boolean;
  isPolice?: boolean;
  hasGun?: boolean;
  scale?: number;
}): CharacterParts {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);
  const s = options.scale ?? 1.0;

  const coatMat = new THREE.MeshStandardMaterial({
    color: options.isPolice ? 0x162238 : options.coatColor,
    roughness: 0.72,
    metalness: 0.1,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: options.isPolice ? 0x101827 : 0x191a1e,
    roughness: 0.82,
    metalness: 0.04,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x12100f, roughness: 0.26, metalness: 0.24 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9b391, roughness: 0.58 });
  applySkinSubsurfaceScattering(skinMat);
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd6b05e, roughness: 0.28, metalness: 0.88 });

  const legGeo = new THREE.CylinderGeometry(0.088, 0.072, 0.74, 10);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.12, 0.4, 0);
  leftLeg.castShadow = true;
  bodyGroup.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.12, 0.4, 0);
  rightLeg.castShadow = true;
  bodyGroup.add(rightLeg);

  const shoeGeo = new THREE.BoxGeometry(0.14, 0.09, 0.27);
  const ls = new THREE.Mesh(shoeGeo, shoeMat);
  ls.position.set(0, -0.35, -0.05);
  leftLeg.add(ls);
  const rs = new THREE.Mesh(shoeGeo, shoeMat);
  rs.position.set(0, -0.35, -0.05);
  rightLeg.add(rs);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.2, 0.66, 12), coatMat);
  torso.scale.set(1.06, 1, 0.68);
  torso.position.y = 1.09;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Coat skirt or police utility belt
  if (options.isPolice) {
    const belt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215, 0.22, 0.08, 12),
      new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.45, metalness: 0.2 })
    );
    belt.scale.set(1.05, 1, 0.7);
    belt.position.y = 0.82;
    bodyGroup.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.03), brassMat);
    buckle.position.set(0, 0.82, -0.16);
    bodyGroup.add(buckle);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.025), brassMat);
    badge.position.set(0.095, 1.21, -0.165);
    bodyGroup.add(badge);
  } else {
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.29, 0.44, 14), coatMat);
    skirt.scale.set(1.06, 1, 0.74);
    skirt.position.y = 0.72;
    skirt.castShadow = true;
    bodyGroup.add(skirt);

    // Tailored leather gun belt + brass buckle + side holster
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x22160f, roughness: 0.42, metalness: 0.14 });
    const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.216, 0.222, 0.068, 14), leatherMat);
    belt.scale.set(1.06, 1, 0.71);
    belt.position.y = 0.9;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.025), brassMat);
    buckle.position.set(0, 0.9, -0.158);
    const holster = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.18, 0.11), leatherMat);
    holster.position.set(0.235, 0.8, 0.03);
    holster.rotation.z = -0.12;
    bodyGroup.add(belt, buckle, holster);

    // Crisp collared shirt, silk tie, and raised coat lapels
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.125, 0.26, 0.045),
      new THREE.MeshStandardMaterial({ color: 0xe9e1d2, roughness: 0.78 })
    );
    shirt.position.set(0, 1.29, -0.152);
    const tie = new THREE.Mesh(
      new THREE.BoxGeometry(0.038, 0.22, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x6b1d1b, roughness: 0.56 })
    );
    tie.position.set(0, 1.24, -0.16);
    bodyGroup.add(shirt, tie);
    for (const side of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.3, 0.045), coatMat);
      lapel.position.set(side * 0.078, 1.28, -0.156);
      lapel.rotation.z = side * -0.22;
      bodyGroup.add(lapel);
    }
  }

  const shoulderGeo = new THREE.SphereGeometry(0.092, 12, 10);
  const lsCap = new THREE.Mesh(shoulderGeo, coatMat);
  lsCap.position.set(-0.275, 1.33, 0);
  const rsCap = new THREE.Mesh(shoulderGeo, coatMat);
  rsCap.position.set(0.275, 1.33, 0);
  bodyGroup.add(lsCap, rsCap);

  const armGeo = new THREE.CylinderGeometry(0.07, 0.056, 0.54, 10);
  const leftArm = new THREE.Mesh(armGeo, coatMat);
  leftArm.position.set(-0.3, 1.07, 0);
  leftArm.castShadow = true;
  bodyGroup.add(leftArm);

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat);
  lHand.position.set(0, -0.28, 0);
  leftArm.add(lHand);

  const rightArm = new THREE.Mesh(armGeo, coatMat);
  rightArm.position.set(0.3, 1.07, 0);
  rightArm.castShadow = true;
  bodyGroup.add(rightArm);

  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 8), skinMat);
  rHand.position.set(0, -0.28, 0);
  rightArm.add(rHand);

  let gunMesh: THREE.Object3D | undefined;
  if (options.hasGun) {
    gunMesh = createWeaponProp('pistol');
    gunMesh.position.set(0, -0.27, -0.05);
    gunMesh.rotation.x = -Math.PI * 0.5;
    gunMesh.visible = false;
    rightArm.add(gunMesh);
  }

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.078, 0.11, 10), skinMat);
  neck.position.y = 1.44;
  bodyGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.152, 18, 16), skinMat);
  head.scale.set(0.89, 1.08, 0.96);
  head.position.y = 1.61;
  head.castShadow = true;
  bodyGroup.add(head);

  // Sculpted facial planes (nose, brow ridge, ears) & combed dark hair cap so heads catch rim light cleanly
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1612, roughness: 0.72, metalness: 0.08 });
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.062, 0.042), skinMat);
  nose.position.set(0, -0.006, -0.145);
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.022, 0.036), hairMat);
  brow.position.set(0, 0.032, -0.132);
  const earL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), skinMat);
  earL.position.set(-0.138, 0.0, 0.01);
  const earR = earL.clone();
  earR.position.x = 0.138;
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.156, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hairMat
  );
  hairCap.scale.set(0.92, 1.04, 1.0);
  hairCap.position.set(0, 0.018, 0.015);
  head.add(nose, brow, earL, earR, hairCap);

  if (options.isPolice) {
    // 1930s NYPD peaked cap
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0f1a2d, roughness: 0.55, metalness: 0.15 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.155, 0.1, 16), capMat);
    crown.position.y = 0.12;
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.15, 0.018, 12, 1, false, Math.PI * 0.6, Math.PI * 0.8),
      new THREE.MeshStandardMaterial({ color: 0x0a0b0e, roughness: 0.25, metalness: 0.3 })
    );
    visor.position.set(0, 0.08, -0.08);
    const capBadge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.02), brassMat);
    capBadge.position.set(0, 0.13, -0.155);
    head.add(crown, visor, capBadge);
  } else if (options.hasFedora) {
    const fedora = createFedoraAccessory(options.hatColor ?? 0x1e1b18);
    fedora.position.y = 0.105;
    head.add(fedora);
  }

  // Soft ground contact shadow beneath boots so characters never float
  group.add(createContactShadowPlane(0.86, 0.86, 0.56));
  group.scale.setScalar(s);
  return { group, bodyGroup, leftLeg, rightLeg, leftArm, rightArm, gunMesh, headNode: head };
}

export interface CarModelResult {
  group: THREE.Group;
  chassisGroup: THREE.Group; // pitches, rolls & heaves on suspension
  wheels: THREE.Mesh[];
  frontWheelPivots: THREE.Group[];
  brakeLightMat: THREE.MeshStandardMaterial;
  reverseLightMat?: THREE.MeshStandardMaterial;
  exhaustFlames?: THREE.Mesh[];
  exhaustGlow?: THREE.PointLight;
  headlightCones?: THREE.Mesh[];
  lightBarRed?: THREE.Mesh;
  lightBarBlue?: THREE.Mesh;
  lightBarGlow?: THREE.PointLight;
  paintUniforms?: VehicleShaderUniforms;
}

export function createCarModel(options: {
  bodyColor: number;
  accentColor?: number;
  caliperColor?: number;
  isPolice?: boolean;
  isTaxi?: boolean;
  isTruck?: boolean;
  isCoupe?: boolean;
  withHeadlightCones?: boolean;
  wetGrid?: THREE.DataTexture | null;
  wetGridBounds?: THREE.Vector4;
  uWetness?: { value: number };
  uTime?: { value: number };
}): CarModelResult {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const length = options.isTruck ? 5.28 : options.isCoupe ? 4.26 : 4.44;
  const width = options.isTruck ? 2.12 : options.isCoupe ? 1.94 : 1.92;
  const halfL = length * 0.5;
  const halfW = width * 0.5;

  // High-gloss metallic clearcoat automotive paint (subtle flake & crisp specular highlight)
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: options.bodyColor,
    roughness: options.isTruck ? 0.44 : 0.16,
    metalness: options.isTruck ? 0.38 : 0.78,
    clearcoat: options.isTruck ? 0.35 : 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.35,
  });
  let paintUniforms: VehicleShaderUniforms | undefined;
  if (options.uWetness && options.uTime) {
    paintUniforms = {
      uWetness: options.uWetness,
      uTime: options.uTime,
      uWetGrid: options.wetGrid ? { value: options.wetGrid } : undefined,
      uWetGridBounds: options.wetGridBounds ? { value: options.wetGridBounds } : undefined,
      uPaintColor: { value: new THREE.Color(options.bodyColor) },
      uFlakeIntensity: { value: options.isTruck ? 0.32 : options.isCoupe ? 1.0 : 0.72 },
      uDentAmount: { value: 0.0 },
      uImpactLocalPos: { value: new THREE.Vector3(0, 0.55, -halfL * 0.85) },
      uImpactDir: { value: new THREE.Vector3(0, 0, 1) },
      uUseInstancedPaint: { value: 0.0 },
    };
    applyVehicleClearcoatDamageShader(bodyMat, paintUniforms);
  }
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: options.isPolice ? 0xedf0f4 : options.accentColor ?? options.bodyColor,
    roughness: 0.2,
    metalness: 0.52,
    clearcoat: 0.92,
    clearcoatRoughness: 0.09,
    envMapIntensity: 1.2,
  });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe3e8f0, roughness: 0.08, metalness: 0.98 });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x15181e, roughness: 0.32, metalness: 0.62 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1624,
    roughness: 0.04,
    metalness: 0.25,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.62,
    envMapIntensity: 1.5,
  });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x1d1a19, roughness: 0.85, metalness: 0.06 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0e1013, roughness: 0.88, metalness: 0.04 });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: options.isCoupe ? 0xd9be8a : 0xcbd2db,
    roughness: 0.18,
    metalness: 0.92,
  });
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x8f96a0, roughness: 0.35, metalness: 0.85 });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: options.caliperColor ?? (options.isCoupe ? 0xfacc15 : 0xc2410c),
    roughness: 0.28,
    metalness: 0.32,
  });
  const whitewallMat = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.7, metalness: 0.02 });
  const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x181b21, roughness: 0.52, metalness: 0.8 });

  // Ground contact shadow beneath chassis
  group.add(createContactShadowPlane(width * 1.48, length * 1.28, 0.68));

  // ---------- 1. Sculpted Extruded Side-Profile Body Shell ----------
  const bodyW = width * 0.88;
  const profile = new THREE.Shape();
  if (options.isTruck) {
    profile.moveTo(-halfL + 0.1, 0.32);
    profile.lineTo(halfL - 0.1, 0.32);
    profile.lineTo(halfL - 0.04, 0.95);
    profile.lineTo(0.82, 1.02);
    profile.lineTo(0.45, 1.05);
    profile.lineTo(-0.4, 1.02);
    profile.lineTo(-halfL + 0.12, 0.92);
    profile.closePath();
  } else if (options.isCoupe) {
    // Low-slung fastback / muscle-GT side profile (front = +X in 2D shape, rotated onto -Z)
    profile.moveTo(-halfL + 0.08, 0.27);
    profile.lineTo(halfL - 0.06, 0.24);
    profile.quadraticCurveTo(halfL + 0.04, 0.48, halfL - 0.14, 0.72);
    profile.lineTo(0.75, 0.86);
    profile.lineTo(-1.35, 0.88);
    profile.quadraticCurveTo(-halfL + 0.06, 0.74, -halfL + 0.02, 0.44);
    profile.closePath();
  } else {
    // Muscular 1930s-inspired neo-noir sedan profile with proud nose & sweeping decklid
    profile.moveTo(-halfL + 0.06, 0.29);
    profile.lineTo(halfL - 0.06, 0.28);
    profile.quadraticCurveTo(halfL + 0.05, 0.56, halfL - 0.1, 0.86);
    profile.lineTo(0.82, 0.94);
    profile.lineTo(-1.18, 0.92);
    profile.quadraticCurveTo(-halfL + 0.04, 0.84, -halfL + 0.02, 0.48);
    profile.closePath();
  }

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: bodyW,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.055,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Center extrusion width on Z, then rotate +Y90 so +X (front nose) points toward -Z
  bodyGeo.translate(0, 0, -bodyW * 0.5);
  bodyGeo.rotateY(Math.PI * 0.5);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  chassisGroup.add(bodyMesh);

  // Sculpted lower rocker side-skirts & front chin splitter / rear diffuser
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.08, 0.09, length * 0.52),
    options.isCoupe ? carbonMat : darkIronMat
  );
  skirt.position.set(0, 0.28, 0.02);
  chassisGroup.add(skirt);
  const skirtTrim = new THREE.Mesh(
    new THREE.BoxGeometry(width + 0.1, 0.025, length * 0.48),
    options.isCoupe ? caliperMat : chromeMat
  );
  skirtTrim.position.set(0, 0.31, 0.02);
  chassisGroup.add(skirtTrim);

  if (options.isCoupe) {
    // Carbon front chin splitter + ducktail rear spoiler + rear diffuser fins
    const splitter = new THREE.Mesh(new THREE.BoxGeometry(width + 0.08, 0.045, 0.36), carbonMat);
    splitter.position.set(0, 0.23, -halfL - 0.02);
    chassisGroup.add(splitter);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(width * 0.84, 0.16, 0.24), carbonMat);
    diffuser.position.set(0, 0.28, halfL - 0.06);
    chassisGroup.add(diffuser);
    for (let fin = -2; fin <= 2; fin++) {
      const f = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.18, 0.28), carbonMat);
      f.position.set(fin * 0.26, 0.27, halfL - 0.04);
      chassisGroup.add(f);
    }

    // Dual racing stripes & aggressive GT spoiler
    for (const sx of [-0.18, 0.18]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 1.56), accentMat);
      stripe.position.set(sx, 0.9, -1.16);
      stripe.rotation.x = 0.09;
      chassisGroup.add(stripe);
    }
    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(width * 0.96, 0.055, 0.32), carbonMat);
    wingBlade.position.set(0, 1.15, halfL - 0.18);
    wingBlade.rotation.x = 0.12;
    for (const sx of [-width * 0.32, width * 0.32]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.16), carbonMat);
      strut.position.set(sx, 1.0, halfL - 0.22);
      chassisGroup.add(strut);
    }
    chassisGroup.add(wingBlade);

    // Sculpted hood power-bulge intake scoop
    const scoop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.11, 0.78), carbonMat);
    scoop.position.set(0, 0.94, -1.12);
    scoop.rotation.x = 0.09;
    chassisGroup.add(scoop);
  }

  // ---------- 2. Flared Wheel Arches & Widebody Fenders ----------
  const fenderRadius = options.isTruck ? 0.54 : 0.455;
  const fenderGeo = new THREE.TorusGeometry(fenderRadius, 0.095, 10, 20, Math.PI);
  fenderGeo.rotateY(Math.PI * 0.5);
  const fZ = length * 0.315;
  const rZ = -length * 0.315;
  for (const sx of [-halfW * 0.94, halfW * 0.94]) {
    const ff = new THREE.Mesh(fenderGeo, bodyMat);
    ff.position.set(sx, options.isTruck ? 0.44 : 0.38, -fZ);
    ff.castShadow = true;
    chassisGroup.add(ff);
    const rf = new THREE.Mesh(fenderGeo, bodyMat);
    rf.position.set(sx, options.isTruck ? 0.44 : 0.38, -rZ);
    rf.castShadow = true;
    chassisGroup.add(rf);
  }

  // ---------- 3. Sculpted Greenhouse / Cabin + Visible Interior ----------
  if (options.isTruck) {
    const cab = new THREE.Mesh(new THREE.BoxGeometry(width * 0.86, 0.9, 1.44), bodyMat);
    cab.position.set(0, 1.4, -0.82);
    cab.castShadow = true;
    chassisGroup.add(cab);
    const cargo = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.96, 1.72, 3.05),
      new THREE.MeshStandardMaterial({ color: 0x262e2a, roughness: 0.68, metalness: 0.28 })
    );
    cargo.position.set(0, 1.76, 1.15);
    cargo.castShadow = true;
    chassisGroup.add(cargo);
    for (let rz = -0.12; rz <= 2.45; rz += 0.62) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(width * 0.99, 1.68, 0.06), darkIronMat);
      rib.position.set(0, 1.76, rz);
      chassisGroup.add(rib);
    }
    const ws = new THREE.Mesh(new THREE.BoxGeometry(width * 0.74, 0.5, 0.06), glassMat);
    ws.position.set(0, 1.46, -1.53);
    chassisGroup.add(ws);
    // Roof clearance marker lamps
    const amberMat = new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff9500, emissiveIntensity: 2.2 });
    for (const mx of [-0.62, -0.22, 0.22, 0.62]) {
      const mk = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.08), amberMat);
      mk.position.set(mx, 2.64, -0.35);
      chassisGroup.add(mk);
    }
  } else {
    // Extruded sloped greenhouse shell (real rake windshield & fastback rear glass!)
    const gShape = new THREE.Shape();
    if (options.isCoupe) {
      gShape.moveTo(-1.26, 0.85); // rear deck junction
      gShape.lineTo(-0.34, 1.37); // fastback sweep
      gShape.lineTo(0.42, 1.38);  // sleek low roof
      gShape.lineTo(0.95, 0.83);  // raked windshield base
      gShape.closePath();
    } else {
      gShape.moveTo(-1.12, 0.88);
      gShape.lineTo(-0.8, 1.5);
      gShape.lineTo(0.46, 1.52);
      gShape.lineTo(0.9, 0.89);
      gShape.closePath();
    }
    const cabW = width * 0.76;
    const cabGeo = new THREE.ExtrudeGeometry(gShape, {
      depth: cabW,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    cabGeo.translate(0, 0, -cabW * 0.5);
    cabGeo.rotateY(Math.PI * 0.5);
    const cabin = new THREE.Mesh(cabGeo, glassMat);
    chassisGroup.add(cabin);

    // Solid painted roof cap & A/B/C pillars framing the glass
    const roofLen = options.isCoupe ? 0.84 : 1.32;
    const roofY = options.isCoupe ? 1.40 : 1.54;
    const roofZ = options.isCoupe ? -0.02 : 0.16;
    const roofCap = new THREE.Mesh(
      new THREE.BoxGeometry(cabW + 0.05, 0.07, roofLen),
      accentMat
    );
    roofCap.position.set(0, roofY, roofZ);
    roofCap.castShadow = true;
    chassisGroup.add(roofCap);

    // Visible interior cockpit (seats, dashboard cowl, steering wheel)
    const dash = new THREE.Mesh(new THREE.BoxGeometry(cabW * 0.9, 0.24, 0.34), interiorMat);
    dash.position.set(0, 0.92, -0.58);
    const seatGeo = new THREE.BoxGeometry(0.44, 0.44, 0.12);
    const seatL = new THREE.Mesh(seatGeo, interiorMat);
    seatL.position.set(-0.32, 1.02, 0.12);
    seatL.rotation.x = -0.22;
    const seatR = seatL.clone();
    seatR.position.x = 0.32;
    const sw = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 14), darkIronMat);
    sw.position.set(-0.32, 1.04, -0.4);
    sw.rotation.x = 0.35;
    chassisGroup.add(dash, seatL, seatR, sw);

    // Sculpted side mirrors & flush chrome door handles
    for (const sx of [-1, 1]) {
      const mirrorStem = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.05), bodyMat);
      mirrorStem.position.set(sx * (halfW * 0.9), 0.99, -0.56);
      const mirrorHead = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.11), options.isCoupe ? carbonMat : chromeMat);
      mirrorHead.position.set(sx * (halfW * 0.98), 1.02, -0.55);
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.026, 0.19), chromeMat);
      handle.position.set(sx * (halfW * 0.96), 0.78, 0.18);
      chassisGroup.add(mirrorStem, mirrorHead, handle);
    }

    if (!options.isCoupe) {
      // Vintage rear deck spare tire on sedans/taxis/police
      const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.17, 16), tireMat);
      spare.rotation.x = Math.PI * 0.5;
      spare.position.set(0, 0.78, halfL - 0.02);
      const spareHub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 12), chromeMat);
      spareHub.rotation.x = Math.PI * 0.5;
      spareHub.position.set(0, 0.78, halfL - 0.02);
      chassisGroup.add(spare, spareHub);
    }
  }

  // ---------- 4. Recessed Chrome Grille, Bumpers, Headlights & Taillight Bar ----------
  const grilleW = width * (options.isCoupe ? 0.56 : 0.48);
  const grilleH = options.isCoupe ? 0.36 : 0.54;
  const grilleY = options.isCoupe ? 0.52 : 0.68;
  const grilleShell = new THREE.Mesh(new THREE.BoxGeometry(grilleW, grilleH, 0.12), chromeMat);
  grilleShell.position.set(0, grilleY, -halfL + 0.04);
  const grilleCore = new THREE.Mesh(new THREE.BoxGeometry(grilleW - 0.08, grilleH - 0.07, 0.14), darkIronMat);
  grilleCore.position.set(0, grilleY, -halfL + 0.035);
  chassisGroup.add(grilleShell, grilleCore);
  for (let slat = -3; slat <= 3; slat++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.022, grilleH - 0.08, 0.155), chromeMat);
    bar.position.set(slat * (grilleW * 0.12), grilleY, -halfL + 0.03);
    chassisGroup.add(bar);
  }

  // Sculpted front hood ornament ridge
  if (!options.isCoupe) {
    const hoodRidge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, options.isTruck ? 1.2 : 1.48), chromeMat);
    hoodRidge.position.set(0, options.isTruck ? 1.04 : 0.96, -length * 0.27);
    chassisGroup.add(hoodRidge);
  }

  // Front & rear bumpers
  if (!options.isCoupe) {
    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.14, 0.2), chromeMat);
    fBumper.position.set(0, 0.38, -halfL - 0.04);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.16, 0.14, 0.2), chromeMat);
    rBumper.position.set(0, 0.38, halfL + 0.03);
    chassisGroup.add(fBumper, rBumper);
    for (const bx of [-width * 0.28, width * 0.28]) {
      const ovF = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 0.22), chromeMat);
      ovF.position.set(bx, 0.41, -halfL - 0.04);
      const ovR = ovF.clone();
      ovR.position.z = halfL + 0.03;
      chassisGroup.add(ovF, ovR);
    }
  }

  // Twin projector headlights + lower fog lamps + glowing brake/reverse lights
  const hlMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffe6b3,
    emissiveIntensity: 3.2,
    roughness: 0.08,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0xff1e1e,
    emissiveIntensity: 1.1,
    roughness: 0.18,
  });
  const reverseLightMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0xffffff,
    emissiveIntensity: 0.0,
    roughness: 0.15,
  });
  const headlightCones: THREE.Mesh[] = [];
  for (const sx of [-width * 0.35, width * 0.35]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.11, 0.28, 14), chromeMat);
    pod.rotation.x = Math.PI * 0.5;
    pod.position.set(sx, options.isCoupe ? 0.56 : 0.72, -halfL + 0.06);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.06, 14), hlMat);
    lens.rotation.x = Math.PI * 0.5;
    lens.position.set(sx, options.isCoupe ? 0.56 : 0.72, -halfL - 0.04);
    chassisGroup.add(pod, lens);

    // Lower amber fog lamps
    const fog = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.05, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd066, emissive: 0xffb32b, emissiveIntensity: 1.8 })
    );
    fog.rotation.x = Math.PI * 0.5;
    fog.position.set(sx * 0.85, 0.36, -halfL - 0.03);
    chassisGroup.add(fog);

    // Twin sleek tail lamps + inner white reverse lamps
    const tl = new THREE.Mesh(
      new THREE.BoxGeometry(options.isCoupe ? 0.34 : 0.18, options.isCoupe ? 0.095 : 0.12, 0.08),
      brakeLightMat
    );
    tl.position.set(sx * 0.92, options.isCoupe ? 0.68 : 0.64, halfL + 0.01);
    const rev = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.08), reverseLightMat);
    rev.position.set(sx * 0.66, options.isCoupe ? 0.68 : 0.64, halfL + 0.01);
    chassisGroup.add(tl, rev);

    if (options.withHeadlightCones) {
      const coneGeo = new THREE.ConeGeometry(2.5, 16.5, 16, 1, true);
      coneGeo.rotateX(Math.PI * 0.5);
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xffebc2,
        transparent: true,
        opacity: 0.085,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const cone = new THREE.Mesh(coneGeo, coneMat);
      cone.position.set(sx, 0.52, -halfL - 8.1);
      chassisGroup.add(cone);
      headlightCones.push(cone);
    }
  }

  // Coupe signature wrap-around tail light strip
  if (options.isCoupe) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 0.035, 0.06), brakeLightMat);
    strip.position.set(0, 0.68, halfL + 0.015);
    chassisGroup.add(strip);
  }

  // ---------- 5. Twin Rear Exhaust Pipes + Live Afterburner Flame Cones ----------
  const exhaustFlames: THREE.Mesh[] = [];
  const pipeGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.28, 10);
  pipeGeo.rotateX(Math.PI * 0.5);
  const flameGeo = new THREE.ConeGeometry(0.09, 0.72, 8);
  flameGeo.rotateX(Math.PI * 0.5);
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  for (const sx of [-width * 0.26, width * 0.26]) {
    const pipe = new THREE.Mesh(pipeGeo, chromeMat);
    pipe.position.set(sx, 0.26, halfL + 0.04);
    chassisGroup.add(pipe);
    const flame = new THREE.Mesh(flameGeo, flameMat.clone());
    flame.position.set(sx, 0.26, halfL + 0.44);
    flame.visible = false;
    chassisGroup.add(flame);
    exhaustFlames.push(flame);
  }
  const exhaustGlow = new THREE.PointLight(0x38bdf8, 0, 10, 1.8);
  exhaustGlow.position.set(0, 0.32, halfL + 0.48);
  chassisGroup.add(exhaustGlow);

  // ---------- 6. Deep-Dish Multi-Spoke Alloy Wheels + Upright Brake Calipers ----------
  const wheels: THREE.Mesh[] = [];
  const frontWheelPivots: THREE.Group[] = [];
  const wRad = options.isTruck ? 0.46 : 0.38;
  const wheelGeo = new THREE.CylinderGeometry(wRad, wRad, 0.3, 22);
  wheelGeo.rotateZ(Math.PI * 0.5);
  const wwGeo = new THREE.CylinderGeometry(wRad * 0.78, wRad * 0.78, 0.312, 18);
  wwGeo.rotateZ(Math.PI * 0.5);
  const rimGeo = new THREE.CylinderGeometry(wRad * 0.62, wRad * 0.62, 0.322, 16);
  rimGeo.rotateZ(Math.PI * 0.5);
  const hubGeo = new THREE.CylinderGeometry(wRad * 0.22, wRad * 0.22, 0.34, 12);
  hubGeo.rotateZ(Math.PI * 0.5);
  const spokeGeo = new THREE.BoxGeometry(0.326, wRad * 1.12, 0.055);
  const rotorGeo = new THREE.CylinderGeometry(wRad * 0.48, wRad * 0.48, 0.08, 14);
  rotorGeo.rotateZ(Math.PI * 0.5);
  const calGeo = new THREE.BoxGeometry(0.11, 0.17, 0.12);

  const offsets: { x: number; z: number; front: boolean }[] = [
    { x: -width * 0.49, z: -fZ, front: true },
    { x: width * 0.49, z: -fZ, front: true },
    { x: -width * 0.49, z: -rZ, front: false },
    { x: width * 0.49, z: -rZ, front: false },
  ];
  for (const o of offsets) {
    const pivot = new THREE.Group();
    pivot.position.set(o.x, wRad, o.z);
    // Stationary upright brake rotor & painted caliper inside wheel rim
    const rotor = new THREE.Mesh(rotorGeo, rotorMat);
    const caliper = new THREE.Mesh(calGeo, caliperMat);
    caliper.position.set(o.x > 0 ? 0.02 : -0.02, 0.04, wRad * 0.34);
    pivot.add(rotor, caliper);

    const wheel = new THREE.Mesh(wheelGeo, tireMat);
    wheel.castShadow = true;
    if (!options.isCoupe) {
      const ww = new THREE.Mesh(wwGeo, whitewallMat);
      wheel.add(ww);
    }
    const barrel = new THREE.Mesh(rimGeo, darkIronMat);
    const hub = new THREE.Mesh(hubGeo, alloyMat);
    wheel.add(barrel, hub);
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, alloyMat);
      spoke.rotation.x = (s * Math.PI) / 5;
      wheel.add(spoke);
    }
    pivot.add(wheel);
    group.add(pivot);
    wheels.push(wheel);
    if (o.front) frontWheelPivots.push(pivot);
  }

  // ---------- 7. Role Liveries (Taxi Checker, Police LED Lightbar) ----------
  if (options.isTaxi) {
    const checkMat = new THREE.MeshStandardMaterial({ color: 0x111214, roughness: 0.4 });
    for (const sx of [-halfW * 0.94, halfW * 0.94]) {
      for (let i = 0; i < 6; i++) {
        const sq = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.1, 0.18), checkMat);
        sq.position.set(sx, 0.72 + (i % 2 === 0 ? 0.05 : -0.05), -0.82 + i * 0.31);
        chassisGroup.add(sq);
      }
    }
    const signBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.06, 0.3), darkIronMat);
    signBase.position.set(0, 1.59, 0.12);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.22, 0.26),
      new THREE.MeshStandardMaterial({ color: 0xf5c429, emissive: 0xe6a817, emissiveIntensity: 1.9 })
    );
    sign.position.set(0, 1.71, 0.12);
    chassisGroup.add(signBase, sign);
  }

  let lightBarRed: THREE.Mesh | undefined;
  let lightBarBlue: THREE.Mesh | undefined;
  let lightBarGlow: THREE.PointLight | undefined;
  if (options.isPolice) {
    const barFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.075, 0.3), darkIronMat);
    barFrame.position.set(0, 1.61, 0.15);
    chassisGroup.add(barFrame);
    const redMat = new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff1a1a, emissiveIntensity: 3.4, roughness: 0.14 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x2b6bff, emissive: 0x1a4dff, emissiveIntensity: 3.4, roughness: 0.14 });
    lightBarRed = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.22), redMat);
    lightBarRed.position.set(-0.31, 1.7, 0.15);
    lightBarBlue = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.22), blueMat);
    lightBarBlue.position.set(0.31, 1.7, 0.15);
    lightBarGlow = new THREE.PointLight(0x3366ff, 22, 24, 1.5);
    lightBarGlow.position.set(0, 2.08, 0.15);
    chassisGroup.add(lightBarRed, lightBarBlue, lightBarGlow);
  }

  return {
    group,
    chassisGroup,
    wheels,
    frontWheelPivots,
    brakeLightMat,
    reverseLightMat,
    exhaustFlames,
    exhaustGlow,
    headlightCones,
    lightBarRed,
    lightBarBlue,
    lightBarGlow,
    paintUniforms,
  };
}

export function createStreetLampModel(): { group: THREE.Group; bulbMat: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x181b20, roughness: 0.44, metalness: 0.84 });

  // Octagonal cast-iron pedestal + fluted shaft
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 0.42, 8), poleMat);
  plinth.position.y = 0.21;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 0.65, 8), poleMat);
  collar.position.y = 0.72;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.105, 4.65, 10), poleMat);
  shaft.position.y = 3.35;
  shaft.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 12), poleMat);
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = 4.9;
  group.add(plinth, collar, shaft, ring);

  // Curved gooseneck scroll bracket arm
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.08, 0.08), poleMat);
  arm.position.set(0.5, 5.55, 0);
  const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 6, 14, Math.PI), poleMat);
  scroll.position.set(0.28, 5.3, 0);
  group.add(arm, scroll);

  // Hexagonal lantern hood + glowing glass bulb
  const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.22, 6), poleMat);
  hood.position.set(0.95, 5.52, 0);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff3cc,
    emissive: 0xffcf70,
    emissiveIntensity: 3.0,
    roughness: 0.14,
  });
  const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.28, 8), bulbMat);
  bulb.position.set(0.95, 5.32, 0);
  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 6), poleMat);
  finial.rotation.x = Math.PI;
  finial.position.set(0.95, 5.12, 0);
  group.add(hood, bulb, finial);

  // Soft radial tungsten halo glow (replaces harsh triangular cone geometry)
  const hc = document.createElement('canvas');
  hc.width = 128;
  hc.height = 128;
  const hctx = hc.getContext('2d')!;
  const hg = hctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  hg.addColorStop(0.0, 'rgba(255, 240, 200, 0.85)');
  hg.addColorStop(0.25, 'rgba(255, 198, 108, 0.35)');
  hg.addColorStop(0.65, 'rgba(255, 150, 56, 0.08)');
  hg.addColorStop(1.0, 'rgba(255, 120, 32, 0.0)');
  hctx.fillStyle = hg;
  hctx.fillRect(0, 0, 128, 128);
  const hTex = new THREE.CanvasTexture(hc);
  hTex.colorSpace = THREE.SRGBColorSpace;
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: hTex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  halo.scale.set(2.8, 2.8, 1);
  halo.position.set(0.95, 5.32, 0);
  group.add(halo);

  return { group, bulbMat };
}

export function createTrafficSignalGantry(): {
  group: THREE.Group;
  nsRed: THREE.MeshBasicMaterial;
  nsYellow: THREE.MeshBasicMaterial;
  nsGreen: THREE.MeshBasicMaterial;
  ewRed: THREE.MeshBasicMaterial;
  ewYellow: THREE.MeshBasicMaterial;
  ewGreen: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1e2126, roughness: 0.48, metalness: 0.8 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.55, 8), poleMat);
  base.position.y = 0.275;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.135, 6.2, 10), poleMat);
  pole.position.y = 3.1;
  group.add(base, pole);

  const housingMat = new THREE.MeshStandardMaterial({ color: 0x262920, roughness: 0.52, metalness: 0.55 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.4, 0.52), housingMat);
  box.position.set(0, 5.65, 0);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.22, 4), housingMat);
  cap.rotation.y = Math.PI * 0.25;
  cap.position.set(0, 6.45, 0);
  group.add(box, cap);

  const makeMat = (c: number) => new THREE.MeshBasicMaterial({ color: c });
  const nsRed = makeMat(0xef4444);
  const nsYellow = makeMat(0x3a2e10);
  const nsGreen = makeMat(0x10b981);
  const ewRed = makeMat(0xef4444);
  const ewYellow = makeMat(0x3a2e10);
  const ewGreen = makeMat(0x10b981);

  const lensGeo = new THREE.CircleGeometry(0.125, 12);
  const visorGeo = new THREE.CylinderGeometry(0.135, 0.135, 0.14, 10, 1, true, Math.PI * 0.5, Math.PI);
  visorGeo.rotateX(Math.PI * 0.5);

  const addStack = (rotY: number, zOff: number, xOff: number, r: THREE.MeshBasicMaterial, y: THREE.MeshBasicMaterial, g: THREE.MeshBasicMaterial) => {
    for (const [py, mat] of [[6.0, r], [5.65, y], [5.3, g]] as [number, THREE.MeshBasicMaterial][]) {
      const l = new THREE.Mesh(lensGeo, mat);
      l.position.set(xOff, py, zOff); l.rotation.y = rotY;
      const v = new THREE.Mesh(visorGeo, housingMat);
      v.position.set(xOff, py + 0.02, zOff); v.rotation.y = rotY;
      group.add(l, v);
    }
  };
  addStack(0, 0.27, 0, nsRed, nsYellow, nsGreen);
  addStack(Math.PI, -0.27, 0, nsRed, nsYellow, nsGreen);
  addStack(Math.PI * 0.5, 0, 0.27, ewRed, ewYellow, ewGreen);
  addStack(-Math.PI * 0.5, 0, -0.27, ewRed, ewYellow, ewGreen);

  return { group, nsRed, nsYellow, nsGreen, ewRed, ewYellow, ewGreen };
}

export function createPropModel(
  id: 'dumpster' | 'hydrant' | 'newsstand' | 'crate' | 'watertower',
  size: [number, number, number],
  color: number
): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.68, metalness: id === 'hydrant' ? 0.62 : 0.18 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.48, metalness: 0.82 });

  if (id === 'hydrant') {
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.08, 12), ironMat);
    flange.position.y = 0.04;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.16, 0.62, 12), mat);
    body.position.y = 0.36; body.castShadow = true;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.06, 12), mat);
    rim.position.y = 0.66;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 8), mat);
    cap.position.y = 0.7;
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 5), ironMat);
    nut.position.y = 0.85;
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.058, 0.4, 10),
      new THREE.MeshStandardMaterial({ color: 0xbcb8ad, roughness: 0.3, metalness: 0.84 })
    );
    nozzle.rotation.z = Math.PI * 0.5; nozzle.position.y = 0.5;
    const frontNoz = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: 0xbcb8ad, roughness: 0.3, metalness: 0.84 })
    );
    frontNoz.rotation.x = Math.PI * 0.5; frontNoz.position.set(0, 0.42, 0.14);
    group.add(flange, body, rim, cap, nut, nozzle, frontNoz);
    group.add(createContactShadowPlane(0.75, 0.75, 0.5));
  } else if (id === 'watertower') {
    for (const [lx, lz] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.6, 0.15), ironMat);
      leg.position.set(lx, 0.8, lz); group.add(leg);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 2.25, 18), mat);
    tank.position.y = 2.65; tank.castShadow = true; group.add(tank);
    // Steel tension hoops around cedar water tank
    for (const hy of [1.85, 2.35, 2.85, 3.35]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.032, 6, 20), ironMat);
      hoop.rotation.x = Math.PI * 0.5;
      hoop.position.y = hy;
      group.add(hoop);
    }
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.36, 1.05, 18), new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.84 }));
    roof.position.y = 4.28; group.add(roof);
  } else if (id === 'dumpster') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1] * 0.82, size[2]), mat);
    body.position.y = size[1] * 0.48; body.castShadow = true; group.add(body);
    // Corrugated steel side ribs + upper rim
    const rim = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 0.08, 0.09, size[2] + 0.08), ironMat);
    rim.position.y = size[1] * 0.88; group.add(rim);
    for (const rx of [-size[0] * 0.3, 0, size[0] * 0.3]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.06, size[1] * 0.72, size[2] + 0.05), ironMat);
      rib.position.set(rx, size[1] * 0.48, 0);
      group.add(rib);
    }
    const lidMat = new THREE.MeshStandardMaterial({ color: 0x16181b, roughness: 0.48, metalness: 0.5 });
    for (const sx of [-size[0] * 0.25, size[0] * 0.25]) {
      const lid = new THREE.Mesh(new THREE.BoxGeometry(size[0] * 0.48, 0.08, size[2] + 0.08), lidMat);
      lid.position.set(sx, size[1] * 0.96, 0);
      lid.rotation.x = sx < 0 ? 0.06 : 0;
      group.add(lid);
    }
    // 4 caster wheels
    for (const cx of [-size[0] * 0.4, size[0] * 0.4]) {
      for (const cz of [-size[2] * 0.38, size[2] * 0.38]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.08, 8), ironMat);
        w.rotation.z = Math.PI * 0.5;
        w.position.set(cx, 0.08, cz);
        group.add(w);
      }
    }
    group.add(createContactShadowPlane(size[0] * 1.35, size[2] * 1.35, 0.55));
  } else if (id === 'newsstand') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
    base.position.y = size[1] * 0.5; base.castShadow = true; group.add(base);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 0.16, 0.08, 0.36), ironMat);
    shelf.position.set(0, size[1] * 0.48, size[2] * 0.5 + 0.16);
    group.add(shelf);
    // Stacked newspaper bundles on counter
    const paperMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.9 });
    for (const px of [-0.45, 0, 0.45]) {
      const stack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.26), paperMat);
      stack.position.set(px, size[1] * 0.48 + 0.13, size[2] * 0.5 + 0.15);
      group.add(stack);
    }
    const awning = new THREE.Mesh(new THREE.BoxGeometry(size[0] + 0.4, 0.12, size[2] + 0.72), new THREE.MeshStandardMaterial({ color: 0x8f2419, roughness: 0.76 }));
    awning.position.set(0, size[1] + 0.06, 0.18); awning.rotation.x = 0.22; group.add(awning);
    group.add(createContactShadowPlane(size[0] * 1.35, size[2] * 1.45, 0.55));
  } else {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
    crate.position.y = size[1] * 0.5; crate.castShadow = true; group.add(crate);
    // Iron corner bands & diagonal bracing
    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(size[0] + 0.02, size[1] + 0.02, size[2] + 0.02)),
      new THREE.LineBasicMaterial({ color: 0x221d17 })
    );
    frame.position.y = size[1] * 0.5;
    group.add(frame);
    group.add(createContactShadowPlane(size[0] * 1.3, size[2] * 1.3, 0.48));
  }
  return group;
}

export function createBenchModel(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x523420, roughness: 0.74, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x16181d, roughness: 0.48, metalness: 0.85 });
  for (let i = 0; i < 3; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.05, 0.14), woodMat);
    slat.position.set(0, 0.46, -0.14 + i * 0.16);
    slat.castShadow = true;
    g.add(slat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.11, 0.05), woodMat);
    back.position.set(0, 0.64 + i * 0.14, -0.26);
    g.add(back);
  }
  for (const sx of [-0.72, 0.72]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.52, 0.52), ironMat);
    leg.position.set(sx, 0.26, -0.02);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.08), ironMat);
    arm.position.set(sx, 0.68, -0.25);
    g.add(leg, arm);
  }
  g.add(createContactShadowPlane(1.9, 0.9, 0.46));
  return g;
}

export function createTrashBinModel(): THREE.Group {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x20252b, roughness: 0.55, metalness: 0.78 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.72, 12), ironMat);
  body.position.y = 0.36;
  body.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 6, 14), ironMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.72;
  g.add(body, rim, createContactShadowPlane(0.68, 0.68, 0.42));
  return g;
}

export function createPhoneBoothModel(): THREE.Group {
  const g = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x1d262b, roughness: 0.42, metalness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xffe4a8, emissive: 0xffc766, emissiveIntensity: 0.65, roughness: 0.14 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.25, 0.95), metalMat);
  base.position.y = 1.125;
  base.castShadow = true;
  const pane = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.48, 0.98), glassMat);
  pane.position.y = 1.32;
  const paneSide = new THREE.Mesh(new THREE.BoxGeometry(0.98, 1.48, 0.82), glassMat);
  paneSide.position.y = 1.32;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.18, 1.06), metalMat);
  roof.position.y = 2.3;
  g.add(base, pane, paneSide, roof, createContactShadowPlane(1.3, 1.3, 0.55));
  return g;
}

export function createManholeCoverModel(): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(0.46, 0.46, 0.025, 16),
    new THREE.MeshStandardMaterial({ color: 0x26282e, roughness: 0.46, metalness: 0.82, polygonOffset: true, polygonOffsetFactor: -1 })
  );
  return m;
}

