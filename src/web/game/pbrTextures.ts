// Procedural Wet-Noir PBR Texture Suite & Neon-Night IBL Environment Map
// Generates paired albedo (sRGB), Sobel-derived tangent-space normal maps (linear),
// roughness maps (linear), and emissive shopfront/window maps directly on Canvas2D.
// Zero external 404 assets.

import * as THREE from 'three';

function seededRand(seed: number): () => number {
  let s = (seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/**
 * Converts a grayscale height canvas (0..255) into a seamless tangent-space normal map.
 */
function heightCanvasToNormalTexture(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);
  const d = dst.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % w) + w) % w;
    const wy = ((y % h) + h) % h;
    return src[(wy * w + wx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      d[idx] = Math.round(((-dx * invLen) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy * invLen) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((dz * invLen) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  oCtx.putImageData(dst, 0, 0);

  const tex = new THREE.CanvasTexture(outCanvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Bakes a dramatic golden-dusk & lantern-lit crime-drama environment map via PMREMGenerator.
 * Delivers rich warm amber rim reflections across brass, wet cobblestone, gunmetal,
 * clearcoat lacquer, and leather while retaining deep cool slate sky fill in shadows.
 */
export function createNeonNightEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1f1916);

  // Overcast golden-slate dusk sky dome
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(28, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x2a2936, side: THREE.BackSide })
  );
  envScene.add(sky);

  // Warm sunset horizon band encircling the scene
  const horizonGlow = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 24, 6.5, 24, 1, true),
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.25, 0.58),
      side: THREE.BackSide,
      transparent: true,
      opacity: 0.72,
    })
  );
  horizonGlow.position.y = 2.0;
  envScene.add(horizonGlow);

  // Warm damp stone bounce floor
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshBasicMaterial({ color: 0x1a130e })
  );
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.y = -4;
  envScene.add(floor);

  // Low golden sun disc for crisp rim-lighting & clearcoat specular streaks
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 2.9, 1.15) })
  );
  sunDisc.position.set(16, 7.5, -18);
  envScene.add(sunDisc);

  // Warm tungsten lantern strips lining both sides of the street
  const amberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.35, 0.92) });
  for (let i = -3; i <= 3; i++) {
    const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 2.4), amberMat);
    stripL.position.set(-10, 5.2, i * 6.5);
    envScene.add(stripL);
    const stripR = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.55, 2.4), amberMat);
    stripR.position.set(10, 5.2, i * 6.5);
    envScene.add(stripR);
  }

  // Subtle crimson/cyan city glow accents for wet-puddle contrast
  const neonStrips: { pos: [number, number, number]; size: [number, number, number]; color: [number, number, number] }[] = [
    { pos: [-9, 8.5, -17], size: [8, 2.6, 0.5], color: [3.6, 0.75, 0.42] },
    { pos: [10, 8.2, -14], size: [6.5, 2.4, 0.5], color: [0.65, 1.85, 2.9] },
    { pos: [-16, 6.2, 2], size: [0.5, 2.4, 9], color: [3.8, 2.2, 0.72] },
    { pos: [16, 6.5, 4], size: [0.5, 2.6, 8], color: [3.2, 1.05, 0.65] },
  ];
  for (const ns of neonStrips) {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(ns.size[0], ns.size[1], ns.size[2]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(ns.color[0], ns.color[1], ns.color[2]) })
    );
    m.position.set(ns.pos[0], ns.pos[1], ns.pos[2]);
    envScene.add(m);
  }

  // Overhead cool twilight zenith break for warm-vs-cool contrast
  const zenith = new THREE.Mesh(
    new THREE.PlaneGeometry(22, 22),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 1.2, 2.0), side: THREE.DoubleSide })
  );
  zenith.rotation.x = Math.PI * 0.5;
  zenith.position.set(-3, 18, 4);
  envScene.add(zenith);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromScene(envScene, 0.032);
  pmrem.dispose();

  envScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  });

  return rt.texture;
}

export interface PbrSurfaceSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates weathered oak wood-plank PBR maps for interiors, barrels, crates, and workbench tops.
 */
