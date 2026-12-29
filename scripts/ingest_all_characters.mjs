#!/usr/bin/env node
/**
 * Empire & Kin — Automatic Character GLB Downloader & Batch Ingestor
 *
 * 1. When run with --download, ensures verified default open-licensed rigged
 *    character .glb files exist locally in public/assets/cc0/models/.
 * 2. Scans public/assets/cc0/models/ for all character *.glb files
 *    (character_*, player_*, ped_*, rival_*, police_*, npc_*).
 * 3. Parses each GLB v2 binary JSON chunk (zero dependencies) to detect:
 *      - rigKind ("mixamo" | "game_engine" | "custom")
 *      - boneCount (node count matching rig/skin)
 *      - animations (embedded clip names)
 *      - dracoCompressed flag
 *      - targetRoles (inferred from filename prefix)
 * 4. Updates public/assets/cc0/manifest.json and writes
 *    public/assets/cc0/models/characters_index.json so CharacterRigManager
 *    loads every ingested character automatically as default on boot.
 */

import fs from 'node:fs';
import path from 'node:path';

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;

const MODELS_DIR = path.resolve('public/assets/cc0/models');
const MANIFEST_PATH = path.resolve('public/assets/cc0/manifest.json');
const INDEX_PATH = path.join(MODELS_DIR, 'characters_index.json');

// Verified open-license default rigged character catalog (downloaded if missing)
const DEFAULT_REMOTE_CHARACTERS = [
  {
    file: 'character_soldier.glb',
    url: 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/Soldier.glb',
    license: 'MIT (Three.js official example)',
    roles: ['police', 'rival'],
    attachFedora: false,
  },
];

function isCharacterGlb(fileName) {
  const low = fileName.toLowerCase();
  if (!low.endsWith('.glb')) return false;
  return (
    low.startsWith('character_') ||
    low.startsWith('player_') ||
    low.startsWith('ped_') ||
    low.startsWith('rival_') ||
    low.startsWith('police_') ||
    low.startsWith('npc_') ||
    low.includes('soldier') ||
    low.includes('humanoid')
  );
}

function inferRoles(fileName) {
  const low = fileName.toLowerCase();
  if (low.startsWith('player_')) return ['player'];
  if (low.startsWith('ped_') || low.startsWith('npc_')) return ['pedestrian'];
  if (low.startsWith('rival_')) return ['rival'];
  if (low.startsWith('police_') || low.includes('cop')) return ['police'];
  if (low.includes('soldier')) return ['police', 'rival'];
  return ['pedestrian'];
}

function readGlbInfo(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 20) throw new Error('GLB too small');
  if (buf.readUInt32LE(0) !== GLB_MAGIC || buf.readUInt32LE(4) !== 2) {
    throw new Error('Invalid GLB v2 header');
  }
  const chunkLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== CHUNK_JSON) throw new Error('Missing JSON chunk');
  const gltf = JSON.parse(buf.subarray(20, 20 + chunkLen).toString('utf8'));
  const nodes = gltf.nodes ?? [];
  const names = nodes.map((n) => (n.name || '').toLowerCase());
  const rigKind = names.some((n) => n.includes('mixamorig'))
    ? 'mixamo'
    : names.some((n) => n === 'hand_r' || n === 'pelvis')
      ? 'game_engine'
      : 'custom';
  const skinJoints = (gltf.skins ?? []).reduce((acc, s) => acc + (s.joints?.length ?? 0), 0);
  const animations = (gltf.animations ?? []).map((a) => a.name || 'clip');
  const dracoCompressed = (gltf.extensionsUsed ?? []).includes('KHR_draco_mesh_compression');
  return {
    bytes: buf.length,
    nodeCount: nodes.length,
    boneCount: skinJoints || nodes.length,
    rigKind,
    animations,
    dracoCompressed,
  };
}

async function downloadMissingDefaults() {
  fs.mkdirSync(MODELS_DIR, { recursive: true });
  for (const item of DEFAULT_REMOTE_CHARACTERS) {
    const dest = path.join(MODELS_DIR, item.file);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 10000) {
      continue;
    }
    console.log(`[ingest_all_characters] Downloading default ${item.file}...`);
    const res = await fetch(item.url);
    if (!res.ok) {
      console.warn(`[ingest_all_characters] Failed to download ${item.url} (${res.status})`);
      continue;
    }
    const ab = await res.arrayBuffer();
    fs.writeFileSync(dest, Buffer.from(ab));
    console.log(`[ingest_all_characters] Saved ${item.file} (${(ab.byteLength / 1024).toFixed(1)} KB)`);
  }
}

async function main() {
  const shouldDownload = process.argv.includes('--download');
  if (shouldDownload) {
    await downloadMissingDefaults();
  }
  if (!fs.existsSync(MODELS_DIR)) {
    console.error(`[ingest_all_characters] Missing directory: ${MODELS_DIR}`);
    process.exit(1);
  }

  const manifest = fs.existsSync(MANIFEST_PATH)
    ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'))
    : { generatedAt: new Date().toISOString(), textures: {}, hdri: {}, models: {} };

  const files = fs.readdirSync(MODELS_DIR).filter(isCharacterGlb).sort();
  if (files.length === 0) {
    console.log('[ingest_all_characters] No character .glb files found.');
    return;
  }

  const indexEntries = [];
  for (const file of files) {
    const abs = path.join(MODELS_DIR, file);
    const baseName = path.basename(file, '.glb');
    const info = readGlbInfo(abs);
    const preset = DEFAULT_REMOTE_CHARACTERS.find((d) => d.file === file);
    const existing = Object.values(manifest.models ?? {}).find(
      (m) => m && typeof m.url === 'string' && m.url.endsWith(`/${file}`)
    );
    const roles = preset?.roles ?? inferRoles(baseName);
    const license = preset?.license ?? existing?.license ?? 'CC0';
    const source = preset?.url ?? existing?.source ?? 'local';

    const entry = {
      id: baseName,
      filename: file,
      roles,
      rigKind: info.rigKind,
      boneCount: info.boneCount,
      animations: info.animations,
      dracoCompressed: info.dracoCompressed,
      attachFedora: preset?.attachFedora ?? false,
      license,
      source,
      url: `/assets/cc0/models/${file}`,
      bytes: info.bytes,
    };
    indexEntries.push(entry);

    manifest.models = manifest.models ?? {};
    const manifestKey = baseName === 'character_soldier' ? 'character' : `char_${baseName}`;
    manifest.models[manifestKey] = {
      license,
      role: 'humanoid_animated',
      targetRoles: roles,
      rigKind: info.rigKind,
      boneCount: info.boneCount,
      animations: info.animations,
      source,
      url: entry.url,
      bytes: info.bytes,
    };

    console.log(
      `[ingest_all_characters] ${file}: rig=${info.rigKind} bones=${info.boneCount} clips=[${info.animations.join(', ')}] -> roles=[${roles.join(', ')}]`
    );
  }

  manifest.generatedAt = new Date().toISOString();
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  fs.writeFileSync(
    INDEX_PATH,
    JSON.stringify({ generatedAt: manifest.generatedAt, characters: indexEntries }, null, 2) + '\n',
    'utf8'
  );
  console.log(`[ingest_all_characters] Indexed ${indexEntries.length} default character(s) -> ${path.relative(process.cwd(), INDEX_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
