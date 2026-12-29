// 10 high-resolution procedural satirical parody ad campaigns
// Rendered to Canvas2D with paired emissive glow maps so billboards, marquees,
// and kiosks illuminate the wet rain-slicked Hell's Kitchen streets (zero external 404s).

import * as THREE from 'three';

export interface ParodyAdSpec {
  id: string;
  brand: string;
  slogan: string;
  subline: string;
  palette: { bg: string; accent: string; secondary: string; ink: string };
  motif: 'bottle' | 'pack' | 'perfume' | 'car' | 'ketchup' | 'cup' | 'arches' | 'bolt' | 'watch' | 'phone';
}

export const PARODY_ADS: ParodyAdSpec[] = [
  {
    id: 'noka_kola',
    brand: 'NOKA-KOLA',
    slogan: '100% Pure Panic & Cane Sugar',
    subline: 'NOW WITH 3X LEGAL CAFFEINE',
    palette: { bg: '#6e0d12', accent: '#f5ead6', secondary: '#e02424', ink: '#fff7eb' },
    motif: 'bottle',
  },
  {
    id: 'coughman',
    brand: 'COUGHMAN',
    slogan: 'Doctor-Approved Smooth Tar',
    subline: 'SURGEONS RECOMMEND 2 PACKS DAILY',
    palette: { bg: '#efe6d5', accent: '#9e191e', secondary: '#1c1b19', ink: '#1a1816' },
    motif: 'pack',
  },
  {
    id: 'scandal_9',
    brand: 'SCANDAL No. 9',
    slogan: 'Alibi in a Bottle',
    subline: 'PARIS · BROOKLYN · COURTROOM',
    palette: { bg: '#0c0d10', accent: '#dfb965', secondary: '#26231c', ink: '#f7efd8' },
    motif: 'perfume',
  },
  {
    id: 'hord_motors',
    brand: 'HORD MOTOR CO.',
    slogan: "Any Color As Long As It's Rust",
    subline: 'BRAKES SOLD SEPARATELY · $495',
    palette: { bg: '#132540', accent: '#e7edf5', secondary: '#d4a33b', ink: '#f0f5fa' },
    motif: 'car',
  },
  {
    id: 'grimez_57',
    brand: 'GRIMEZ 57',
    slogan: 'Thick Enough to Hide a Crime',
    subline: '57 MYSTERIOUS INGREDIENTS',
    palette: { bg: '#1c2a1d', accent: '#e3b341', secondary: '#a8221e', ink: '#faf3e0' },
    motif: 'ketchup',
  },
  {
    id: 'jitterbucks',
    brand: 'JITTERBUCKS',
    slogan: 'Burnt Beans. Double Anxiety.',
    subline: 'OPEN 24 HOURS FOR INSOMNIACS',
    palette: { bg: '#0f3d2c', accent: '#f4f1ea', secondary: '#22a66e', ink: '#ffffff' },
    motif: 'cup',
  },
  {
    id: 'mcgreasy',
    brand: 'McGREASY',
    slogan: 'Over 4 Billion Arteries Served',
    subline: 'FRY OIL CHANGED EVERY ELECTION',
    palette: { bg: '#8a1114', accent: '#ffcb2b', secondary: '#5e0a0c', ink: '#fff4d4' },
    motif: 'arches',
  },
  {
    id: 'yikes',
    brand: 'YIKES',
    slogan: 'Just Run From the Cops.',
    subline: 'ENGINEERED FOR ALLEY SPRINTS',
    palette: { bg: '#111214', accent: '#f3f4f6', secondary: '#ef4444', ink: '#f9fafb' },
    motif: 'bolt',
  },
  {
    id: 'fauxlex',
    brand: 'FAUXLEX',
    slogan: 'Always Late. Always Loud.',
    subline: 'CERTIFIED BY NOBODY IN GENEVA',
    palette: { bg: '#0e241b', accent: '#e6c366', secondary: '#193d2e', ink: '#f7eccd' },
    motif: 'watch',
  },
  {
    id: 'brickomatic',
    brand: 'BRICK-O-MATIC',
    slogan: 'One Button. Zero Privacy.',
    subline: 'CALLS YOUR BOSS AUTOMATICALLY',
    palette: { bg: '#161b24', accent: '#38bdf8', secondary: '#334155', ink: '#e2e8f0' },
    motif: 'phone',
  },
];

export const SATIRICAL_NEWS_LINES = [
  'Paper: Noka-Kola recalls batch after taxis achieve flight',
  'Radio: Coughman claims tar builds character and jawline',
  'Paper: Hord Motor Co. celebrates 1 millionth unscheduled stall',
  'Word on 9th: McGreasy fryer grease now fuels three sedans',
  'Radio: FauxLex unveils watch that runs exclusively on vibes',
  'Paper: Yikes sneakers linked to record Hell’s Kitchen sprints',
  'Word is Jitterbucks espresso voids two insurance policies',
  'Paper: Scandal No. 9 ruled inadmissible in three boroughs',
];