export function createWoodPlankPbr(
  baseHex = '#593722',
  maxAnisotropy = 4,
  repeatX = 2,
  repeatY = 2
): PbrSurfaceSet {
  const size = 256;
  const cCanvas = document.createElement('canvas'); cCanvas.width = size; cCanvas.height = size;
  const c = cCanvas.getContext('2d')!;
  const rCanvas = document.createElement('canvas'); rCanvas.width = size; rCanvas.height = size;
  const r = rCanvas.getContext('2d')!;
  const hCanvas = document.createElement('canvas'); hCanvas.width = size; hCanvas.height = size;
  const h = hCanvas.getContext('2d')!;

  c.fillStyle = baseHex; c.fillRect(0, 0, size, size);
  r.fillStyle = 'rgb(168,168,168)'; r.fillRect(0, 0, size, size);
  h.fillStyle = 'rgb(148,148,148)'; h.fillRect(0, 0, size, size);

  const rand = seededRand(9021);
  const planks = 6;
  const plankH = size / planks;
  for (let p = 0; p < planks; p++) {
    const py = p * plankH;
    const tone = (rand() - 0.5) * 32;
    c.fillStyle = tone > 0 ? `rgba(255,215,165,${tone / 255})` : `rgba(12,6,3,${-tone / 255})`;
    c.fillRect(0, py, size, plankH);

    // Fine wood-grain streaks
    for (let s = 0; s < 26; s++) {
      const sy = py + rand() * plankH;
      c.fillStyle = rand() > 0.5 ? 'rgba(20,10,5,0.22)' : 'rgba(255,210,150,0.08)';
      c.fillRect(0, sy, size, 1 + rand() * 1.5);
      h.fillStyle = rand() > 0.5 ? 'rgb(122,122,122)' : 'rgb(166,166,166)';
      h.fillRect(0, sy, size, 1.5);
    }

    // Recessed plank seam
    c.fillStyle = 'rgba(10,6,4,0.78)';
    c.fillRect(0, py, size, 2.2);
    h.fillStyle = 'rgb(30,30,30)';
    h.fillRect(0, py, size, 2.6);
    r.fillStyle = 'rgb(220,220,220)';
    r.fillRect(0, py, size, 2.5);
  }

  // Soft worn polish streaks
  for (let i = 0; i < 8; i++) {
    const gx = rand() * size;
    const gy = rand() * size;
    const rg = r.createRadialGradient(gx, gy, 2, gx, gy, 42);
    rg.addColorStop(0, 'rgba(72,72,72,0.55)');
    rg.addColorStop(1, 'rgba(168,168,168,0)');
    r.fillStyle = rg;
    r.beginPath(); r.arc(gx, gy, 42, 0, Math.PI * 2); r.fill();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY); map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY); roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 2.0, maxAnisotropy, repeatX, repeatY);
  return { map, normalMap, roughnessMap };
}

/**
 * Generates deeply sculpted warm-slate & dusty sandstone cobblestone PBR maps
 * inspired by old-world courtyards with damp puddles catching amber lantern light.
 */
