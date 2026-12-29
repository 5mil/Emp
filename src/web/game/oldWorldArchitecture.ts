// Handcrafted Old-World Architecture, Foreground Cover Props & Enterable Gunsmith Workshop
// Brings rich arched stone colonnades, climbing ivy/flowers, hanging wrought-iron lanterns,
// coopered oak barrels, stenciled crates, spoked hand-cart, cafe bistro tables, burning braziers,
// and an enterable warm wood-paneled Safehouse / Gunsmith interior with flickering hearth fire.

import * as THREE from 'three';
import { createWoodPlankPbr } from './pbrTextures';
import { createContactShadowPlane, createWeaponProp } from './proceduralAssets';

let _flameTex: THREE.CanvasTexture | null = null;
let _haloTex: THREE.CanvasTexture | null = null;

function getFlameTexture(): THREE.CanvasTexture {
  if (_flameTex) return _flameTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 88, 6, 64, 70, 56);
  g.addColorStop(0.0, 'rgba(255, 248, 210, 1.0)');
  g.addColorStop(0.28, 'rgba(255, 190, 68, 0.92)');
  g.addColorStop(0.62, 'rgba(235, 86, 18, 0.55)');
  g.addColorStop(1.0, 'rgba(120, 20, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(64, 10);
  ctx.bezierCurveTo(106, 52, 114, 114, 64, 122);
  ctx.bezierCurveTo(14, 114, 22, 52, 64, 10);
  ctx.fill();
  _flameTex = new THREE.CanvasTexture(c);
  _flameTex.colorSpace = THREE.SRGBColorSpace;
  return _flameTex;
}