function drawMotif(ctx: CanvasRenderingContext2D, spec: ParodyAdSpec, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = spec.palette.accent;
  ctx.strokeStyle = spec.palette.accent;
  ctx.lineWidth = 5;

  switch (spec.motif) {
    case 'bottle':
      // Classic soda bottle silhouette
      ctx.beginPath();
      ctx.moveTo(-14, -76); ctx.lineTo(14, -76);
      ctx.lineTo(16, -42); ctx.lineTo(30, -14);
      ctx.lineTo(26, 68); ctx.lineTo(-26, 68);
      ctx.lineTo(-30, -14); ctx.lineTo(-16, -42);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = spec.palette.secondary;
      ctx.fillRect(-28, -2, 56, 26);
      ctx.fillStyle = spec.palette.accent;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('NOKA', 0, 16);
      break;
    case 'pack':
      // Bold chevron cigarette pack
      ctx.fillStyle = '#fffdf8';
      ctx.fillRect(-46, -68, 92, 136);
      ctx.fillStyle = spec.palette.accent;
      ctx.beginPath();
      ctx.moveTo(-46, -68); ctx.lineTo(46, -68);
      ctx.lineTo(46, -12); ctx.lineTo(0, -42); ctx.lineTo(-46, -12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = spec.palette.secondary;
      ctx.fillRect(-46, 22, 92, 16);
      break;
    case 'perfume':
      ctx.strokeRect(-42, -32, 84, 96);
      ctx.fillRect(-20, -64, 40, 28);
      ctx.font = 'bold 34px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('9', 0, 28);
      break;
    case 'car':
      // Vintage coupe emblem
      ctx.beginPath();
      ctx.ellipse(0, 0, 74, 44, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = spec.palette.secondary;
      ctx.fillRect(-52, 2, 104, 22);
      ctx.fillRect(-26, -18, 52, 22);
      ctx.fillStyle = spec.palette.accent;
      ctx.beginPath();
      ctx.arc(-32, 24, 12, 0, Math.PI * 2);
      ctx.arc(32, 24, 12, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'ketchup':
      ctx.fillStyle = spec.palette.secondary;
      ctx.fillRect(-26, -24, 52, 92);
      ctx.fillRect(-10, -72, 20, 48);
      ctx.fillStyle = spec.palette.accent;
      ctx.beginPath();
      ctx.moveTo(-22, 0); ctx.lineTo(22, 0); ctx.lineTo(16, 44); ctx.lineTo(-16, 44);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#1c2a1d';
      ctx.font = 'bold 20px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('57', 0, 29);
      break;
    case 'cup':
      ctx.beginPath();
      ctx.arc(0, 0, 62, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillRect(-28, -32, 56, 68);
      ctx.fillStyle = spec.palette.bg;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = spec.palette.accent;
      ctx.fillRect(-34, -44, 68, 12);
      break;
    case 'arches':
      ctx.strokeStyle = spec.palette.accent;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.arc(-34, 34, 46, Math.PI, 0, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(34, 34, 46, Math.PI, 0, false);
      ctx.stroke();
      break;
    case 'bolt':
      ctx.beginPath();
      ctx.moveTo(-58, -14);
      ctx.lineTo(-12, 32);
      ctx.lineTo(68, -46);
      ctx.lineTo(-6, 56);
      ctx.closePath();
      ctx.fill();
      break;
    case 'watch':
      ctx.beginPath();
      ctx.arc(0, 8, 50, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 8); ctx.lineTo(0, -24);
      ctx.moveTo(0, 8); ctx.lineTo(24, 18);
      ctx.stroke();
      // Crown points
      ctx.beginPath();
      ctx.moveTo(-26, -54); ctx.lineTo(-14, -68); ctx.lineTo(0, -56);
      ctx.lineTo(14, -68); ctx.lineTo(26, -54);
      ctx.stroke();
      break;
    case 'phone':
      ctx.strokeRect(-34, -62, 68, 124);
      ctx.fillStyle = spec.palette.secondary;
      ctx.fillRect(-26, -48, 52, 86);
      ctx.fillStyle = spec.palette.accent;
      ctx.beginPath();
      ctx.arc(0, 48, 7, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}

export function createParodyAdTexture(
  spec: ParodyAdSpec,
  maxAnisotropy: number
): { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich editorial gradient backdrop
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, spec.palette.bg);
  grad.addColorStop(1, spec.palette.secondary);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal Art Deco sheen
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(190, 0);
  ctx.lineTo(65, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Inner editorial frame border
  ctx.strokeStyle = spec.palette.accent;
  ctx.globalAlpha = 0.72;
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.globalAlpha = 1;

  // Motif artwork on left side
  drawMotif(ctx, spec, 96, 128);

  // Crisp satirical typography on right
  ctx.fillStyle = spec.palette.accent;
  ctx.textAlign = 'left';
  ctx.font = 'bold 42px "Barlow Condensed", "Arial Narrow", Impact, sans-serif';
  ctx.fillText(spec.brand, 178, 92);

  ctx.fillStyle = spec.palette.ink;
  ctx.font = '600 20px Georgia, "Times New Roman", serif';
  // Wrap slogan neatly if long
  const words = spec.slogan.split(' ');
  let line = '';
  let y = 136;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > 304) {
      ctx.fillText(line, 178, y);
      line = word;
      y += 26;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 178, y);

  ctx.fillStyle = spec.palette.accent;
  ctx.globalAlpha = 0.85;
  ctx.font = 'bold 12px ui-monospace, Menlo, monospace';
  ctx.fillText(spec.subline, 178, 214);
  ctx.globalAlpha = 1;

  // Tiny authentic corner print code
  ctx.fillStyle = spec.palette.ink;
  ctx.globalAlpha = 0.45;
  ctx.font = '10px ui-monospace, Menlo, monospace';
  ctx.textAlign = 'right';
  ctx.fillText('HELL’S KITCHEN OUTDOOR · AD CO.', w - 22, h - 20);
  ctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  // Emissive map uses the same vibrant poster softly lit from behind
  const emissiveMap = new THREE.CanvasTexture(canvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = maxAnisotropy;

  return { map, emissiveMap };
}