export function createCobblestonePbr(
  maxAnisotropy: number,
  repeatX = 4,
  repeatY = 16
): PbrSurfaceSet {
  const size = 512;
  const cCanvas = document.createElement('canvas'); cCanvas.width = size; cCanvas.height = size;
  const c = cCanvas.getContext('2d')!;
  const rCanvas = document.createElement('canvas'); rCanvas.width = size; rCanvas.height = size;
  const r = rCanvas.getContext('2d')!;
  const hCanvas = document.createElement('canvas'); hCanvas.width = size; hCanvas.height = size;
  const h = hCanvas.getContext('2d')!;

  // Dark damp sandy mortar bed
  c.fillStyle = '#2b241d'; c.fillRect(0, 0, size, size);
  r.fillStyle = 'rgb(215,215,215)'; r.fillRect(0, 0, size, size);
  h.fillStyle = 'rgb(36,36,36)'; h.fillRect(0, 0, size, size);

  const rand = seededRand(1932);
  const rows = 14;
  const rowH = size / rows;
  for (let ry = 0; ry < rows; ry++) {
    const y = ry * rowH;
    const cols = 8;
    const colW = size / cols;
    const off = (ry % 2) * (colW * 0.5);
    for (let cx = -1; cx <= cols; cx++) {
      const x = cx * colW + off + 3;
      const w = colW - 6;
      const bh = rowH - 5.5;
      const warm = rand();
      const baseR = 64 + Math.floor(warm * 34);
      const baseG = 56 + Math.floor(warm * 26);
      const baseB = 48 + Math.floor(warm * 18);
      c.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
      c.fillRect(x, y + 3, w, bh);
      // Slight rounded stone crown highlight
      c.fillStyle = 'rgba(255,232,198,0.12)';
      c.fillRect(x + 2, y + 4, w - 4, bh * 0.35);
      // Roughness per stone (some slightly worn/slicker)
      const rv = 88 + Math.floor(rand() * 80);
      r.fillStyle = `rgb(${rv},${rv},${rv})`;
      r.fillRect(x, y + 3, w, bh);
      // Strong raised height cushion per cobblestone
      const hv = 165 + Math.floor(rand() * 65);
      h.fillStyle = `rgb(${hv},${hv},${hv})`;
      h.fillRect(x + 1, y + 4, w - 2, bh - 2);
    }
  }

  // Subtle dusty sandstone drift patches
  for (let i = 0; i < 16; i++) {
    const dx = rand() * size;
    const dy = rand() * size;
    const rad = 28 + rand() * 64;
    const dg = c.createRadialGradient(dx, dy, 2, dx, dy, rad);
    dg.addColorStop(0, 'rgba(136,104,70,0.22)');
    dg.addColorStop(1, 'rgba(136,104,70,0)');
    c.fillStyle = dg;
    c.beginPath(); c.arc(dx, dy, rad, 0, Math.PI * 2); c.fill();
  }

  // Glossy rain puddles reflecting amber lanterns & neon sky
  for (let i = 0; i < 18; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 24 + rand() * 68;
    const rg = r.createRadialGradient(px, py, 3, px, py, rad);
    rg.addColorStop(0, 'rgba(14,14,14,0.96)');
    rg.addColorStop(0.6, 'rgba(30,30,30,0.75)');
    rg.addColorStop(1, 'rgba(180,180,180,0)');
    r.fillStyle = rg;
    r.beginPath(); r.arc(px, py, rad, 0, Math.PI * 2); r.fill();

    const cg = c.createRadialGradient(px, py, 2, px, py, rad);
    cg.addColorStop(0, 'rgba(18,15,12,0.52)');
    cg.addColorStop(1, 'rgba(18,15,12,0)');
    c.fillStyle = cg;
    c.beginPath(); c.arc(px, py, rad, 0, Math.PI * 2); c.fill();

    const hg = h.createRadialGradient(px, py, 4, px, py, rad);
    hg.addColorStop(0, 'rgba(128,128,128,0.9)');
    hg.addColorStop(1, 'rgba(128,128,128,0)');
    h.fillStyle = hg;
    h.beginPath(); h.arc(px, py, rad, 0, Math.PI * 2); h.fill();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY); map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY); roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 2.8, maxAnisotropy, repeatX, repeatY);
  return { map, normalMap, roughnessMap };
}

export function createWetAsphaltPbr(maxAnisotropy: number, repeatX = 3, repeatY = 12): PbrSurfaceSet {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const c = cCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const r = rCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const h = hCanvas.getContext('2d')!;

  c.fillStyle = '#181b21';
  c.fillRect(0, 0, size, size);
  r.fillStyle = 'rgb(162,162,162)';
  r.fillRect(0, 0, size, size);
  h.fillStyle = 'rgb(128,128,128)';
  h.fillRect(0, 0, size, size);

  const rand = seededRand(4242);

  // Fine aggregate asphalt grit across albedo + height
  for (let i = 0; i < 9500; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const v = 18 + Math.floor(rand() * 28);
    c.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    c.fillRect(px, py, 2, 2);

    const hv = 85 + Math.floor(rand() * 90);
    h.fillStyle = `rgb(${hv},${hv},${hv})`;
    h.fillRect(px, py, 2, 2);
  }

  // Tar patches & meandering pavement cracks
  c.strokeStyle = 'rgba(6,8,12,0.75)';
  h.strokeStyle = 'rgb(30,30,30)';
  r.strokeStyle = 'rgb(42,42,42)';
  for (let ci = 0; ci < 9; ci++) {
    let cx = rand() * size;
    let cy = rand() * size;
    c.lineWidth = 1.6;
    h.lineWidth = 2.4;
    r.lineWidth = 2.8;
    c.beginPath(); h.beginPath(); r.beginPath();
    c.moveTo(cx, cy); h.moveTo(cx, cy); r.moveTo(cx, cy);
    for (let s = 0; s < 10; s++) {
      cx += (rand() - 0.5) * 48;
      cy += (rand() - 0.5) * 48;
      c.lineTo(cx, cy); h.lineTo(cx, cy); r.lineTo(cx, cy);
    }
    c.stroke(); h.stroke(); r.stroke();
  }

  // Worn tire tracks with damp sheen
  c.fillStyle = 'rgba(10,12,16,0.34)';
  c.fillRect(size * 0.18, 0, size * 0.15, size);
  c.fillRect(size * 0.67, 0, size * 0.15, size);
  r.fillStyle = 'rgba(68,68,68,0.55)';
  r.fillRect(size * 0.18, 0, size * 0.15, size);
  r.fillRect(size * 0.67, 0, size * 0.15, size);

  // Mirror-slick rain puddles (flattened normal, very low roughness, subtle dark albedo)
  for (let i = 0; i < 24; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 28 + rand() * 76;
    const rx = rad * (0.7 + rand() * 0.65);
    const ry = rad * (0.55 + rand() * 0.65);
    const rot = rand() * Math.PI;

    const cg = c.createRadialGradient(px, py, 2, px, py, rad);
    cg.addColorStop(0, 'rgba(8,10,15,0.72)');
    cg.addColorStop(0.68, 'rgba(12,15,22,0.38)');
    cg.addColorStop(1, 'rgba(12,15,22,0)');
    c.fillStyle = cg;
    c.beginPath(); c.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2); c.fill();

    const rg = r.createRadialGradient(px, py, 4, px, py, rad);
    rg.addColorStop(0, 'rgba(12,12,12,0.98)');
    rg.addColorStop(0.62, 'rgba(26,26,26,0.82)');
    rg.addColorStop(1, 'rgba(162,162,162,0)');
    r.fillStyle = rg;
    r.beginPath(); r.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2); r.fill();

    // Water surface levels out height bump inside puddles
    const hg = h.createRadialGradient(px, py, 4, px, py, rad);
    hg.addColorStop(0, 'rgba(128,128,128,0.96)');
    hg.addColorStop(1, 'rgba(128,128,128,0)');
    h.fillStyle = hg;
    h.beginPath(); h.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2); h.fill();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 1.85, maxAnisotropy, repeatX, repeatY);
  return { map, normalMap, roughnessMap };
}