export function createSoftGlowSprite(colorHex = 0xffc96d, scale = 3.2, opacity = 0.24): THREE.Sprite {
  if (!_haloTex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(255, 242, 208, 1.0)');
    g.addColorStop(0.26, 'rgba(255, 202, 118, 0.45)');
    g.addColorStop(0.6, 'rgba(255, 155, 62, 0.14)');
    g.addColorStop(1.0, 'rgba(255, 120, 32, 0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    _haloTex = new THREE.CanvasTexture(c);
    _haloTex.colorSpace = THREE.SRGBColorSpace;
  }
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: _haloTex,
      color: colorHex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  sp.scale.set(scale, scale, 1);
  return sp;
}

export interface AnimatedFireRef {
  mesh: THREE.Mesh | THREE.Sprite;
  baseY: number;
  baseScaleY: number;
  phase: number;
}

export interface FlickerLightRef {
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
}

function createArchShape(outerW: number, totalH: number, openingW: number, springH: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = outerW * 0.5;
  s.moveTo(-hw, 0);
  s.lineTo(-hw, totalH);
  s.lineTo(hw, totalH);
  s.lineTo(hw, 0);
  const ohw = openingW * 0.5;
  s.lineTo(ohw, 0);
  s.lineTo(ohw, springH);
  s.absarc(0, springH, ohw, 0, Math.PI, false);
  s.lineTo(-ohw, 0);
  s.closePath();
  return s;
}

/**
 * Adds a real 3D arched stone colonnade with extruded Roman arches, keystones,
 * recessed dark oak doors, wrought-iron transom bars, and climbing ivy + blossoms.
 */
export function createArchedArcadeFacade(
  width: number,
  stoneColor = 0x73604d
): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: stoneColor,
    roughness: 0.88,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x9b866d,
    roughness: 0.78,
    metalness: 0.06,
  });
  const doorMat = new THREE.MeshStandardMaterial({
    color: 0x2b1a10,
    roughness: 0.68,
    metalness: 0.08,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc99c42,
    roughness: 0.28,
    metalness: 0.88,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x16171a,
    roughness: 0.44,
    metalness: 0.85,
  });

  const bayCount = Math.max(2, Math.min(4, Math.floor(width / 4.2)));
  const bayW = width / bayCount;
  const wallH = 4.4;
  const openW = bayW * 0.64;
  const springH = 2.35;

  const archShape = createArchShape(bayW + 0.06, wallH, openW, springH);
  const archGeo = new THREE.ExtrudeGeometry(archShape, {
    depth: 0.88,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });

  for (let i = 0; i < bayCount; i++) {
    const bx = -width * 0.5 + (i + 0.5) * bayW;
    const arch = new THREE.Mesh(archGeo, stoneMat);
    arch.position.set(bx, 0, 0);
    arch.castShadow = true;
    arch.receiveShadow = true;
    g.add(arch);

    // Protruding carved stone keystone at top of arch
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.24), trimMat);
    keystone.position.set(bx, springH + openW * 0.5 + 0.14, 0.94);
    g.add(keystone);

    // Pilaster plinths flanking each opening
    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.5, 1.02), trimMat);
      plinth.position.set(bx + side * (openW * 0.5 + 0.24), 0.25, 0.48);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 1.06), trimMat);
      cap.position.set(bx + side * (openW * 0.5 + 0.24), springH, 0.48);
      g.add(plinth, cap);
    }

    // Recessed warm wood door & brass handle inside arch
    const door = new THREE.Mesh(new THREE.BoxGeometry(openW * 0.92, springH + openW * 0.4, 0.12), doorMat);
    door.position.set(bx, (springH + openW * 0.4) * 0.5, 0.18);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), brassMat);
    knob.position.set(bx + openW * 0.26, 1.05, 0.29);
    g.add(door, knob);

    // Glowing warm interior window pane behind iron transom grille
    const warmGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(openW * 0.72, 1.05),
      new THREE.MeshStandardMaterial({
        color: 0xffd185,
        emissive: 0xffa63d,
        emissiveIntensity: i % 2 === 0 ? 1.45 : 0.75,
        roughness: 0.2,
      })
    );
    warmGlass.position.set(bx, 2.35, 0.26);
    g.add(warmGlass);

    for (let r = -1; r <= 1; r++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 6), ironMat);
      bar.position.set(bx + r * (openW * 0.2), 2.35, 0.34);
      g.add(bar);
    }
  }

  // Stone string-course molding crowning the colonnade
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(width + 0.45, 0.28, 1.2), trimMat);
  ledge.position.set(0, wallH + 0.12, 0.52);
  g.add(ledge);

  // Climbing ivy & crimson flower accents draping over arch corners (nod to sunlit loggia)
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f4d28, roughness: 0.85 });
  const petalMat = new THREE.MeshStandardMaterial({ color: 0xc94f63, roughness: 0.72 });
  for (let i = 0; i < 18; i++) {
    const px = -width * 0.45 + (i / 17) * width * 0.9;
    const py = wallH - 0.15 - Math.abs(Math.sin(i * 1.4)) * 1.4;
    const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (i % 3) * 0.06, 0), leafMat);
    leaf.position.set(px, py, 1.05);
    g.add(leaf);
    if (i % 3 === 0) {
      const flower = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 7), petalMat);
      flower.position.set(px + 0.06, py + 0.05, 1.18);
      g.add(flower);
    }
  }

  return g;
}

/**
 * Wrought-iron wall-mounted carriage lantern with glowing amber glass core.
 */
export function createHangingLantern(withLight = false): {
  group: THREE.Group;
  bulbMat: THREE.MeshStandardMaterial;
  light?: THREE.PointLight;
} {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x16171b, roughness: 0.46, metalness: 0.86 });
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.65), ironMat);
  arm.position.set(0, 0.25, 0.32);
  const strut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.5, 0.04), ironMat);
  strut.position.set(0, 0.05, 0.2);
  strut.rotation.x = 0.78;
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), ironMat);
  chain.position.set(0, 0.12, 0.6);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 6), ironMat);
  cap.position.set(0, 0.02, 0.6);
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xffefc2,
    emissive: 0xffa83b,
    emissiveIntensity: 3.4,
    roughness: 0.15,
  });
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.22, 6), bulbMat);
  glass.position.set(0, -0.14, 0.6);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.04, 0.08, 6), ironMat);
  base.position.set(0, -0.28, 0.6);
  g.add(arm, strut, chain, cap, glass, base);

  let light: THREE.PointLight | undefined;
  if (withLight) {
    light = new THREE.PointLight(0xffa642, 16, 18, 1.6);
    light.position.set(0, -0.18, 0.7);
    g.add(light);
  }
  return { group: g, bulbMat, light };
}

