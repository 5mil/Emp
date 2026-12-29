#!/usr/bin/env node
/**
 * Empire & Kin — Zero-Dependency Vehicle GLB Validator & Sidecar Generator
 *
 * Parses a GLB (v2) binary JSON chunk, validates standard node names
 * (chassis_body, wheel_fl/fr/rl/rr, caliper_fl/fr, door_fl/fr, hood, trunk),
 * extracts bounding dimensions, wheelbase, track width, wheel radius, and
 * center-of-mass hints from glTF accessor bounds, writes <name>.physics.json,
 * and optionally registers strict CC0 entries into public/assets/cc0/manifest.json.
 *
 * Usage:
 *   node scripts/ingest_vehicle_glb.mjs --input public/assets/cc0/models/vehicle_classic.glb
 *   node scripts/ingest_vehicle_glb.mjs --input path/to/car.glb --archetype coupe --license CC0 --register
 */

import fs from 'node:fs';
import path from 'node:path';

const GLB_MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"

const STANDARD_NODES = [
  'chassis_body',
  'wheel_fl',
  'wheel_fr',
  'wheel_rl',
  'wheel_rr',
  'caliper_fl',
  'caliper_fr',
  'door_fl',
  'door_fr',
  'hood',
  'trunk',
];

const NODE_ALIASES = {
  chassis_body: ['chassis_body', 'chassis', 'body', 'shell', 'frame', 'car_body', 'main'],
  wheel_fl: ['wheel_fl', 'fl_wheel', 'front_left_wheel', 'wheelfl', 'wheel_lf'],
  wheel_fr: ['wheel_fr', 'fr_wheel', 'front_right_wheel', 'wheelfr', 'wheel_rf'],
  wheel_rl: ['wheel_rl', 'rl_wheel', 'rear_left_wheel', 'wheelrl', 'wheel_lr'],
  wheel_rr: ['wheel_rr', 'rr_wheel', 'rear_right_wheel', 'wheelrr', 'wheel_rr'],
  caliper_fl: ['caliper_fl', 'fl_caliper', 'brake_fl', 'caliper_lf'],
  caliper_fr: ['caliper_fr', 'fr_caliper', 'brake_fr', 'caliper_rf'],
  door_fl: ['door_fl', 'fl_door', 'door_left', 'left_door'],
  door_fr: ['door_fr', 'fr_door', 'door_right', 'right_door'],
  hood: ['hood', 'bonnet'],
  trunk: ['trunk', 'boot', 'decklid'],
};

function parseArgs(argv) {
  const args = {
    input: null,
    out: null,
    name: null,
    archetype: 'coupe',
    license: 'CC0',
    source: '',
    register: false,
    manifest: 'public/assets/cc0/manifest.json',
  };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    if (k === '--input') args.input = argv[++i];
    else if (k === '--out') args.out = argv[++i];
    else if (k === '--name') args.name = argv[++i];
    else if (k === '--archetype') args.archetype = argv[++i];
    else if (k === '--license') args.license = argv[++i];
    else if (k === '--source') args.source = argv[++i];
    else if (k === '--manifest') args.manifest = argv[++i];
    else if (k === '--register') args.register = true;
  }
  if (!args.input) {
    console.error('Usage: node scripts/ingest_vehicle_glb.mjs --input <file.glb> [--archetype coupe|sedan|taxi|truck] [--out <dir>] [--register]');
    process.exit(1);
  }
  return args;
}

function readGlbJson(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 20) throw new Error('File too small to be a valid GLB.');
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  if (magic !== GLB_MAGIC || version !== 2) {
    throw new Error(`Invalid GLB header (magic=0x${magic.toString(16)}, version=${version}).`);
  }
  const chunkLen = buf.readUInt32LE(12);
  const chunkType = buf.readUInt32LE(16);
  if (chunkType !== CHUNK_JSON) {
    throw new Error('First GLB chunk is not JSON.');
  }
  const jsonText = buf.subarray(20, 20 + chunkLen).toString('utf8');
  return { gltf: JSON.parse(jsonText), bytes: buf.length };
}

function mulMat4Vec3(m, v) {
  return [
    m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12],
    m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13],
    m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14],
  ];
}