export function createWetSidewalkPbr(maxAnisotropy: number, repeatX = 1, repeatY = 20): PbrSurfaceSet {
  const size = 256;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size; cCanvas.height = size;
  const c = cCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size; rCanvas.height = size;
  const r = rCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size; hCanvas.height = size;
  const h = hCanvas.getContext('2d')!;

  c.fillStyle = '#47464a'; c.fillRect(0, 0, size, size);
  r.fillStyle = 'rgb(142,142,142)'; r.fillRect(0, 0, size, size);
  h.fillStyle = 'rgb(145,145,145)'; h.fillRect(0, 0, size, size);

  const rand = seededRand(888);
  for (let i = 0; i < 2200; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const v = 56 + Math.floor(rand() * 34);
    c.fillStyle = `rgb(${v},${v},${v + 3})`;
    c.fillRect(px, py, 2, 2);

    const hv = 115 + Math.floor(rand() * 55);
    h.fillStyle = `rgb(${hv},${hv},${hv})`;
    h.fillRect(px, py, 2, 2);
  }

  // Individual slab tone variations
  for (let gy = 0; gy < 4; gy++) {
    for (let gx = 0; gx < 4; gx++) {
      const tint = (rand() - 0.5) * 18;
      c.fillStyle = tint > 0 ? `rgba(255,250,240,${tint / 255})` : `rgba(0,0,10,${-tint / 255})`;
      c.fillRect(gx * 64, gy * 64, 64, 64);
    }
  }

  // Damp sheen puddles along granite slabs
  for (let i = 0; i < 10; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 22 + rand() * 44;
    const rg = r.createRadialGradient(px, py, 2, px, py, rad);
    rg.addColorStop(0, 'rgba(28,28,28,0.92)');
    rg.addColorStop(1, 'rgba(142,142,142,0)');
    r.fillStyle = rg;
    r.beginPath(); r.arc(px, py, rad, 0, Math.PI * 2); r.fill();
  }

  // Recessed slab expansion joints
  c.strokeStyle = 'rgba(14,14,18,0.72)';
  c.lineWidth = 2.5;
  h.strokeStyle = 'rgb(28,28,28)';
  h.lineWidth = 3.5;
  for (let g = 0; g <= size; g += 64) {
    c.beginPath(); c.moveTo(g, 0); c.lineTo(g, size); c.stroke();
    c.beginPath(); c.moveTo(0, g); c.lineTo(size, g); c.stroke();
    h.beginPath(); h.moveTo(g, 0); h.lineTo(g, size); h.stroke();
    h.beginPath(); h.moveTo(0, g); h.lineTo(size, g); h.stroke();
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY); map.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = THREE.RepeatWrapping; roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY); roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 2.1, maxAnisotropy, repeatX, repeatY);
  return { map, normalMap, roughnessMap };
}