/**
 * Coopered oak whiskey barrel built with curved LatheGeometry staves and iron hoops.
 */
export function createOakBarrel(scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d391e, roughness: 0.76, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.48, metalness: 0.85 });

  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.28, 0.0),
    new THREE.Vector2(0.35, 0.22),
    new THREE.Vector2(0.37, 0.46),
    new THREE.Vector2(0.35, 0.7),
    new THREE.Vector2(0.28, 0.92),
    new THREE.Vector2(0.0, 0.92),
  ];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), woodMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  for (const [hy, rad] of [
    [0.12, 0.32],
    [0.34, 0.365],
    [0.58, 0.365],
    [0.8, 0.32],
  ]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.018, 6, 18), ironMat);
    hoop.rotation.x = Math.PI * 0.5;
    hoop.position.y = hy;
    g.add(hoop);
  }

  g.add(createContactShadowPlane(0.95, 0.95, 0.55));
  g.scale.setScalar(scale);
  return g;
}

/**
 * Stenciled shipping crate cluster with cross-bracing & resting burlap sacks for rich cover.
 */
export function createShippingCrateCluster(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4b2b, roughness: 0.8, metalness: 0.04 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x4b3119, roughness: 0.84, metalness: 0.06 });
  const sackMat = new THREE.MeshStandardMaterial({ color: 0x8f7b5b, roughness: 0.94, metalness: 0.02 });

  const makeCrate = (w: number, h: number, d: number): THREE.Group => {
    const cg = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
    core.position.y = h * 0.5;
    core.castShadow = true;
    core.receiveShadow = true;
    cg.add(core);
    for (const sx of [-w * 0.46, w * 0.46]) {
      for (const sz of [-d * 0.46, d * 0.46]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, h + 0.02, 0.08), trimMat);
        post.position.set(sx, h * 0.5, sz);
        cg.add(post);
      }
    }
    const brace = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(w, h) * 0.85, 0.07, 0.05), trimMat);
    brace.position.set(0, h * 0.5, d * 0.5 + 0.01);
    brace.rotation.z = Math.atan2(h, w);
    cg.add(brace);
    return cg;
  };

  const c1 = makeCrate(1.15, 0.92, 0.95);
  c1.position.set(-0.4, 0, 0);
  c1.rotation.y = 0.08;
  const c2 = makeCrate(0.82, 0.72, 0.78);
  c2.position.set(0.62, 0, 0.14);
  c2.rotation.y = -0.18;
  const c3 = makeCrate(0.7, 0.56, 0.65);
  c3.position.set(-0.35, 0.92, 0.02);
  c3.rotation.y = 0.24;

  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), sackMat);
  sack.scale.set(1.2, 0.72, 0.9);
  sack.position.set(0.55, 0.24, -0.52);
  sack.castShadow = true;

  g.add(c1, c2, c3, sack, createContactShadowPlane(2.6, 1.8, 0.58));
  return g;
}

/**
 * Spoked wooden cargo hand-cart loaded with a strapped oak whiskey barrel.
 */
export function createHandCartWithBarrel(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.82, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.45, metalness: 0.84 });

  // Bed + rails
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 2.35), woodMat);
  bed.position.y = 0.62;
  bed.castShadow = true;
  g.add(bed);
  for (const sx of [-0.68, 0.68]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 2.35), woodMat);
    rail.position.set(sx, 0.82, 0);
    g.add(rail);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 1.15), woodMat);
    shaft.position.set(sx * 0.72, 0.62, 1.65);
    shaft.rotation.x = -0.14;
    g.add(shaft);
    // Support stand legs under front
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.56, 0.07), woodMat);
    leg.position.set(sx * 0.72, 0.28, 0.92);
    g.add(leg);
  }

  // Two large spoked wagon wheels
  for (const sx of [-0.82, 0.82]) {
    const wg = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.045, 8, 22), ironMat);
    rim.rotation.y = Math.PI * 0.5;
    wg.add(rim);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 10), woodMat);
    hub.rotation.z = Math.PI * 0.5;
    wg.add(hub);
    for (let sp = 0; sp < 8; sp++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.08, 0.035), woodMat);
      spoke.rotation.x = (sp * Math.PI) / 4;
      wg.add(spoke);
    }
    wg.position.set(sx, 0.58, -0.22);
    g.add(wg);
  }

  const barrel = createOakBarrel(1.1);
  barrel.rotation.z = Math.PI * 0.5;
  barrel.position.set(0.48, 1.04, -0.15);
  g.add(barrel);
  g.add(createContactShadowPlane(2.3, 3.2, 0.6));
  return g;
}