function mulMat4(a, b) {
  const out = new Array(16).fill(0);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function nodeLocalMatrix(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) return node.matrix;
  const t = node.translation ?? [0, 0, 0];
  const s = node.scale ?? [1, 1, 1];
  const q = node.rotation ?? [0, 0, 0, 1];
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z;
  const xy = x * y, xz = x * z, yz = y * z;
  const wx = w * x, wy = w * y, wz = w * z;
  return [
    (1 - 2 * (yy + zz)) * s[0], 2 * (xy + wz) * s[0], 2 * (xz - wy) * s[0], 0,
    2 * (xy - wz) * s[1], (1 - 2 * (xx + zz)) * s[1], 2 * (yz + wx) * s[1], 0,
    2 * (xz + wy) * s[2], 2 * (yz - wx) * s[2], (1 - 2 * (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

function collectNodeWorldBounds(gltf) {
  const nodes = gltf.nodes ?? [];
  const meshes = gltf.meshes ?? [];
  const accessors = gltf.accessors ?? [];
  const childrenSet = new Set();
  for (const n of nodes) for (const c of n.children ?? []) childrenSet.add(c);

  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const results = [];

  function expand(box, pt) {
    box.min[0] = Math.min(box.min[0], pt[0]);
    box.min[1] = Math.min(box.min[1], pt[1]);
    box.min[2] = Math.min(box.min[2], pt[2]);
    box.max[0] = Math.max(box.max[0], pt[0]);
    box.max[1] = Math.max(box.max[1], pt[1]);
    box.max[2] = Math.max(box.max[2], pt[2]);
  }

  function visit(idx, parentMat) {
    const node = nodes[idx];
    if (!node) return;
    const worldMat = mulMat4(parentMat, nodeLocalMatrix(node));
    const localBox = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    let hasGeom = false;
    if (typeof node.mesh === 'number' && meshes[node.mesh]) {
      for (const prim of meshes[node.mesh].primitives ?? []) {
        const posAccIdx = prim.attributes?.POSITION;
        const posAcc = typeof posAccIdx === 'number' ? accessors[posAccIdx] : null;
        if (posAcc?.min && posAcc?.max) {
          hasGeom = true;
          const [mn, mx] = [posAcc.min, posAcc.max];
          for (const x of [mn[0], mx[0]]) {
            for (const y of [mn[1], mx[1]]) {
              for (const z of [mn[2], mx[2]]) {
                expand(localBox, mulMat4Vec3(worldMat, [x, y, z]));
              }
            }
          }
        }
      }
    }
    results.push({
      index: idx,
      name: node.name ?? `node_${idx}`,
      origin: [worldMat[12], worldMat[13], worldMat[14]],
      box: hasGeom ? localBox : null,
    });
    for (const c of node.children ?? []) visit(c, worldMat);
  }

  for (let i = 0; i < nodes.length; i++) {
    if (!childrenSet.has(i)) visit(i, identity);
  }
  return results;
}

function matchStandardNodes(entries) {
  const matched = {};
  const used = new Set();
  for (const canonical of STANDARD_NODES) {
    const aliases = NODE_ALIASES[canonical];
    const hit = entries.find((e) => {
      if (used.has(e.index)) return false;
      const norm = e.name.toLowerCase().replace(/[\s\-]+/g, '_');
      return aliases.some((a) => norm === a || norm.includes(a));
    });
    if (hit) {
      matched[canonical] = hit;
      used.add(hit.index);
    }
  }
  return matched;
}

function round4(n) {
  return Math.round(n * 10000) / 10000;
}

function main() {
  const args = parseArgs(process.argv);
  const absIn = path.resolve(args.input);
  const { gltf, bytes } = readGlbJson(absIn);
  const entries = collectNodeWorldBounds(gltf);
  const matched = matchStandardNodes(entries);

  const totalBox = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  let hasAnyBounds = false;
  for (const e of entries) {
    if (!e.box) continue;
    hasAnyBounds = true;
    for (let a = 0; a < 3; a++) {
      totalBox.min[a] = Math.min(totalBox.min[a], e.box.min[a]);
      totalBox.max[a] = Math.max(totalBox.max[a], e.box.max[a]);
    }
  }

  const size = hasAnyBounds
    ? [
        totalBox.max[0] - totalBox.min[0],
        totalBox.max[1] - totalBox.min[1],
        totalBox.max[2] - totalBox.min[2],
      ]
    : [1.92, 1.4, 4.44];

  const width = Math.min(size[0], size[2]);
  const length = Math.max(size[0], size[2]);
  const height = size[1];

  const wheelEntry = (k) => matched[k];
  const wfl = wheelEntry('wheel_fl');
  const wfr = wheelEntry('wheel_fr');
  const wrl = wheelEntry('wheel_rl');
  const wrr = wheelEntry('wheel_rr');

  const centerOf = (e) =>
    e?.box
      ? [
          (e.box.min[0] + e.box.max[0]) * 0.5,
          (e.box.min[1] + e.box.max[1]) * 0.5,
          (e.box.min[2] + e.box.max[2]) * 0.5,
        ]
      : e?.origin ?? [0, 0, 0];

  let wheelbase = length * 0.62;
  let trackWidth = width * 0.82;
  let wheelRadius = 0.36;
  const wheelOffsets = {};
  if (wfl && wfr && wrl && wrr) {
    const cfl = centerOf(wfl), cfr = centerOf(wfr), crl = centerOf(wrl), crr = centerOf(wrr);
    wheelbase = Math.hypot((cfl[0] + cfr[0] - crl[0] - crr[0]) * 0.5, (cfl[2] + cfr[2] - crl[2] - crr[2]) * 0.5);
    trackWidth = (Math.hypot(cfl[0] - cfr[0], cfl[2] - cfr[2]) + Math.hypot(crl[0] - crr[0], crl[2] - crr[2])) * 0.5;
    if (wfl.box) wheelRadius = Math.max(0.22, (wfl.box.max[1] - wfl.box.min[1]) * 0.5);
    wheelOffsets.fl = cfl.map(round4);
    wheelOffsets.fr = cfr.map(round4);
    wheelOffsets.rl = crl.map(round4);
    wheelOffsets.rr = crr.map(round4);
  }

  const baseName = args.name ?? path.basename(absIn, path.extname(absIn));
  const outDir = args.out ? path.resolve(args.out) : path.dirname(absIn);
  fs.mkdirSync(outDir, { recursive: true });

  const dracoUsed = (gltf.extensionsUsed ?? []).includes('KHR_draco_mesh_compression');
  const nodesFound = Object.keys(matched).sort();
  const nodesMissing = STANDARD_NODES.filter((n) => !matched[n]);
  const comY = height * (args.archetype === 'coupe' ? 0.34 : args.archetype === 'truck' ? 0.44 : 0.37);

  const sidecar = {
    name: baseName,
    archetype: args.archetype,
    license: args.license,
    bytes,
    dracoCompressed: dracoUsed,
    nodeCount: entries.length,
    width: round4(width),
    height: round4(height),
    length: round4(length),
    wheelbase: round4(wheelbase),
    trackWidth: round4(trackWidth),
    wheelRadius: round4(wheelRadius),
    centerOfMass: [0, round4(comY), 0],
    rollCenterY: round4(wheelRadius * 0.62),
    wheelOffsets,
    nodesFound,
    nodesMissing,
    matchedSourceNames: Object.fromEntries(Object.entries(matched).map(([k, v]) => [k, v.name])),
    sampleNodes: entries.slice(0, 24).map((e) => e.name),
  };

  const outJson = path.join(outDir, `${baseName}.physics.json`);
  fs.writeFileSync(outJson, JSON.stringify(sidecar, null, 2) + '\n', 'utf8');

  console.log(`[ingest_vehicle_glb] Validated: ${path.relative(process.cwd(), absIn)} (${(bytes / 1024).toFixed(1)} KB)`);
  console.log(`[ingest_vehicle_glb] Dimensions: ${sidecar.length}m L x ${sidecar.width}m W x ${sidecar.height}m H | Draco: ${dracoUsed ? 'YES' : 'NO'}`);
  console.log(`[ingest_vehicle_glb] Wheelbase: ${sidecar.wheelbase}m | Track: ${sidecar.trackWidth}m | WheelR: ${sidecar.wheelRadius}m`);
  console.log(`[ingest_vehicle_glb] Matched nodes (${nodesFound.length}/${STANDARD_NODES.length}): ${nodesFound.join(', ') || 'none'}`);
  if (nodesMissing.length) {
    console.log(`[ingest_vehicle_glb] Missing canonical nodes: ${nodesMissing.join(', ')}`);
  }
  console.log(`[ingest_vehicle_glb] Wrote sidecar: ${path.relative(process.cwd(), outJson)}`);

  if (args.register) {
    const manifestPath = path.resolve(args.manifest);
    if (!/cc0|public\s*domain/i.test(args.license)) {
      console.warn(`[ingest_vehicle_glb] WARNING: License "${args.license}" is not strict CC0 — verify commercial rights before shipping.`);
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const pubRoot = path.resolve('public');
    const relUrl = '/' + path.relative(pubRoot, absIn).split(path.sep).join('/');
    manifest.models = manifest.models ?? {};
    manifest.models[`vehicle_${baseName}`] = {
      role: 'vehicle',
      archetype: args.archetype,
      license: args.license,
      source: args.source || 'local',
      url: relUrl,
      physicsSidecar: '/' + path.relative(pubRoot, outJson).split(path.sep).join('/'),
      bytes,
      dracoCompressed: dracoUsed,
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    console.log(`[ingest_vehicle_glb] Registered vehicle_${baseName} in ${args.manifest}`);
  }
}

main();