export interface BuildingFacadePbr extends PbrSurfaceSet {
  emissiveMap: THREE.CanvasTexture;
}

export function createBuildingFacadePbr(
  baseColor: string,
  floors: number,
  bays: number,
  seed: number,
  maxAnisotropy: number
): BuildingFacadePbr {
  const size = 512;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size; cCanvas.height = size;
  const c = cCanvas.getContext('2d')!;

  const eCanvas = document.createElement('canvas');
  eCanvas.width = size; eCanvas.height = size;
  const e = eCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size; rCanvas.height = size;
  const r = rCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size; hCanvas.height = size;
  const h = hCanvas.getContext('2d')!;

  c.fillStyle = baseColor; c.fillRect(0, 0, size, size);
  e.fillStyle = '#000000'; e.fillRect(0, 0, size, size);
  r.fillStyle = 'rgb(198,198,198)'; r.fillRect(0, 0, size, size); // matte weathered brick
  h.fillStyle = 'rgb(172,172,172)'; h.fillRect(0, 0, size, size); // raised brick face

  const rand = seededRand(seed);

  // Authentic running-bond weathered brick courses with recessed mortar height
  const brickH = 8;
  const brickW = 18;
  for (let row = 0; row < size / brickH; row++) {
    const y = row * brickH;
    const offset = (row % 2) * (brickW * 0.5);
    // Horizontal mortar joint
    c.fillStyle = 'rgba(18,16,16,0.34)';
    c.fillRect(0, y, size, 1.5);
    h.fillStyle = 'rgb(52,52,52)';
    h.fillRect(0, y, size, 2);

    for (let x = -offset; x < size; x += brickW) {
      // Subtle per-brick weathering tone
      const shade = rand();
      if (shade > 0.68) {
        c.fillStyle = 'rgba(255,220,185,0.08)';
        c.fillRect(x + 1, y + 1.5, brickW - 2, brickH - 2);
      } else if (shade < 0.25) {
        c.fillStyle = 'rgba(0,0,0,0.16)';
        c.fillRect(x + 1, y + 1.5, brickW - 2, brickH - 2);
      }
      // Vertical mortar joint
      c.fillStyle = 'rgba(16,14,14,0.3)';
      c.fillRect(x, y, 1.4, brickH);
      h.fillStyle = 'rgb(56,56,56)';
      h.fillRect(x, y, 1.8, brickH);
    }
  }

  // Soot darkening near roof parapet + wet splash zone near street level
  const topGrime = c.createLinearGradient(0, 0, 0, 74);
  topGrime.addColorStop(0, 'rgba(6,7,10,0.62)');
  topGrime.addColorStop(1, 'rgba(6,7,10,0)');
  c.fillStyle = topGrime;
  c.fillRect(0, 0, size, 74);

  const wetBase = r.createLinearGradient(0, size - 110, 0, size);
  wetBase.addColorStop(0, 'rgba(72,72,72,0)');
  wetBase.addColorStop(1, 'rgba(42,42,42,0.88)');
  r.fillStyle = wetBase;
  r.fillRect(0, size - 110, size, 110);

  // Vertical rain-streak stains across brick
  for (let i = 0; i < 32; i++) {
    const sx = rand() * size;
    const sw = 2 + rand() * 8;
    const sh = 40 + rand() * 140;
    const sg = c.createLinearGradient(sx, 0, sx, sh);
    sg.addColorStop(0, 'rgba(6,8,12,0.28)');
    sg.addColorStop(1, 'rgba(6,8,12,0)');
    c.fillStyle = sg;
    c.fillRect(sx, 0, sw, sh);

    r.fillStyle = 'rgba(65,65,65,0.45)';
    r.fillRect(sx, 0, sw, sh);
  }

  // Dressed limestone ground-floor base plinth & cornice bands
  c.fillStyle = '#25262b';
  c.fillRect(0, size - 68, size, 68);
  h.fillStyle = 'rgb(205,205,205)';
  h.fillRect(0, size - 72, size, 6);
  c.fillStyle = 'rgba(208,196,174,0.45)';
  c.fillRect(0, 0, size, 12);
  c.fillRect(0, size - 74, size, 6);

  // Warm lit ground-floor shopfronts with reflective plate glass
  const shopCount = Math.max(2, Math.floor(bays * 0.65));
  const shopW = size / shopCount;
  for (let s = 0; s < shopCount; s++) {
    const sx = s * shopW + 10;
    const sw = shopW - 20;
    const sy = size - 54;
    const sh = 44;
    const warm = rand() > 0.22;
    c.fillStyle = warm ? '#e8bd72' : '#182433';
    c.fillRect(sx, sy, sw, sh);
    c.strokeStyle = 'rgba(10,10,14,0.85)';
    c.lineWidth = 3;
    c.strokeRect(sx, sy, sw, sh);
    // Low roughness on shopfront glass
    r.fillStyle = 'rgb(18,18,18)';
    r.fillRect(sx, sy, sw, sh);
    // Recessed window glass depth
    h.fillStyle = 'rgb(20,20,20)';
    h.fillRect(sx, sy, sw, sh);
    if (warm) {
      const wg = e.createLinearGradient(sx, sy, sx, sy + sh);
      wg.addColorStop(0, '#ffd988');
      wg.addColorStop(1, '#cf7d2a');
      e.fillStyle = wg;
      e.fillRect(sx + 2, sy + 2, sw - 4, sh - 4);
    }
  }

  // Upper floor recessed tenement windows with stone lintels, sills & blinds
  const cellW = size / bays;
  const cellH = (size - 86) / floors;
  for (let fy = 0; fy < floors; fy++) {
    for (let fx = 0; fx < bays; fx++) {
      const lit = rand() > 0.54;
      const coolNeon = lit && rand() > 0.82;
      const wx = fx * cellW + cellW * 0.22;
      const wy = fy * cellH + cellH * 0.16 + 12;
      const ww = cellW * 0.56;
      const wh = cellH * 0.6;

      // Stone lintel & sill in albedo + raised height
      c.fillStyle = 'rgba(195,186,168,0.34)';
      c.fillRect(wx - 4, wy - 6, ww + 8, 6);
      c.fillRect(wx - 5, wy + wh, ww + 10, 6);
      h.fillStyle = 'rgb(245,245,245)';
      h.fillRect(wx - 4, wy - 6, ww + 8, 6);
      h.fillRect(wx - 5, wy + wh, ww + 10, 6);

      // Deep recessed glass cavity
      h.fillStyle = 'rgb(16,16,16)';
      h.fillRect(wx, wy, ww, wh);
      r.fillStyle = 'rgb(16,16,16)';
      r.fillRect(wx, wy, ww, wh);

      if (lit) {
        const wg = c.createLinearGradient(wx, wy, wx, wy + wh);
        if (coolNeon) {
          wg.addColorStop(0, '#9bd6ff');
          wg.addColorStop(1, '#316a99');
        } else {
          wg.addColorStop(0, '#ffe39c');
          wg.addColorStop(1, '#b87628');
        }
        c.fillStyle = wg;
        c.fillRect(wx, wy, ww, wh);
        // Half-drawn Venetian blind hint
        if (rand() > 0.55) {
          c.fillStyle = 'rgba(18,16,16,0.45)';
          c.fillRect(wx, wy, ww, wh * 0.42);
        }

        e.fillStyle = coolNeon ? '#38bdf8' : rand() > 0.35 ? '#ffd078' : '#ff9f43';
        e.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        if (rand() > 0.55) {
          e.fillStyle = 'rgba(0,0,0,0.45)';
          e.fillRect(wx, wy, ww, wh * 0.4);
        }
      } else {
        c.fillStyle = '#0e1722';
        c.fillRect(wx, wy, ww, wh);
        // Subtle rain reflection streak on dark pane
        c.fillStyle = 'rgba(130,170,210,0.08)';
        c.fillRect(wx + ww * 0.16, wy + 2, ww * 0.12, wh - 4);
      }

      // Window frame mullions
      c.fillStyle = 'rgba(16,16,20,0.85)';
      c.fillRect(wx + ww * 0.48, wy, 3, wh);
      c.fillRect(wx, wy + wh * 0.5, ww, 3);
      h.fillStyle = 'rgb(160,160,160)';
      h.fillRect(wx + ww * 0.48, wy, 3, wh);
      h.fillRect(wx, wy + wh * 0.5, ww, 3);
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const emissiveMap = new THREE.CanvasTexture(eCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = maxAnisotropy;

  const normalMap = heightCanvasToNormalTexture(hCanvas, 2.2, maxAnisotropy, 1, 1);
  return { map, normalMap, roughnessMap, emissiveMap };
}