/**
 * Sidewalk bistro table with two wooden chairs, whiskey bottle & lit table candle.
 */
export function createCafeBistroSet(): THREE.Group {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c361d, roughness: 0.65, metalness: 0.06 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.45, metalness: 0.85 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x7c2824, roughness: 0.9 });

  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.95), woodMat);
  tableTop.position.y = 0.78;
  tableTop.castShadow = true;
  const runner = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.068, 0.97), clothMat);
  runner.position.y = 0.782;
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.76, 8), ironMat);
  ped.position.y = 0.38;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.05, 10), ironMat);
  foot.position.y = 0.025;
  g.add(tableTop, runner, ped, foot);

  // Dark glass bottle & paper label + glowing candle
  const bottle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.048, 0.28, 10),
    new THREE.MeshPhysicalMaterial({ color: 0x1c3a1e, roughness: 0.14, metalness: 0.08, clearcoat: 1 })
  );
  bottle.position.set(0.22, 0.95, -0.14);
  const label = new THREE.Mesh(
    new THREE.CylinderGeometry(0.049, 0.049, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: 0xeadcc2, roughness: 0.86 })
  );
  label.position.set(0.22, 0.92, -0.14);
  const candle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.026, 0.11, 8),
    new THREE.MeshStandardMaterial({ color: 0xf4e8ce, roughness: 0.7 })
  );
  candle.position.set(-0.18, 0.86, 0.12);
  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffc857 })
  );
  flame.scale.set(0.7, 1.4, 0.7);
  flame.position.set(-0.18, 0.94, 0.12);
  g.add(bottle, label, candle, flame);

  // Two spindle chairs
  for (const sx of [-0.74, 0.74]) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.42), woodMat);
    seat.position.set(sx, 0.48, 0);
    seat.castShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.48, 0.42), woodMat);
    back.position.set(sx + Math.sign(sx) * 0.19, 0.74, 0);
    g.add(seat, back);
    for (const lx of [-0.16, 0.16]) {
      for (const lz of [-0.16, 0.16]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.48, 6), ironMat);
        leg.position.set(sx + lx, 0.24, lz);
        g.add(leg);
      }
    }
  }
  g.add(createContactShadowPlane(2.1, 1.35, 0.5));
  return g;
}

/**
 * Flickering wrought-iron alley fire brazier / coal barrel casting warm hearth light.
 */
export function createBurningBrazier(): {
  group: THREE.Group;
  flames: AnimatedFireRef[];
  flicker: FlickerLightRef;
} {
  const g = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e1d1c, roughness: 0.62, metalness: 0.82 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.32, 0.86, 12), ironMat);
  drum.position.y = 0.43;
  drum.castShadow = true;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.028, 6, 14), ironMat);
  rim.rotation.x = Math.PI * 0.5;
  rim.position.y = 0.86;
  const coals = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.26, 0.12, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b1206, emissive: 0xff4e12, emissiveIntensity: 2.2, roughness: 0.9 })
  );
  coals.position.y = 0.82;
  g.add(drum, rim, coals);

  const flames: AnimatedFireRef[] = [];
  const fTex = getFlameTexture();
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: fTex,
        color: i === 0 ? 0xffa838 : i === 1 ? 0xff6d1a : 0xffe48c,
        transparent: true,
        opacity: 0.85 - i * 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const sz = 0.56 - i * 0.07;
    sp.scale.set(sz, sz * 1.45, 1);
    sp.position.set((i - 1.5) * 0.08, 1.12 + i * 0.06, (i % 2 === 0 ? 1 : -1) * 0.05);
    g.add(sp);
    flames.push({ mesh: sp, baseY: sp.position.y, baseScaleY: sz * 1.45, phase: i * 1.9 + Math.random() * 4 });
  }
  const glow = createSoftGlowSprite(0xff8e2c, 2.6, 0.28);
  glow.position.set(0, 1.25, 0);
  g.add(glow);

  const light = new THREE.PointLight(0xff7e2b, 26, 20, 1.5);
  light.position.set(0, 1.45, 0);
  g.add(light);
  g.add(createContactShadowPlane(1.15, 1.15, 0.55));
  return { group: g, flames, flicker: { light, baseIntensity: 26, phase: Math.random() * 10 } };
}

/**
 * Open-front enterable warm wood-paneled Safehouse & Gunsmith Workshop
 * inspired directly by the warm candlelit/hearth-lit workshop & office screenshots.
 */
export function createGunsmithWorkshop(maxAnisotropy: number): {
  group: THREE.Group;
  flames: AnimatedFireRef[];
  flickerLights: FlickerLightRef[];
  salPos: THREE.Vector3;
} {
  const g = new THREE.Group();
  const wood = createWoodPlankPbr('#59361e', maxAnisotropy, 3, 2);
  const floorMat = new THREE.MeshStandardMaterial({
    map: wood.map,
    normalMap: wood.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: wood.roughnessMap,
    roughness: 0.88,
    metalness: 0.06,
  });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x3b2619, roughness: 0.84, metalness: 0.04 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b4036, roughness: 0.9, metalness: 0.06 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.78 });
  const clothMat = new THREE.MeshStandardMaterial({ color: 0x852b22, roughness: 0.92 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd1a345, roughness: 0.25, metalness: 0.9 });

  // Floor slab (elevated slightly above ground so it never Z-fights)
  const floor = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.2, 7.6), floorMat);
  floor.position.y = 0.1;
  floor.receiveShadow = true;
  g.add(floor);

  // Back wall, side walls, and open arched front facade facing +X (toward 9th Ave)
  const backW = new THREE.Mesh(new THREE.BoxGeometry(0.45, 4.8, 7.6), stoneMat);
  backW.position.set(-4.6, 2.5, 0);
  backW.receiveShadow = true;
  const sideN = new THREE.Mesh(new THREE.BoxGeometry(9.6, 4.8, 0.42), wallMat);
  sideN.position.set(0, 2.5, -3.65);
  const sideS = sideN.clone();
  sideS.position.z = 3.65;
  const roof = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.4, 8.2), timberMat);
  roof.position.y = 5.0;
  g.add(backW, sideN, sideS, roof);

  // Exposed ceiling timber beams
  for (let bx = -3.4; bx <= 3.4; bx += 2.2) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 7.4), timberMat);
    beam.position.set(bx, 4.65, 0);
    g.add(beam);
  }

  // Front stone archway framing the open workshop entry
  const archShape = createArchShape(7.6, 4.9, 4.8, 2.75);
  const frontArch = new THREE.Mesh(
    new THREE.ExtrudeGeometry(archShape, { depth: 0.55, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05 }),
    stoneMat
  );
  frontArch.rotation.y = Math.PI * 0.5;
  frontArch.position.set(4.35, 0.12, 0);
  frontArch.castShadow = true;
  g.add(frontArch);

  // Warm crackling stone fireplace hearth on the south-back corner
  const hearthBase = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.4, 2.1), stoneMat);
  hearthBase.position.set(-3.8, 1.3, 1.85);
  const hearthVoid = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 1.25, 1.25),
    new THREE.MeshBasicMaterial({ color: 0x1a0904 })
  );
  hearthVoid.position.set(-3.45, 0.85, 1.85);
  const embers = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.16, 1.0),
    new THREE.MeshStandardMaterial({ color: 0x421104, emissive: 0xff5a14, emissiveIntensity: 2.8 })
  );
  embers.position.set(-3.42, 0.3, 1.85);
  g.add(hearthBase, hearthVoid, embers);

  const flames: AnimatedFireRef[] = [];
  const fTex = getFlameTexture();
  for (let i = 0; i < 4; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: fTex,
        color: i === 0 ? 0xff7018 : i === 1 ? 0xffad38 : 0xffe696,
        transparent: true,
        opacity: 0.86 - i * 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const sz = 0.65 - i * 0.06;
    sp.scale.set(sz, sz * 1.5, 1);
    sp.position.set(-3.36, 0.72 + i * 0.06, 1.85 + (i - 1.5) * 0.16);
    g.add(sp);
    flames.push({ mesh: sp, baseY: sp.position.y, baseScaleY: sz * 1.5, phase: i * 2.3 });
  }

  // Heavy oak workbench with woven crimson cloth runner, candle & resting rifle
  const bench = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.94, 3.6), floorMat);
  bench.position.set(1.05, 0.62, 0.15);
  bench.castShadow = true;
  bench.receiveShadow = true;
  const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.02, 1.45), clothMat);
  cloth.position.set(1.05, 1.1, 0.45);
  const shotgun = createWeaponProp('shotgun');
  shotgun.position.set(1.05, 1.14, 0.45);
  shotgun.rotation.set(0, Math.PI * 0.5, Math.PI * 0.5);
  const candleStick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.18, 8), brassMat);
  candleStick.position.set(1.1, 1.18, -1.05);
  const candleFlame = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffcf5c }));
  candleFlame.scale.set(0.7, 1.5, 0.7);
  candleFlame.position.set(1.1, 1.32, -1.05);
  g.add(bench, cloth, shotgun, candleStick, candleFlame);

  // Back-wall wooden gun rack + multi-book shelves
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.2, 2.8), timberMat);
  shelf.position.set(-4.05, 1.72, -1.65);
  g.add(shelf);
  const bookColors = [0x6e2320, 0x264430, 0x283854, 0x8b6a38, 0x452d20];
  for (let row = 0; row < 4; row++) {
    for (let bi = 0; bi < 7; bi++) {
      const book = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.36 + (bi % 2) * 0.06, 0.14),
        new THREE.MeshStandardMaterial({ color: bookColors[(row + bi) % bookColors.length], roughness: 0.85 })
      );
      book.position.set(-3.9, 0.65 + row * 0.7, -2.55 + bi * 0.28);
      g.add(book);
    }
  }

  // Side barrels & stacked crates inside workshop
  const b1 = createOakBarrel(0.95);
  b1.position.set(-1.6, 0.2, 2.6);
  const b2 = createOakBarrel(0.95);
  b2.position.set(-0.75, 0.2, 2.8);
  g.add(b1, b2);

  // Hanging brass workshop lamp + warm interior fire/lamp PointLights
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.6, 6), timberMat);
  cord.position.set(0.4, 4.0, 0);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.24, 12), brassMat);
  shade.position.set(0.4, 3.15, 0);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd278 })
  );
  bulb.position.set(0.4, 3.04, 0);
  g.add(cord, shade, bulb);

  const fireLight = new THREE.PointLight(0xff6b22, 34, 16, 1.5);
  fireLight.position.set(-2.9, 1.4, 1.85);
  const lampLight = new THREE.PointLight(0xffb454, 38, 18, 1.45);
  lampLight.position.set(0.4, 2.8, 0);
  g.add(fireLight, lampLight);

  return {
    group: g,
    flames,
    flickerLights: [
      { light: fireLight, baseIntensity: 34, phase: 0.7 },
      { light: lampLight, baseIntensity: 38, phase: 3.1 },
    ],
    salPos: new THREE.Vector3(-0.35, 0.2, 0.15),
  };
}

/**
 * Floating warm golden atmospheric dust motes drifting across lantern light pools.
 */
export function createAmbientDustMotes(count = 260): THREE.Points {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 90;
    positions[i * 3 + 1] = 0.6 + Math.random() * 14;
    positions[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffd896,
    size: 0.16,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  return new THREE.Points(geo, mat);
}
